export const MINUTAS_CAPABILITY_ID = "minutas";

/** Slash command names (Discord: lowercase, hyphens ok, 1–32 chars). */
export const JOIN_COMMAND = "chopperbot-join";
export const LEAVE_COMMAND = "chopperbot-leave";

/** A burst closes after this much continuous silence from the speaker. */
export const SILENCE_END_MS = 1500;

/** What Discord sends on the wire: 48 kHz stereo Opus. */
export const OPUS_SAMPLE_RATE = 48000;
export const OPUS_CHANNELS = 2;

/**
 * Rebuild the Opus decoder after this many CONSECUTIVE packet failures.
 * libopus itself recovers fine packet-to-packet, but a decoder that has truly
 * wedged would otherwise poison the rest of the burst.
 */
export const DECODER_REBUILD_AFTER_ERRORS = 5;

/**
 * Consecutive bursts that captured nothing before we shout. This is the guard
 * for the 2026-08-16 failure: the decoder died mid-assembly and recording went
 * on producing empty bursts for minutes with only warn-level logs to show for
 * it. Silent partial data loss is the worst outcome for a minutes tool.
 */
export const CAPTURE_FAILURE_ALARM_AFTER = 3;

/** PCM format the burst recorder writes: signed 16-bit LE mono at 16 kHz. */
export const PCM_BYTES_PER_SECOND = 16000 * 2;

/**
 * Whisper cost model, MEASURED 2026-08-17 on real assembly audio (Pi 5,
 * ggml-small): wall ≈ 8.5 s per invocation + 0.82 × seconds of audio. Fitted
 * from 2 s→9.9 s, 10 s→12.8 s, 30 s→30.5 s, 197.6 s→168 s; validated against
 * the 2026-08-16 assembly (predicted 76 min, observed ~74). Used by
 * measureSessionDir logs of leftover whisper at finalize time.
 */
export const WHISPER_FIXED_SEC_PER_BURST = 8.5;
export const WHISPER_SEC_PER_AUDIO_SEC = 0.82;

/**
 * Live transcription (during the meeting) + burst concatenation. Bursts are
 * batched PER SPEAKER — attribution rides on which batch a segment came from,
 * so batches never mix voices — with a silence gap between bursts so whisper
 * tends to break segments at the joins. A batch flushes once a speaker has
 * this much pending audio (or this many bursts); whatever is left when the
 * session closes is small and finalize picks it up via the ledger.
 */
export const LIVE_FLUSH_AUDIO_SEC = 45;
export const LIVE_FLUSH_MAX_BURSTS = 8;
/** Flush short finished contributions even when the speaker never speaks again. */
export const LIVE_FLUSH_MAX_WAIT_MS = 120_000;
export const BATCH_GAP_MS = 1000;
/**
 * A session shorter than this, or with fewer spoken + chat words than
 * {@link MIN_PUBLISH_WORDS}, is archived without writing or publishing a
 * minuta.
 *
 * Why (2026-11-28 review): four test recordings of 8–46 s (Nov 11, Nov 26 and
 * two on Nov 28) each posted a full acta to the public minutes channel, saying
 * in three sections that nothing happened. The shortest real working session
 * seen was 4 min (Nov 26), and it still publishes.
 */
export const MIN_PUBLISH_DURATION_MS = 2 * 60_000;
export const MIN_PUBLISH_WORDS = 25;

/** Cap one whisper invocation's audio (finalize-time batches of a whole assembly). */
export const MAX_BATCH_AUDIO_SEC = 600;
/**
 * Below this much speech a run of identical short segments can be genuine
 * («sí», «sí», «sí»…), so the repetition-loop check only applies above it.
 */
export const DEGENERATE_MIN_AUDIO_SEC = 20;

/**
 * Bursts shorter than this are skipped at transcribe time. Kept deliberately
 * low: whisper costs a full 30 s window per invocation regardless of length,
 * but discarding real speech is worse than paying for it. At 1 s this dropped
 * 32% of captured bursts in the 2026-08-16 assembly (72 of 228) — plenty of
 * them real short answers ("sí, de acuerdo").
 */
export const MIN_BURST_BYTES = PCM_BYTES_PER_SECOND / 2; // 0.5 s

/** Grace period before an emptied voice channel auto-ends its session. */
export const EMPTY_CHANNEL_GRACE_MS = 60_000;

/** Per-session artifact layout (both on disk and under the MinIO prefix). */
export const ARTIFACTS = {
   sessionMeta: "session.json",
   chat: "chat.jsonl",
   bursts: "bursts.jsonl",
   transcript: "transcript.jsonl",
   draft: "draft.md",
   minutes: "minuta.md",
   /** Rendered full transcript. Archive-only — never attached to the Discord post. */
   transcriptDoc: "transcripcion.md",
   /**
    * Live-transcription ledger: one line per burst already transcribed during
    * the meeting (file, speaker, timeline position, segments). Finalize treats
    * it as the source of truth and only transcribes bursts missing from it —
    * that is what makes mid-meeting transcription crash-safe.
    */
   liveLedger: "transcripts-live.jsonl",
   audioDir: "audio",
   whisperDir: "transcript",
} as const;

/**
 * Community vocabulary fed to whisper as its initial prompt (`--prompt`),
 * together with the session title and participants' names.
 *
 * Why (2026-09-23 audit of 7 real sessions): without it, the `small` model
 * heard the community's own words as Spanish look-alikes — «Repseta» for RevZ
 * (~20×, and it reached a published minuta), «Angelote»/«tajolote» for
 * Ajolote, «QIOS Comorisco» for Kiosco Morisco, and one member's nickname as a
 * Spanish word (29×, 5× in one minuta including under Compromisos). A/B on three
 * real clips at `-t 2`: every targeted term came out right, punctuation got
 * better, and wall time was unchanged. Keep it short: whisper only reads the
 * last ~224 tokens of a prompt.
 */
export const WHISPER_VOCABULARY =
   "Asamblea de Revolución Z (RevZ) en Discord. ChopperBot, camaradas, compañerxs, comisión, Agitprop, Comité Ajolote, Kiosco Morisco, el Chopo.";

/** Hard cap on the whisper prompt (characters), well inside its token window. */
export const WHISPER_PROMPT_MAX_CHARS = 600;

/**
 * Revolución Z's restricted `minutas-moderación` channel: conduct items from an
 * acta go here (only after an audience check), never to the public minutes.
 */
export const MODERATION_MINUTES_CHANNEL_ID = "1456850926806503555";
