import { existsSync } from "node:fs";
import { readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Client } from "discord.js";
import { verifyAudienceContainment } from "../../discord/audience.js";
import { log } from "../../log.js";
import type { ObjectStorage } from "../../storage/object-storage.js";
import {
   ARTIFACTS,
   MIN_BURST_BYTES,
   MIN_PUBLISH_DURATION_MS,
   MIN_PUBLISH_WORDS,
   MODERATION_MINUTES_CHANNEL_ID,
} from "./constants.js";
import {
   planBatches,
   readLedger,
   transcribeBatch,
   type PendingBurst,
} from "./live.js";
import {
   buildTimeline,
   renderTranscript,
   type ChatNote,
   type SpeechBurst,
} from "./draft.js";
import {
   generateMinutes,
   renderMinutesPost,
   renderMinutesSummaryPost,
   publicMinutes,
   type MinutesMeta,
} from "./minutes.js";
import { minioPrefixFor, type SessionManifest } from "./session.js";
import { resolveSessionTitle } from "./title.js";
import type { MinutasSessionRow, MinutasStore } from "./store.js";
import { publishMinutes } from "./publisher.js";
import { chunkBotReply } from "../../discord/chunk.js";
import type { Transcriber } from "./transcriber.js";

export interface FinalizeDeps {
   store: MinutasStore;
   storage: ObjectStorage | null;
   transcriber: Transcriber;
   sessionsDir: string;
   client: Client;
}

export interface FinalizeResult {
   sessionId: string;
   /** Why no minuta was written: nothing captured, or a too-short test. */
   skipped: "empty" | "too_short" | null;
   publishedUrl: string | null;
   minioPrefix: string | null;
}

interface ChatLine {
   t: number;
   author: string;
   content: string;
   messageId?: string;
   poll?: { question: string; answers: string[] };
}

/** Whether a session gets no minuta (see {@link MIN_PUBLISH_DURATION_MS}). */
export function skipReason(
   timeline: readonly { text: string }[],
   durationMs: number,
): FinalizeResult["skipped"] {
   if (timeline.length === 0) return "empty";
   const words = timeline.reduce(
      (n, e) => n + (e.text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0),
      0,
   );
   return durationMs < MIN_PUBLISH_DURATION_MS || words < MIN_PUBLISH_WORDS
      ? "too_short"
      : null;
}

/**
 * Turn a closed session's on-disk capture into the published minutes:
 * PCM bursts → WAV → whisper → merged timeline draft → LLM minutes →
 * #minutas post → structured upload to MinIO → local cleanup. Driven purely
 * by the session dir + DB row, so it works the same for a normal
 * `/chopperbot-leave` and for the boot sweep recovering a crashed session.
 */
export async function finalizeSession(
   deps: FinalizeDeps,
   sessionId: string,
): Promise<FinalizeResult> {
   const row = deps.store.getSession(sessionId);
   if (!row) throw new Error(`finalizeSession: no DB row for ${sessionId}`);
   const dir = join(deps.sessionsDir, sessionId);
   if (!existsSync(dir))
      throw new Error(`finalizeSession: no session dir ${dir}`);

   const manifest = await readManifest(dir, row);

   // ── 1. Transcribe every captured burst ────────────────────────────────────
   const bursts = await transcribeBursts(deps, dir, manifest);

   // ── 2. Merge speech + chat into the draft timeline ────────────────────────
   const chat = await readChat(dir, manifest.startedAt, (lines) =>
      withPollResults(deps, manifest.channelId, lines),
   );
   const timeline = buildTimeline(bursts, chat);
   const transcriptMd = renderTranscript(timeline);
   await writeFile(
      join(dir, ARTIFACTS.transcript),
      timeline.map((e) => JSON.stringify(e)).join("\n") +
         (timeline.length ? "\n" : ""),
   );
   await writeFile(join(dir, ARTIFACTS.draft), transcriptMd + "\n");

   const participants = Object.values(manifest.participants);
   const durationMs = (row.ended_at ?? Date.now()) - manifest.startedAt;
   const stats = {
      bursts: bursts.length,
      speechSegments: timeline.filter((e) => e.kind === "speech").length,
      chatLines: chat.length,
      participants: participants.length,
      durationMs,
   };

   // ── 3. Empty or too-short session → archived, nothing published ──────────
   const skipped = skipReason(timeline, durationMs);
   if (skipped) {
      const prefix = minioPrefixFor(row);
      const uploaded = await uploadAll(deps, dir, row, prefix);
      if (uploaded) {
         await rm(dir, { recursive: true, force: true });
      }
      deps.store.updateSession(sessionId, {
         status: "done",
         stats_json: JSON.stringify({
            ...stats,
            empty: skipped === "empty",
            ...(skipped === "too_short" ? { tooShort: true } : {}),
            minioUploaded: uploaded,
         }),
         minio_prefix: prefix,
      });
      log.info(
         { sessionId, skipped, durationMs },
         skipped === "empty"
            ? "minutas.finalized_empty"
            : "minutas.finalized_too_short",
      );
      return {
         sessionId,
         skipped,
         publishedUrl: null,
         minioPrefix: prefix,
      };
   }

   // ── 4. LLM minutes ────────────────────────────────────────────────────────
   const meta = buildMeta(row, manifest, participants, durationMs);
   // Full transcript is archive-only (MinIO): rendered here so the internal copy
   // carries the header, but never attached to the Discord post.
   await writeFile(
      join(dir, ARTIFACTS.transcriptDoc),
      `${renderTranscriptHeader(meta)}\n\n${transcriptMd}\n`,
   );
   const minutesBody = await generateMinutes(transcriptMd, meta);
   const publicActa = publicMinutes(minutesBody, meta);
   if (publicActa.redacted) {
      await writeFile(
         join(dir, "minuta-interna.md"),
         `${renderMinutesPost(minutesBody, meta)}\n`,
      );
      log.info({ sessionId }, "minutas.conduct_redacted");
      if (publicActa.internal)
         await postInternalConduct(
            deps.client,
            row.guild_id,
            `**Minuta ${sessionId} — convivencia (interna)**\n${publicActa.internal}`,
         ).catch((err: unknown) =>
            log.warn({ err, sessionId }, "minutas.internal_conduct_not_posted"),
         );
   }
   const minutesMd = `${renderMinutesPost(publicActa.body, publicActa.meta)}\n`;
   await writeFile(join(dir, ARTIFACTS.minutes), minutesMd);

   // ── 5. Publish ────────────────────────────────────────────────────────────
   let publishedUrl: string | null = null;
   let summaryMessageId: string | null = null;
   const outputChannelId =
      row.output_channel_id ??
      manifest.outputChannelId ??
      deps.store.getOutputChannelId();
   if (outputChannelId) {
      const published = await publishMinutes({
         client: deps.client,
         guildId: row.guild_id,
         channelId: outputChannelId,
         docText: renderMinutesSummaryPost(
            publicActa.body,
            publicActa.meta,
            `minuta-${sessionId}.md`,
         ),
         minutesMd,
         fileBaseName: sessionId,
      });
      publishedUrl = published.url;
      summaryMessageId = published.messageId;
   } else {
      log.warn(
         { sessionId },
         "minutas.no_output_channel — minutes generated but not published",
      );
   }

   // ── 6. Durable upload + local cleanup ─────────────────────────────────────
   const prefix = minioPrefixFor(row);
   const uploaded = await uploadAll(deps, dir, row, prefix);
   if (uploaded) {
      await rm(dir, { recursive: true, force: true });
   } else {
      log.warn(
         { sessionId, dir },
         "minutas.local_copy_kept (MinIO unavailable or partial upload)",
      );
   }

   deps.store.updateSession(sessionId, {
      status: "done",
      summary_message_id: summaryMessageId,
      minio_prefix: prefix,
      stats_json: JSON.stringify({
         ...stats,
         empty: false,
         minioUploaded: uploaded,
      }),
   });
   log.info(
      { sessionId, publishedUrl, minioPrefix: prefix, stats },
      "minutas.finalized",
   );
   return { sessionId, skipped: null, publishedUrl, minioPrefix: prefix };
}

// ── Internals ───────────────────────────────────────────────────────────────

/**
 * Conduct items go to the moderation minutes channel only when every viewer
 * of it is staff (the same ViewAuditLog containment as the mod workspace).
 * Otherwise they stay in the MinIO archive only — never a wider audience.
 */
async function postInternalConduct(
   client: Client,
   guildId: string,
   content: string,
): Promise<void> {
   const guild = await client.guilds.fetch(guildId);
   const channel = await guild.channels.fetch(MODERATION_MINUTES_CHANNEL_ID, {
      force: true,
   });
   if (
      !channel ||
      !channel.isSendable() ||
      !(await verifyAudienceContainment(guild, null, channel))
   )
      throw new Error("moderation_minutes_audience_unverified");
   for (const chunk of chunkBotReply(content))
      await channel.send({ content: chunk, allowedMentions: { parse: [] } });
}

async function readManifest(
   dir: string,
   row: MinutasSessionRow,
): Promise<SessionManifest> {
   try {
      const raw = JSON.parse(
         await readFile(join(dir, ARTIFACTS.sessionMeta), "utf8"),
      );
      return raw as SessionManifest;
   } catch {
      // A crash before the first manifest write still finalizes, from the DB row.
      return {
         id: row.id,
         guildId: row.guild_id,
         channelId: row.channel_id,
         channelName: row.channel_name ?? row.channel_id,
         title: row.title,
         outputChannelId: row.output_channel_id,
         agenda: row.agenda,
         maxDurationMinutes: row.max_duration_minutes ?? undefined,
         startedBy: row.started_by,
         startedByTag: row.started_by_tag,
         startedAt: row.started_at,
         participants: JSON.parse(row.participants_json || "{}") as Record<
            string,
            string
         >,
      };
   }
}

/**
 * Ledger-first transcription: bursts already transcribed live (or by a prior
 * finalize attempt) are consumed as-is; the remainder goes through the same
 * per-speaker concatenated batches (`transcribeBatch`) the live worker uses —
 * one whisper invocation per batch instead of one per burst, which removes the
 * ~8.5 s fixed cost that made per-burst transcription 29% overhead on the
 * 2026-08-16 assembly.
 */
async function transcribeBursts(
   deps: FinalizeDeps,
   dir: string,
   manifest: SessionManifest,
): Promise<SpeechBurst[]> {
   const audioDir = join(dir, ARTIFACTS.audioDir);
   const manifestLines = await readBurstManifest(dir);
   const onDisk = existsSync(audioDir)
      ? (await readdir(audioDir)).filter((f) => f.endsWith(".pcm"))
      : [];
   const byFile = new Map(manifestLines.map((l) => [basename(l.file), l]));
   const ledger = readLedger(dir);

   const bursts: SpeechBurst[] = [];
   const pending: PendingBurst[] = [];
   for (const pcm of onDisk.sort()) {
      const line = byFile.get(pcm);
      if (!line) continue; // not in the manifest (e.g. a batch concat leftover)
      const done = ledger.get(line.file);
      if (done) {
         bursts.push({
            userId: done.userId,
            speaker: done.speaker,
            startedAtMs: done.startedAtMs,
            segments: done.segments,
         });
         continue;
      }
      const { size } = await stat(join(audioDir, pcm));
      if (size < MIN_BURST_BYTES) continue;
      pending.push({
         seq: line.seq,
         userId: line.userId,
         speaker: line.speaker,
         file: line.file,
         startedAtMs: line.startedAtMs,
         bytes: size,
      });
   }

   if (pending.length > 0 && !deps.transcriber.isAvailable()) {
      log.warn(
         { dir, pending: pending.length },
         "minutas.transcriber_unavailable — bursts left untranscribed",
      );
      for (const b of pending) {
         bursts.push({
            userId: b.userId,
            speaker: b.speaker,
            startedAtMs: b.startedAtMs,
            segments: [],
         });
      }
   } else {
      for (const batch of planBatches(pending)) {
         try {
            const entries = await transcribeBatch(deps.transcriber, dir, batch);
            for (const e of entries) {
               bursts.push({
                  userId: e.userId,
                  speaker: e.speaker,
                  startedAtMs: e.startedAtMs,
                  segments: e.segments,
               });
            }
         } catch (err) {
            log.warn(
               { err, batch: batch.name },
               "minutas.burst_transcribe_failed",
            );
            for (const b of batch.bursts) {
               bursts.push({
                  userId: b.userId,
                  speaker: b.speaker,
                  startedAtMs: b.startedAtMs,
                  segments: [],
               });
            }
         }
      }
   }
   void manifest; // participants already folded into speakers by the manifest lines
   return bursts.sort((a, z) => a.startedAtMs - z.startedAtMs);
}

/**
 * Replace each captured poll's "[encuesta: «…»]" note with its tallies, read
 * from Discord at finalize (the poll usually closed during the meeting). The
 * assemblies vote with Discord polls, and until now the minutes only knew a
 * result if somebody read it out loud. Best-effort: a poll we can't fetch keeps
 * its question and options.
 *
 * The fetch is FORCED: the bot has no poll-vote intent, so the cached copy from
 * MessageCreate keeps the zero counts it was created with. 2026-10-13: the
 * draft said «A favor (0 votos), En contra (0 votos)…» for a poll Discord had
 * at 13 a favor / 4 abstención.
 */
export async function withPollResults(
   deps: FinalizeDeps,
   channelId: string,
   lines: ChatLine[],
): Promise<ChatLine[]> {
   if (!lines.some((l) => l.poll && l.messageId)) return lines;
   const channel = await deps.client.channels
      .fetch(channelId)
      .catch(() => null);
   const fetchMessage =
      channel && "messages" in channel
         ? (id: string) =>
              (channel as import("discord.js").TextBasedChannel).messages
                 .fetch({ message: id, force: true })
                 .catch(() => null)
         : null;
   const out: ChatLine[] = [];
   for (const line of lines) {
      if (!line.poll || !line.messageId) {
         out.push(line);
         continue;
      }
      let summary = `opciones: ${line.poll.answers.join(" / ")}`;
      const msg = fetchMessage ? await fetchMessage(line.messageId) : null;
      if (msg?.poll) {
         const tallies = [...msg.poll.answers.values()].map(
            (a) =>
               `${a.text ?? "?"} (${a.voteCount} ${a.voteCount === 1 ? "voto" : "votos"})`,
         );
         summary = `${msg.poll.resultsFinalized ? "resultado final" : "votos al cierre"}: ${tallies.join(", ")}`;
      }
      out.push({
         ...line,
         content: line.content.replace(
            /\[encuesta: «([^»]*)»\]/,
            (_m, q: string) =>
               `[encuesta: «${q.replace(/\s*\n+\s*/g, " ")}» — ${summary}]`,
         ),
      });
   }
   return out;
}

async function readBurstManifest(dir: string) {
   try {
      const raw = await readFile(join(dir, ARTIFACTS.bursts), "utf8");
      return raw
         .split("\n")
         .filter((l) => l.trim())
         .map((l) => JSON.parse(l) as import("./session.js").BurstManifestLine);
   } catch {
      return [];
   }
}

async function readChat(
   dir: string,
   sessionStartMs: number,
   enrich?: (lines: ChatLine[]) => Promise<ChatLine[]>,
): Promise<ChatNote[]> {
   try {
      const raw = await readFile(join(dir, ARTIFACTS.chat), "utf8");
      let lines = raw
         .split("\n")
         .filter((l) => l.trim())
         .map((l) => JSON.parse(l) as ChatLine);
      if (enrich) lines = await enrich(lines);
      return lines.map((l) => ({
         atMs: l.t - sessionStartMs,
         author: l.author,
         content: l.content,
      }));
   } catch {
      return [];
   }
}

function buildMeta(
   row: MinutasSessionRow,
   manifest: SessionManifest,
   participants: string[],
   durationMs: number,
): MinutesMeta {
   const startedAt = new Date(manifest.startedAt);
   const dateLabel = new Intl.DateTimeFormat("es-MX", {
      timeZone: "America/Mexico_City",
      dateStyle: "long",
   }).format(startedAt);
   const minutes = Math.max(1, Math.round(durationMs / 60_000));
   const durationLabel =
      minutes >= 60
         ? `${Math.floor(minutes / 60)} h ${minutes % 60} min`
         : `${minutes} min`;
   const aliases = Object.entries(manifest.aliases ?? {})
      .map(([id, names]) => ({ name: manifest.participants[id], names }))
      .filter(
         (a): a is { name: string; names: string[] } =>
            !!a.name && a.names.length > 0,
      )
      .map((a) => `${a.name} (también aparece como ${a.names.join(", ")})`);
   return {
      title: resolveSessionTitle(
         row.title ?? manifest.title,
         manifest.channelName ?? row.channel_name,
         manifest.startedAt,
      ),
      channelName: manifest.channelName ?? row.channel_id,
      agenda: row.agenda ?? manifest.agenda ?? undefined,
      dateLabel,
      durationLabel,
      participants,
      startedAtMs: manifest.startedAt,
      ...(aliases.length > 0 ? { aliases } : {}),
   };
}

function renderTranscriptHeader(meta: MinutesMeta): string {
   return [
      `# Transcripción — ${meta.title}`,
      `Canal: ${meta.channelName} · Fecha: ${meta.dateLabel} · Duración: ${meta.durationLabel}`,
      `Participantes: ${meta.participants.join(", ") || "—"}`,
      "",
      "_Transcripción automática (whisper.cpp local); puede tener errores._",
      "_Las líneas 💬 son comentarios del chat del canal: contexto de la sesión, no parte del acta publicada._",
   ].join("\n");
}

/**
 * Upload the whole session dir under `minutas/<guild>/<date>/<session>/`
 * (audio as WAV, whisper raws, manifests, draft, minutes). Best-effort per
 * file; returns true only when every artifact landed — the local dir is kept
 * as the fallback copy otherwise. Storage disabled → false + local kept.
 */
async function uploadAll(
   deps: FinalizeDeps,
   dir: string,
   row: MinutasSessionRow,
   prefix: string | null,
): Promise<boolean> {
   const storage = deps.storage;
   if (!storage || !prefix) return false;
   const files: string[] = [];
   const walk = async (rel: string): Promise<void> => {
      const abs = join(dir, rel);
      if (!existsSync(abs)) return;
      const entries = await readdir(abs, { withFileTypes: true });
      for (const e of entries) {
         const child = rel ? `${rel}/${e.name}` : e.name;
         if (e.isDirectory()) await walk(child);
         else if (e.isFile() && !e.name.endsWith(".pcm")) files.push(child);
      }
   };
   await walk("");
   let ok = true;
   for (const rel of files) {
      try {
         const bytes = await readFile(join(dir, rel));
         await storage.put(`${prefix}${rel}`, new Uint8Array(bytes));
      } catch (err) {
         ok = false;
         log.warn(
            { err, key: `${prefix}${rel}`, sessionId: row.id },
            "minutas.minio_upload_failed",
         );
      }
   }
   log.info(
      { sessionId: row.id, prefix, files: files.length, ok },
      "minutas.minio_uploaded",
   );
   return ok;
}
