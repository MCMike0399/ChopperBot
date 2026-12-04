import { log } from "../../log.js";
import { RemoteRefusedError } from "./remote-transcriber.js";
import type {
   TranscribeOptions,
   Transcriber,
   TranscriptSegment,
} from "./transcriber.js";

interface FailoverOptions {
   /** Pi-only period after a remote failure (default 5 min). */
   cooldownMs?: number;
   /** Pi-only period after a capacity refusal (default 1 min): the worker is
    * up and its headroom changes every ~20 s, so retry it sooner. */
   refusedCooldownMs?: number;
   /** Refusal-only outages alert once they last this long (default 10 min);
    * any other failure alerts at once. */
   refusalAlertGraceMs?: number;
   /** Repeat the outage notice while it lasts (default 6 h). */
   realertMs?: number;
   now?: () => number;
   onTransition?: (
      backend: "local_fallback" | "remote",
      reason?: string,
   ) => Promise<void>;
}

/** One queue owns both engines: a lost remote response never races a local
 * write to the same transcript or starts an unbounded pile of Pi processes. */
export class FailoverTranscriber implements Transcriber {
   private queue: Promise<unknown> = Promise.resolve();
   private retryAt: number | null = null;
   private lastOutageNoticeAt: number | null = null;
   /** First failure since the last remote success. */
   private outageStartedAt: number | null = null;
   /** Whether this outage has had any failure other than a refusal. */
   private outageHardFailure = false;

   constructor(
      private readonly remote: Transcriber,
      private readonly local: Transcriber,
      private readonly options: FailoverOptions = {},
   ) {}

   isAvailable(): boolean {
      return this.remote.isAvailable() || this.local.isAvailable();
   }

   status(): {
      backend: "remote" | "local_fallback";
      localAvailable: boolean;
      remoteRetryAt: number | null;
   } {
      return {
         backend: this.retryAt === null ? "remote" : "local_fallback",
         localAvailable: this.local.isAvailable(),
         remoteRetryAt: this.retryAt,
      };
   }

   transcribe(
      wavPath: string,
      outBase: string,
      opts?: TranscribeOptions,
   ): Promise<TranscriptSegment[]> {
      const run = this.queue.then(() => this.run(wavPath, outBase, opts));
      this.queue = run.catch(() => {});
      return run;
   }

   private async run(
      wavPath: string,
      outBase: string,
      opts?: TranscribeOptions,
   ): Promise<TranscriptSegment[]> {
      const now = this.options.now ?? Date.now;
      if (this.retryAt === null || now() >= this.retryAt) {
         try {
            // Healthy: wait out a momentary capacity refusal (DiveMac is ~20×
            // faster than the Pi's two threads). In fallback, a probe asks once.
            const segments = await this.remote.transcribe(
               wavPath,
               outBase,
               this.retryAt === null ? opts : { ...opts, admissionWaitMs: 0 },
            );
            if (this.retryAt !== null) {
               log.info(
                  { outageMs: now() - (this.outageStartedAt ?? now()) },
                  "minutas.transcription_remote_recovered",
               );
               // Only announce recovery from an outage someone was told about.
               if (this.lastOutageNoticeAt !== null) void this.notify("remote");
            }
            this.retryAt = null;
            this.lastOutageNoticeAt = null;
            this.outageStartedAt = null;
            this.outageHardFailure = false;
            return segments;
         } catch (err) {
            const refused = err instanceof RemoteRefusedError;
            this.outageStartedAt ??= now();
            if (!refused) this.outageHardFailure = true;
            // One notice per outage hid a two-week refusal (2026-11-17→28):
            // repeat it while the outage lasts so someone fixes the worker.
            // Momentary refusals (2026-12-01: 16 in three meetings, each over
            // within minutes) don't page anyone.
            const due =
               this.outageHardFailure ||
               now() - this.outageStartedAt >=
                  (this.options.refusalAlertGraceMs ?? 10 * 60_000);
            const notify =
               due &&
               (this.lastOutageNoticeAt === null ||
                  now() - this.lastOutageNoticeAt >=
                     (this.options.realertMs ?? 6 * 60 * 60_000));
            this.retryAt =
               now() +
               (refused
                  ? (this.options.refusedCooldownMs ?? 60_000)
                  : (this.options.cooldownMs ?? 5 * 60_000));
            log.warn(
               {
                  err,
                  reason: refused ? err.reason : undefined,
                  retryAt: this.retryAt,
                  localAvailable: this.local.isAvailable(),
               },
               "minutas.transcription_local_fallback",
            );
            if (notify) {
               this.lastOutageNoticeAt = now();
               void this.notify(
                  "local_fallback",
                  refused ? err.reason : undefined,
               );
            }
            if (!this.local.isAvailable())
               throw new Error(
                  "Remote transcription failed and local whisper is unavailable",
                  { cause: err },
               );
         }
      }
      if (!this.local.isAvailable())
         throw new Error(
            "Local whisper fallback is unavailable; audio retained for recovery",
         );
      return this.local.transcribe(wavPath, outBase, opts);
   }

   private async notify(
      backend: "local_fallback" | "remote",
      reason?: string,
   ): Promise<void> {
      try {
         await (reason === undefined
            ? this.options.onTransition?.(backend)
            : this.options.onTransition?.(backend, reason));
      } catch (err) {
         log.warn({ err }, "minutas.transcription_transition_alert_failed");
      }
   }
}
