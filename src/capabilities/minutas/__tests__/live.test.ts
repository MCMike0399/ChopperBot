import {
   mkdirSync,
   mkdtempSync,
   readFileSync,
   rmSync,
   writeFileSync,
   existsSync,
} from "node:fs";
import { writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
   LiveTranscriber,
   appendLedger,
   collapseRepeats,
   isDegenerateTranscript,
   isShortLoop,
   isWhisperHallucination,
   mapBatchSegments,
   planBatches,
   readLedger,
   transcribeBatch,
   type LedgerEntry,
   type PendingBurst,
} from "../live.js";
import { concatenatePcmFiles } from "../audio.js";
import {
   ARTIFACTS,
   BATCH_GAP_MS,
   LIVE_FLUSH_MAX_BURSTS,
   PCM_BYTES_PER_SECOND,
} from "../constants.js";
import type { Transcriber, TranscriptSegment } from "../transcriber.js";

const hasFfmpeg =
   spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

function burst(over: Partial<PendingBurst> & { seq: number }): PendingBurst {
   return {
      userId: "u1",
      speaker: "Ana",
      file: `audio/${String(over.seq).padStart(3, "0")}-x.pcm`,
      startedAtMs: over.seq * 10_000,
      bytes: PCM_BYTES_PER_SECOND * 2, // 2 s
      ...over,
   };
}

describe("planBatches", () => {
   it("groups per speaker — batches never mix voices", () => {
      const batches = planBatches([
         burst({ seq: 1, speaker: "Ana" }),
         burst({ seq: 2, speaker: "Beto", userId: "u2" }),
         burst({ seq: 3, speaker: "Ana" }),
      ]);
      expect(batches).toHaveLength(2);
      const ana = batches.find((b) => b.speaker === "Ana")!;
      expect(ana.bursts.map((b) => b.seq)).toEqual([1, 3]);
      expect(ana.name).toBe("batch-001-Ana");
      expect(batches.find((b) => b.speaker === "Beto")!.name).toBe(
         "batch-002-Beto",
      );
   });

   it("splits a speaker into more batches when the audio cap is exceeded", () => {
      const big = [
         burst({ seq: 1, bytes: PCM_BYTES_PER_SECOND * 40 }),
         burst({ seq: 2, bytes: PCM_BYTES_PER_SECOND * 40 }),
         burst({ seq: 3, bytes: PCM_BYTES_PER_SECOND * 40 }),
      ];
      const batches = planBatches(big, 60); // cap: 60 s
      expect(batches.map((b) => b.bursts.length)).toEqual([1, 1, 1]);
      expect(new Set(batches.map((b) => b.name)).size).toBe(3); // unique artifact names
   });
});

describe("mapBatchSegments", () => {
   const slots = [
      {
         burst: burst({ seq: 1, startedAtMs: 60_000 }),
         offsetMs: 0,
         durationMs: 2000,
      },
      {
         burst: burst({ seq: 2, startedAtMs: 90_000 }),
         offsetMs: 3000,
         durationMs: 2000,
      }, // 1 s gap
   ];

   it("attributes segments to the burst containing their midpoint, re-based", () => {
      const entries = mapBatchSegments(
         [
            { startMs: 100, endMs: 1900, text: "primera intervención" },
            { startMs: 3100, endMs: 4800, text: "segunda intervención" },
         ],
         slots,
      );
      expect(entries[0]!.segments).toEqual([
         { startMs: 100, endMs: 1900, text: "primera intervención" },
      ]);
      expect(entries[0]!.startedAtMs).toBe(60_000);
      expect(entries[1]!.segments).toEqual([
         { startMs: 100, endMs: 1800, text: "segunda intervención" },
      ]);
   });

   it("drops whisper's stock hallucinations wherever they land", () => {
      const entries = mapBatchSegments(
         [
            { startMs: 2100, endMs: 2900, text: "Subtítulos por la comunidad" },
            { startMs: 200, endMs: 900, text: "[Música]" },
            { startMs: 3200, endMs: 4000, text: "¡Suscríbete!" },
         ],
         slots,
      );
      expect(entries[0]!.segments).toEqual([]);
      expect(entries[1]!.segments).toEqual([]);
   });

   it("drops the variants found in November drafts, never a real sentence", () => {
      for (const junk of [
         "*Risa*",
         "*cantando*",
         ".",
         "— — — — —",
         "Suscríbete al canal",
         "Subtítulos en español de la comunidad",
         "de la cámara.",
         " de la vida.",
         "Y de la serie.",
      ])
         expect(isWhisperHallucination(junk)).toBe(true);
      for (const real of [
         "Sí.",
         "el canal de minutas ya quedó",
         "¿Lo subimos en español o en inglés?",
         "a ver, *ojo* con eso",
         "la serie de la vida",
         "de la vida de mi abuela.",
      ])
         expect(isWhisperHallucination(real)).toBe(false);
   });

   it("keeps real speech that straddles a join — goes to the burst it overlaps most", () => {
      // 2026-09-23 audit: the midpoint rule dropped «Y abstención.» and a
      // proposed date this way. Overlap: 300 ms with burst 1, 1200 ms with burst 2.
      const entries = mapBatchSegments(
         [{ startMs: 1700, endMs: 4200, text: "la segunda semana de octubre" }],
         slots,
      );
      expect(entries[0]!.segments).toEqual([]);
      expect(entries[1]!.segments).toEqual([
         { startMs: 0, endMs: 1200, text: "la segunda semana de octubre" },
      ]);
   });

   it("a segment entirely inside the gap or past the file end goes to the nearest burst", () => {
      const entries = mapBatchSegments(
         [
            { startMs: 2100, endMs: 2400, text: "Y abstención." },
            { startMs: 5200, endMs: 5900, text: "actividades." },
         ],
         slots,
      );
      expect(entries[0]!.segments.map((s) => s.text)).toEqual([
         "Y abstención.",
      ]);
      expect(entries[0]!.segments[0]).toEqual({
         startMs: 2000,
         endMs: 2000,
         text: "Y abstención.",
      });
      expect(entries[1]!.segments.map((s) => s.text)).toEqual(["actividades."]);
   });

   it("clamps a segment that bleeds across a join to its owning burst", () => {
      const entries = mapBatchSegments(
         [{ startMs: 500, endMs: 2600, text: "cruza la unión" }],
         slots,
      );
      expect(entries[0]!.segments).toEqual([
         { startMs: 500, endMs: 2000, text: "cruza la unión" },
      ]);
   });

   it("every burst gets an entry even with zero segments — silence must ledger as done", () => {
      const entries = mapBatchSegments([], slots);
      expect(entries).toHaveLength(2);
      expect(entries.every((e) => e.segments.length === 0)).toBe(true);
   });
});

describe("ledger", () => {
   const dir = mkdtempSync(join(tmpdir(), "minutas-ledger-"));
   afterAll(() => rmSync(dir, { recursive: true, force: true }));

   it("round-trips entries and survives a torn tail line", () => {
      const entry: LedgerEntry = {
         file: "audio/001-Ana.pcm",
         userId: "u1",
         speaker: "Ana",
         startedAtMs: 5000,
         segments: [{ startMs: 0, endMs: 900, text: "hola asamblea" }],
      };
      appendLedger(dir, [entry]);
      // Simulate a crash mid-append: garbage half-line at the tail.
      writeFileSync(join(dir, ARTIFACTS.liveLedger), '{"file":"audio/002-B', {
         flag: "a",
      });
      const ledger = readLedger(dir);
      expect(ledger.size).toBe(1);
      expect(ledger.get("audio/001-Ana.pcm")).toEqual(entry);
   });

   it("an absent ledger reads as empty", () => {
      const empty = mkdtempSync(join(tmpdir(), "minutas-ledger-empty-"));
      try {
         expect(readLedger(empty).size).toBe(0);
      } finally {
         rmSync(empty, { recursive: true, force: true });
      }
   });
});

describe("concatenatePcmFiles", () => {
   const dir = mkdtempSync(join(tmpdir(), "minutas-concat-"));
   afterAll(() => rmSync(dir, { recursive: true, force: true }));

   it("byte-concatenates with sample-aligned silence gaps and exact offsets", async () => {
      const a = join(dir, "a.pcm");
      const b = join(dir, "b.pcm");
      writeFileSync(a, Buffer.alloc(PCM_BYTES_PER_SECOND, 1)); // 1 s of non-zero
      writeFileSync(b, Buffer.alloc(PCM_BYTES_PER_SECOND * 2, 2)); // 2 s
      const out = join(dir, "out.pcm");
      const slots = await concatenatePcmFiles([a, b], out, BATCH_GAP_MS);
      expect(slots).toEqual([
         { path: a, offsetMs: 0, durationMs: 1000 },
         { path: b, offsetMs: 2000, durationMs: 2000 }, // 1 s audio + 1 s gap
      ]);
      const bytes = readFileSync(out);
      expect(bytes.length).toBe(PCM_BYTES_PER_SECOND * 4);
      expect(bytes[0]).toBe(1);
      expect(bytes[PCM_BYTES_PER_SECOND + 100]).toBe(0); // the gap is silence
      expect(bytes[PCM_BYTES_PER_SECOND * 2 + 100]).toBe(2);
   });
});

class RecordingTranscriber implements Transcriber {
   calls: string[] = [];
   segments: TranscriptSegment[] = [];
   failNext = false;
   isAvailable(): boolean {
      return true;
   }
   async transcribe(
      wavPath: string,
      outBase: string,
   ): Promise<TranscriptSegment[]> {
      if (this.failNext) {
         this.failNext = false;
         throw new Error("whisper exploded");
      }
      this.calls.push(basename(wavPath));
      await writeFile(`${outBase}.json`, JSON.stringify({ transcription: [] }));
      return this.segments;
   }
}

describe.skipIf(!hasFfmpeg)("transcribeBatch", () => {
   const dir = mkdtempSync(join(tmpdir(), "minutas-batch-"));
   afterAll(() => rmSync(dir, { recursive: true, force: true }));

   it("concat → wav → whisper → mapped ledger entries; concat pcm cleaned up", async () => {
      mkdirSync(join(dir, ARTIFACTS.audioDir), { recursive: true });
      mkdirSync(join(dir, ARTIFACTS.whisperDir), { recursive: true });
      writeFileSync(
         join(dir, "audio/001-Ana.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND * 2),
      );
      writeFileSync(
         join(dir, "audio/003-Ana.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND),
      );
      const t = new RecordingTranscriber();
      // One segment per burst, expressed in concat-file time (gap = 1 s).
      t.segments = [
         { startMs: 200, endMs: 1800, text: "abro la sesión" },
         { startMs: 3100, endMs: 3900, text: "y cierro el punto" },
      ];
      const bursts = [
         burst({
            seq: 1,
            file: "audio/001-Ana.pcm",
            startedAtMs: 0,
            bytes: PCM_BYTES_PER_SECOND * 2,
         }),
         burst({
            seq: 3,
            file: "audio/003-Ana.pcm",
            startedAtMs: 30_000,
            bytes: PCM_BYTES_PER_SECOND,
         }),
      ];

      const entries = await transcribeBatch(t, dir, {
         name: "batch-001-Ana",
         speaker: "Ana",
         bursts,
      });

      expect(t.calls).toEqual(["batch-001-Ana.wav"]); // ONE whisper call for two bursts
      expect(entries[0]!.segments).toEqual([
         { startMs: 200, endMs: 1800, text: "abro la sesión" },
      ]);
      expect(entries[1]!.segments).toEqual([
         { startMs: 100, endMs: 900, text: "y cierro el punto" },
      ]);
      expect(readLedger(dir).size).toBe(2);
      expect(existsSync(join(dir, "audio/batch-001-Ana.pcm"))).toBe(false); // temp removed
      expect(existsSync(join(dir, "audio/batch-001-Ana.wav"))).toBe(true); // archive kept
   });
});

describe("isDegenerateTranscript (2026-10-13 «(Los Chacóns)» ×60)", () => {
   const seg = (text: string, i = 0) => ({
      startMs: i * 3000,
      endMs: i * 3000 + 2000,
      text,
   });

   it("flags the live loop: one bracket tag for every segment of 289 s", () => {
      const loop = Array.from({ length: 60 }, (_, i) =>
         seg("(Los Chacóns)", i),
      );
      expect(isDegenerateTranscript(loop, 289)).toBe(true);
   });

   it("flags one repeated sentence that is not a known tag", () => {
      const loop = Array.from({ length: 10 }, (_, i) =>
         seg("Gracias por su atención.", i),
      );
      expect(isDegenerateTranscript(loop, 60)).toBe(true);
   });

   it("leaves normal speech alone, even with an occasional tag", () => {
      const ok = [
         "A ver, dentro de las acciones que se puedan llevar a cabo.",
         "Creo que sí hay que establecer tiempos para los relatos.",
         "[Música]",
         "Lo podemos tomar para la próxima asamblea.",
         "¿Están de acuerdo?",
      ].map(seg);
      expect(isDegenerateTranscript(ok, 60)).toBe(false);
   });

   it("leaves short audio alone: «sí, sí, sí» can be genuine", () => {
      const yes = Array.from({ length: 5 }, (_, i) => seg("Sí.", i));
      expect(isDegenerateTranscript(yes, 8)).toBe(false);
      expect(isDegenerateTranscript([seg("(risas)")], 8)).toBe(false);
   });

   it("flags real audio that came back as nothing but tags (2026-11-17 «[Portuguesa]» ×2 on 43 s)", () => {
      expect(
         isDegenerateTranscript(
            [seg("[Portuguesa]", 0), seg("[Portuguesa]", 1)],
            43,
         ),
      ).toBe(true);
      expect(isDegenerateTranscript([seg("(risas)")], 120)).toBe(true);
      // One real sentence among tags is a transcript, not a failure.
      expect(
         isDegenerateTranscript(
            [seg("(risas)", 0), seg("Propongo el sábado.", 1)],
            43,
         ),
      ).toBe(false);
      // No segments at all is silence, not a loop.
      expect(isDegenerateTranscript([], 120)).toBe(false);
   });
});

describe("isShortLoop (2026-11-28 short-batch loops)", () => {
   const segs = (...texts: string[]) =>
      texts.map((text, i) => ({
         startMs: i * 1000,
         endMs: i * 1000 + 900,
         text,
      }));
   it("flags one sentence filling a short batch", () => {
      expect(
         isShortLoop(
            segs(
               "Estos son los primeros artistas en el canal y los",
               ...Array(4).fill("Estos son los primeros artistas en el mundo."),
            ),
         ),
      ).toBe(true);
   });
   it("leaves short genuine repetition and varied speech alone", () => {
      expect(isShortLoop(segs("sí", "sí", "sí", "sí", "sí"))).toBe(false);
      expect(isShortLoop(segs("no, no", "no, no", "no, no", "no, no"))).toBe(
         false,
      );
      expect(isShortLoop(segs(...Array(4).fill("a ver dime"), "ok"))).toBe(
         true,
      );
      expect(
         isShortLoop(
            segs("a ver dime", "a ver dime", "a ver dime", "ok va", "ya está"),
         ),
      ).toBe(false);
      expect(
         isShortLoop(segs("uno dos tres", "uno dos tres", "uno dos tres")),
      ).toBe(false);
   });
});

describe("collapseRepeats (loops inside one segment)", () => {
   it("cuts a long run to three, or to one for a repeated sentence", () => {
      expect(collapseRepeats(`Esperate, ${"no, ".repeat(40)}no.`)).toBe(
         "Esperate, no, no, no…",
      );
      expect(collapseRepeats(`A ver, ${"a ver, ".repeat(7)}ya. Sigue.`)).toBe(
         "A ver, a ver, a ver… ya. Sigue.",
      );
      expect(
         collapseRepeats(
            Array(6).fill("no se siente que hay algo en el cuerpo,").join(" "),
         ),
      ).toBe("no se siente que hay algo en el cuerpo…");
   });
   it("keeps emphatic speech and ordinary text byte-for-byte", () => {
      for (const t of [
         "Sí, no. No, no, no tengo nada que sea así.",
         "Va, va, va, va.",
         "Es el primero,  el segundo y el tercero.",
         "",
      ])
         expect(collapseRepeats(t)).toBe(t);
   });
});

describe.skipIf(!hasFfmpeg)("transcribeBatch repetition-loop retry", () => {
   const dir = mkdtempSync(join(tmpdir(), "minutas-loop-"));
   afterAll(() => rmSync(dir, { recursive: true, force: true }));

   class LoopingTranscriber implements Transcriber {
      opts: Array<{ prompt?: string; noContext?: boolean } | undefined> = [];
      isAvailable(): boolean {
         return true;
      }
      async transcribe(
         _wav: string,
         outBase: string,
         opts?: { prompt?: string; noContext?: boolean },
      ): Promise<TranscriptSegment[]> {
         this.opts.push(opts);
         await writeFile(
            `${outBase}.json`,
            JSON.stringify({ run: this.opts.length }),
         );
         return opts?.noContext
            ? [
                 {
                    startMs: 500,
                    endMs: 20_000,
                    text: "lo llevamos a la próxima asamblea",
                 },
              ]
            : Array.from({ length: 10 }, (_, i) => ({
                 startMs: i * 2500,
                 endMs: i * 2500 + 2000,
                 text: "(Los Chacóns)",
              }));
      }
   }

   it("re-runs a looping batch once with noContext and keeps the looping raw", async () => {
      mkdirSync(join(dir, ARTIFACTS.audioDir), { recursive: true });
      mkdirSync(join(dir, ARTIFACTS.whisperDir), { recursive: true });
      writeFileSync(
         join(dir, "audio/288-Galaxy.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND * 25),
      );
      const t = new LoopingTranscriber();
      const entries = await transcribeBatch(t, dir, {
         name: "batch-288-Galaxy",
         speaker: "Galaxy",
         bursts: [
            burst({
               seq: 288,
               file: "audio/288-Galaxy.pcm",
               startedAtMs: 0,
               bytes: PCM_BYTES_PER_SECOND * 25,
            }),
         ],
      });
      expect(t.opts.map((o) => o?.noContext ?? false)).toEqual([false, true]);
      expect(t.opts[1]!.prompt).toBe(t.opts[0]!.prompt);
      expect(entries[0]!.segments.map((s) => s.text)).toEqual([
         "lo llevamos a la próxima asamblea",
      ]);
      expect(
         readLedger(dir).get("audio/288-Galaxy.pcm")!.segments,
      ).toHaveLength(1);
      const raw = (f: string) =>
         JSON.parse(readFileSync(join(dir, ARTIFACTS.whisperDir, f), "utf8"));
      expect(raw("batch-288-Galaxy-degenerate.json")).toEqual({ run: 1 });
      expect(raw("batch-288-Galaxy.json")).toEqual({ run: 2 });
   });

   it("marks the gap when the retry still returns only tags, instead of ledgering silence", async () => {
      writeFileSync(
         join(dir, "audio/511-Lugek.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND * 43),
      );
      const stuck: Transcriber = {
         isAvailable: () => true,
         transcribe: async (_wav, outBase) => {
            await writeFile(`${outBase}.json`, "{}");
            return [
               { startMs: 0, endMs: 2000, text: "[Portuguesa]" },
               { startMs: 30_000, endMs: 32_000, text: "[Portuguesa]" },
            ];
         },
      };
      const entries = await transcribeBatch(stuck, dir, {
         name: "batch-511-Lugek",
         speaker: "Lugek",
         bursts: [
            burst({
               seq: 511,
               file: "audio/511-Lugek.pcm",
               startedAtMs: 0,
               bytes: PCM_BYTES_PER_SECOND * 43,
            }),
         ],
      });
      expect(entries[0]!.segments.map((s) => s.text)).toEqual([
         "[audio sin transcribir, ~43 s]",
      ]);
      expect(
         readLedger(dir).get("audio/511-Lugek.pcm")!.segments[0]!.text,
      ).toBe("[audio sin transcribir, ~43 s]");
   });

   it("retries a short batch looping one sentence, and drops the retry's stock phrase", async () => {
      // 2026-11-28 batch-1075: ~19 s of background audio came back as
      // «Y de la que se están en el sector.» ×9; on the same WAV, `-mc 0`
      // returns «de la vida.», which is not speech either.
      writeFileSync(
         join(dir, "audio/1075-anon.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND * 14),
      );
      const opts: Array<boolean> = [];
      const t: Transcriber = {
         isAvailable: () => true,
         transcribe: async (_wav, outBase, o) => {
            opts.push(o?.noContext ?? false);
            await writeFile(`${outBase}.json`, "{}");
            return o?.noContext
               ? [{ startMs: 0, endMs: 2000, text: " de la vida." }]
               : Array.from({ length: 9 }, (_, i) => ({
                    startMs: i * 1500,
                    endMs: i * 1500 + 1400,
                    text: " Y de la que se están en el sector.",
                 }));
         },
      };
      const entries = await transcribeBatch(t, dir, {
         name: "batch-1075-anon",
         speaker: "anon",
         bursts: [
            burst({
               seq: 1075,
               file: "audio/1075-anon.pcm",
               startedAtMs: 0,
               bytes: PCM_BYTES_PER_SECOND * 14,
            }),
         ],
      });
      expect(opts).toEqual([false, true]);
      // Nothing was said: no invented speech, and no gap marker either.
      expect(entries[0]!.segments).toEqual([]);
   });

   it("a normal batch is transcribed exactly once", async () => {
      writeFileSync(
         join(dir, "audio/400-Ana.pcm"),
         Buffer.alloc(PCM_BYTES_PER_SECOND * 25),
      );
      const t = new RecordingTranscriber();
      t.segments = [{ startMs: 0, endMs: 3000, text: "buenas noches" }];
      await transcribeBatch(t, dir, {
         name: "batch-400-Ana",
         speaker: "Ana",
         bursts: [
            burst({
               seq: 400,
               file: "audio/400-Ana.pcm",
               startedAtMs: 0,
               bytes: PCM_BYTES_PER_SECOND * 25,
            }),
         ],
      });
      expect(t.calls).toEqual(["batch-400-Ana.wav"]);
   });
});

describe.skipIf(!hasFfmpeg)("LiveTranscriber", () => {
   it("holds below the threshold, flushes at it, and ledgers the batch", async () => {
      const dir = mkdtempSync(join(tmpdir(), "minutas-livewk-"));
      try {
         mkdirSync(join(dir, ARTIFACTS.audioDir), { recursive: true });
         mkdirSync(join(dir, ARTIFACTS.whisperDir), { recursive: true });
         const t = new RecordingTranscriber();
         const live = new LiveTranscriber(t);
         // LIVE_FLUSH_MAX_BURSTS short bursts trip the count threshold.
         for (let seq = 1; seq <= LIVE_FLUSH_MAX_BURSTS; seq++) {
            const file = `audio/${String(seq).padStart(3, "0")}-Ana.pcm`;
            writeFileSync(join(dir, file), Buffer.alloc(PCM_BYTES_PER_SECOND));
            live.enqueue(
               dir,
               burst({ seq, file, bytes: PCM_BYTES_PER_SECOND }),
            );
            if (seq < LIVE_FLUSH_MAX_BURSTS) expect(t.calls).toHaveLength(0);
         }
         await live.drain(dir); // deterministic: waits for the fire-and-forget flush
         expect(t.calls).toEqual(["batch-001-Ana.wav"]);
         expect(readLedger(dir).size).toBe(LIVE_FLUSH_MAX_BURSTS);
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("a failed flush leaves bursts unledgered for finalize — nothing lost", async () => {
      const dir = mkdtempSync(join(tmpdir(), "minutas-livewk-fail-"));
      try {
         mkdirSync(join(dir, ARTIFACTS.audioDir), { recursive: true });
         mkdirSync(join(dir, ARTIFACTS.whisperDir), { recursive: true });
         const t = new RecordingTranscriber();
         t.failNext = true;
         const live = new LiveTranscriber(t);
         for (let seq = 1; seq <= LIVE_FLUSH_MAX_BURSTS; seq++) {
            const file = `audio/${String(seq).padStart(3, "0")}-Ana.pcm`;
            writeFileSync(join(dir, file), Buffer.alloc(PCM_BYTES_PER_SECOND));
            live.enqueue(
               dir,
               burst({ seq, file, bytes: PCM_BYTES_PER_SECOND }),
            );
         }
         await live.drain(dir); // a failed batch still resolves drain
         expect(readLedger(dir).size).toBe(0); // finalize will pick them all up
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
   });
});

describe("buildWhisperPrompt", () => {
   it("carries vocabulary, title and cleaned participant names", async () => {
      const { buildWhisperPrompt } = await import("../live.js");
      const p = buildWhisperPrompt("asamblea general", [
         "tlacuache ✩‧₊˚",
         "Ajolotx",
         "Ajolotx",
         "🌙",
         "123456",
      ]);
      expect(p).toContain("Revolución Z (RevZ)");
      expect(p).toContain("Sesión: asamblea general.");
      expect(p).toContain("Participan: tlacuache, Ajolotx.");
   });

   it("leaves the date and decoration out of the session title (echoed as speech on 2026-11-17)", async () => {
      const { buildWhisperPrompt } = await import("../live.js");
      const p = buildWhisperPrompt(
         "⛓️‍💥 Asamblea-Z ⛓️‍💥 — 17 de noviembre de 2026",
         ["🌙✨𝖘𝖆𝖓𝖉𝖎𝖆𝖝✨🌙"],
      );
      expect(p).toContain("Sesión: Asamblea-Z.");
      expect(p).not.toContain("noviembre");
      expect(p).not.toContain("⛓");
      expect(p).toContain("Participan: sandiax.");
      expect(buildWhisperPrompt("— 3 de mayo de 2026", [])).not.toContain(
         "Sesión:",
      );
   });

   it("stays under the cap with a huge roster", async () => {
      const { buildWhisperPrompt } = await import("../live.js");
      const names = Array.from({ length: 200 }, (_, i) => `Participante${i}`);
      expect(buildWhisperPrompt("x", names).length).toBeLessThanOrEqual(600);
   });
});

describe.skipIf(!hasFfmpeg)("LiveTranscriber.drain", () => {
   it("resolves only after the running batch is in the ledger", async () => {
      // 2026-09-23 audit: finalize used to read the ledger while a live batch
      // was still running, and re-transcribed those bursts (~43% of the wait).
      const { LiveTranscriber } = await import("../live.js");
      const dir = mkdtempSync(join(tmpdir(), "minutas-drain-"));
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const slow: Transcriber = {
         isAvailable: () => true,
         transcribe: async (_wav, outBase) => {
            await gate;
            writeFileSync(
               `${outBase}.json`,
               JSON.stringify({ transcription: [] }),
            );
            return [{ startMs: 0, endMs: 500, text: "hola" }];
         },
      };
      try {
         mkdirSync(join(dir, ARTIFACTS.audioDir), { recursive: true });
         mkdirSync(join(dir, ARTIFACTS.whisperDir), { recursive: true });
         const live = new LiveTranscriber(slow);
         for (let seq = 1; seq <= LIVE_FLUSH_MAX_BURSTS; seq++) {
            const file = `audio/${String(seq).padStart(3, "0")}-Ana.pcm`;
            writeFileSync(join(dir, file), Buffer.alloc(PCM_BYTES_PER_SECOND));
            live.enqueue(
               dir,
               burst({ seq, file, bytes: PCM_BYTES_PER_SECOND }),
            );
         }
         let drained = false;
         const d = live.drain(dir).then(() => (drained = true));
         await new Promise((r) => setTimeout(r, 300));
         expect(drained).toBe(false); // the batch is still running
         expect(readLedger(dir).size).toBe(0);
         release();
         await d;
         expect(readLedger(dir).size).toBe(LIVE_FLUSH_MAX_BURSTS);
      } finally {
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("with nothing running, resolves immediately", async () => {
      const { LiveTranscriber } = await import("../live.js");
      const live = new LiveTranscriber({
         isAvailable: () => true,
         transcribe: async () => [],
      });
      await expect(live.drain("/nonexistent")).resolves.toBeUndefined();
   });
});

describe.skipIf(!hasFfmpeg)("live queue handoff and aging", () => {
   async function fixture() {
      const dir = mkdtempSync(join(tmpdir(), "minutas-handoff-"));
      mkdirSync(join(dir, ARTIFACTS.audioDir));
      mkdirSync(join(dir, ARTIFACTS.whisperDir));
      const add = (
         live: LiveTranscriber,
         seq: number,
         seconds = 45,
         userId = "u1",
      ) => {
         const b = burst({
            seq,
            userId,
            bytes: PCM_BYTES_PER_SECOND * seconds,
         });
         writeFileSync(join(dir, b.file), Buffer.alloc(b.bytes));
         live.enqueue(dir, b);
      };
      return { dir, add };
   }

   it("starts ready audio after the busy batch finishes without another enqueue", async () => {
      const { vi } = await import("vitest");
      const { dir, add } = await fixture();
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let calls = 0;
      const t: Transcriber = {
         isAvailable: () => true,
         transcribe: async () => {
            if (++calls === 1) await gate;
            return [];
         },
      };
      const live = new LiveTranscriber(t);
      try {
         add(live, 1);
         await vi.waitFor(() => expect(calls).toBe(1));
         add(live, 2);
         expect(live.status(dir).pendingAudioSec).toBe(45);
         release();
         // Calling drain here would conceal the regression by handing tails to finalize.
         await vi.waitFor(() => expect(readLedger(dir).size).toBe(2));
         expect(calls).toBe(2);
         await live.drain(dir);
      } finally {
         release();
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("continues ready work after a failed batch without retrying the failure", async () => {
      const { vi } = await import("vitest");
      const { dir, add } = await fixture();
      const t = new RecordingTranscriber();
      t.failNext = true;
      const live = new LiveTranscriber(t);
      try {
         add(live, 1);
         add(live, 2);
         await vi.waitFor(() => expect(readLedger(dir).size).toBe(1));
         expect(readLedger(dir).has("audio/001-x.pcm")).toBe(false);
         expect(readLedger(dir).has("audio/002-x.pcm")).toBe(true);
         expect(t.calls).toEqual(["batch-002-Ana.wav"]);
         await live.drain(dir);
      } finally {
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("flushes a short finished contribution when its age limit expires", async () => {
      const { vi } = await import("vitest");
      const { dir, add } = await fixture();
      const live = new LiveTranscriber(new RecordingTranscriber(), 40);
      try {
         add(live, 1, 1);
         await vi.waitFor(() => expect(readLedger(dir).size).toBe(1));
         await live.drain(dir);
      } finally {
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("drain freezes queued and aged work while waiting for the current batch", async () => {
      const { vi } = await import("vitest");
      const { dir, add } = await fixture();
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let calls = 0;
      const live = new LiveTranscriber(
         {
            isAvailable: () => true,
            transcribe: async () => {
               calls++;
               await gate;
               return [];
            },
         },
         40,
      );
      try {
         add(live, 1);
         await vi.waitFor(() => expect(calls).toBe(1));
         add(live, 2);
         const draining = live.drain(dir);
         add(live, 3);
         await new Promise((r) => setTimeout(r, 60));
         release();
         await draining;
         expect(calls).toBe(1);
         expect(readLedger(dir).size).toBe(1);
         expect(live.status(dir).pendingBursts).toBe(0);
      } finally {
         release();
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("keeps different user ids separate when they share the same display name", async () => {
      const { dir, add } = await fixture();
      const t = new RecordingTranscriber();
      const live = new LiveTranscriber(t);
      try {
         add(live, 1, 25, "u1");
         add(live, 2, 25, "u2");
         expect(live.status(dir).inFlightBatches).toBe(0);
         expect(
            planBatches([burst({ seq: 1 }), burst({ seq: 2, userId: "u2" })]),
         ).toHaveLength(2);
         await live.drain(dir);
         expect(t.calls).toHaveLength(0);
      } finally {
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });

   it("dispose cancels the pending contribution timer", async () => {
      const { dir, add } = await fixture();
      const t = new RecordingTranscriber();
      const live = new LiveTranscriber(t, 40);
      try {
         add(live, 1, 1);
         live.dispose();
         await new Promise((r) => setTimeout(r, 80));
         expect(t.calls).toHaveLength(0);
      } finally {
         live.dispose();
         rmSync(dir, { recursive: true, force: true });
      }
   });
});
