import { createReadStream } from "node:fs";
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { Agent, fetch, type RequestInit, type Response } from "undici";
import { log } from "../../log.js";
import type {
   TranscribeOptions,
   Transcriber,
   TranscriptSegment,
} from "./transcriber.js";

export interface RemoteTranscriberOptions {
   url: string;
   tokenFile: string;
   timeoutMs?: number;
   retryMs?: number;
   maxAttempts?: number;
   /** Default budget for waiting out 429 capacity refusals (45 s). */
   admissionWaitMs?: number;
}

/** The worker refused admission (HTTP 429). Its host is reachable; `reason`
 * is what its status endpoint said right after the refusal. */
export class RemoteRefusedError extends Error {
   constructor(readonly reason: string) {
      super(`Remote transcription HTTP 429 (${reason})`);
      this.name = "RemoteRefusedError";
   }
}

/** Worker's own Retry-After is 15 s; its headroom file is rewritten about
 * every 20 s, so a refusal re-asked one second later sees the same answer. */
const DEFAULT_RETRY_AFTER_MS = 15_000;
const MAX_RETRY_AFTER_MS = 30_000;

/** Stateless compute client: durable input and validated output stay on the Pi.
 * Bounded failures let FailoverTranscriber take over rather than stall a meeting. */
export class RemoteTranscriber implements Transcriber {
   private queue: Promise<unknown> = Promise.resolve();
   private readonly dispatcher = new Agent({
      connect: { timeout: 5_000 },
      headersTimeout: 3 * 60 * 60 * 1000,
      bodyTimeout: 3 * 60 * 60 * 1000,
   });

   private readonly statusUrl: string | null;

   constructor(private readonly options: RemoteTranscriberOptions) {
      const url = new URL(options.url);
      if (
         url.username ||
         url.password ||
         url.search ||
         url.hash ||
         !(
            url.protocol === "https:" ||
            (url.protocol === "http:" &&
               ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
         )
      )
         throw new Error(
            "Remote transcription requires HTTPS or a loopback tunnel",
         );
      // Burbuja worker: POST /workloads/v1/<name>/run, GET /workloads/v1/status.
      this.statusUrl = /\/[^/]+\/run$/.test(url.pathname)
         ? new URL(url.pathname.replace(/\/[^/]+\/run$/, "/status"), url).href
         : null;
   }

   isAvailable(): boolean {
      return true;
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
      const size = (await stat(wavPath)).size;
      if (size === 0 || size > 256 * 1024 * 1024)
         throw new Error("Invalid transcription audio size");
      const token = (await readFile(this.options.tokenFile, "utf8")).trim();
      if (token.length < 32)
         throw new Error("Invalid remote transcription credential");
      const admissionWaitMs = Math.max(
         0,
         opts?.admissionWaitMs ?? this.options.admissionWaitMs ?? 45_000,
      );
      const signal = AbortSignal.timeout(
         // 16 kHz mono s16 WAV. Allow twice audio duration + startup, with a
         // minute floor and the existing three-hour ceiling for long bursts,
         // plus whatever time capacity refusals may spend waiting.
         (this.options.timeoutMs ??
            Math.min(
               3 * 60 * 60 * 1000,
               Math.max(60_000, Math.ceil((size / 32_000) * 2_000 + 30_000)),
            )) + admissionWaitMs,
      );
      const admissionDeadline = Date.now() + admissionWaitMs;
      const maxAttempts = this.options.maxAttempts ?? 2;
      const parameters: Record<string, string> = {};
      if (opts?.prompt) parameters.prompt = opts.prompt;
      if (opts?.noContext) parameters.context = "0";
      // Transport/5xx failures spend `attempt`s; capacity refusals (429) wait
      // out the worker's Retry-After within the admission budget instead.
      let attempt = 0;
      while (true) {
         attempt++;
         signal.throwIfAborted();
         const body = createReadStream(wavPath);
         let response: Response;
         try {
            response = await fetch(this.options.url, {
               method: "POST",
               dispatcher: this.dispatcher,
               redirect: "error",
               headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "audio/wav",
                  "Content-Length": String(size),
                  "X-Workload-Parameters": Buffer.from(
                     JSON.stringify(parameters),
                  ).toString("base64"),
               },
               body: body as unknown as RequestInit["body"],
               duplex: "half",
               signal,
            } as RequestInit);
         } catch (error) {
            signal.throwIfAborted();
            // Transcription has no external side effects. A lost response can
            // safely repeat computation; only a validated response reaches the ledger.
            if (attempt >= maxAttempts) throw error;
            await delay(this.options.retryMs ?? 1_000, undefined, { signal });
            continue;
         } finally {
            body.destroy();
         }
         if (response.status === 429) {
            const waitMs = retryAfterMs(
               response.headers.get("retry-after"),
               this.options.retryMs ?? 1_000,
            );
            await response.body?.cancel();
            const reason = await this.refusalReason(token);
            if (Date.now() + waitMs > admissionDeadline)
               throw new RemoteRefusedError(reason);
            log.info(
               { reason, waitMs },
               "minutas.transcription_remote_admission_wait",
            );
            await delay(waitMs, undefined, { signal });
            attempt--;
            continue;
         }
         if ([502, 503, 504].includes(response.status)) {
            await response.body?.cancel();
            if (attempt >= maxAttempts)
               throw new Error(`Remote transcription HTTP ${response.status}`);
            await delay(this.options.retryMs ?? 1_000, undefined, { signal });
            continue;
         }
         // No retry for configuration/auth errors; the caller can use local compute.
         if (!response.ok) {
            await response.body?.cancel();
            throw new Error(`Remote transcription HTTP ${response.status}`);
         }
         const reader = response.body?.getReader();
         if (!reader) throw new Error("Missing transcription response");
         const chunks: Uint8Array[] = [];
         let length = 0;
         try {
            while (true) {
               const chunk = await reader.read();
               if (chunk.done) break;
               length += chunk.value.length;
               if (length > 4 * 1024 * 1024)
                  throw new Error("Transcription output too large");
               chunks.push(chunk.value);
            }
         } finally {
            await reader.cancel();
         }
         const raw = Buffer.concat(chunks).toString("utf8");
         const segments = parseRemoteTranscript(JSON.parse(raw));
         const temp = `${outBase}.json.remote-tmp`;
         try {
            await writeFile(temp, raw, { mode: 0o600 });
            await rename(temp, `${outBase}.json`);
         } finally {
            await rm(temp, { force: true });
         }
         return segments;
      }
   }

   /** Why the worker refused, from its status endpoint (diagnostics only:
    * the answer is read after the refusal and may already have changed). */
   private async refusalReason(token: string): Promise<string> {
      if (!this.statusUrl) return "unknown";
      try {
         const response = await fetch(this.statusUrl, {
            dispatcher: this.dispatcher,
            redirect: "error",
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(3_000),
         });
         if (!response.ok) {
            await response.body?.cancel();
            return `status HTTP ${response.status}`;
         }
         const status = (await response.json()) as {
            active?: unknown;
            headroom?: { admit?: unknown; reason?: unknown } | null;
         } | null;
         if (status?.active) return "busy";
         const headroom = status?.headroom;
         if (!headroom) return "headroom unavailable";
         if (headroom.admit === false)
            return typeof headroom.reason === "string"
               ? headroom.reason.slice(0, 80)
               : "headroom denied";
         // The monitor rewrites headroom every ~20 s; a refusal that is gone
         // by the time we ask was a momentary one.
         return "cleared";
      } catch {
         return "status unavailable";
      }
   }
}

/** Retry-After seconds → ms, clamped to [floorMs, 30 s]; HTTP-date or
 * missing values use the worker's documented 15 s. */
export function retryAfterMs(header: string | null, floorMs: number): number {
   const seconds =
      header !== null && /^\d+$/.test(header.trim())
         ? Number(header.trim())
         : null;
   const ms = seconds === null ? DEFAULT_RETRY_AFTER_MS : seconds * 1000;
   return Math.min(MAX_RETRY_AFTER_MS, Math.max(floorMs, ms));
}

export function parseRemoteTranscript(raw: unknown): TranscriptSegment[] {
   if (
      !raw ||
      typeof raw !== "object" ||
      !("transcription" in raw) ||
      !Array.isArray(raw.transcription)
   )
      throw new Error("Invalid remote transcription");
   return raw.transcription
      .map((item: unknown) => {
         const t = item as {
            text?: unknown;
            offsets?: { from?: unknown; to?: unknown };
         } | null;
         const start = t?.offsets?.from,
            end = t?.offsets?.to;
         if (
            typeof t?.text !== "string" ||
            typeof start !== "number" ||
            typeof end !== "number" ||
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start < 0 ||
            end < start
         )
            throw new Error("Invalid remote transcription segment");
         return {
            startMs: Math.round(start),
            endMs: Math.round(end),
            text: t.text.trim(),
         };
      })
      .filter((s) => s.text.length > 0);
}
