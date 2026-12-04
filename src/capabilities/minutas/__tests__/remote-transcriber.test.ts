import { createServer, type Server } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { FailoverTranscriber } from "../failover-transcriber.js";
import type { RemoteTranscriberOptions } from "../remote-transcriber.js";
import {
   RemoteRefusedError,
   RemoteTranscriber,
   parseRemoteTranscript,
   retryAfterMs,
} from "../remote-transcriber.js";

const servers: Server[] = [];
const dirs: string[] = [];
afterEach(async () => {
   await Promise.all(
      servers.splice(0).map(
         (s) =>
            new Promise<void>((r) => {
               s.close(() => r());
               s.closeAllConnections();
            }),
      ),
   );
   await Promise.all(
      dirs.splice(0).map((d) => rm(d, { recursive: true, force: true })),
   );
});

async function fixture(
   handler: Parameters<typeof createServer>[0],
   options: Partial<RemoteTranscriberOptions> = {},
) {
   const server = createServer(handler);
   servers.push(server);
   await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
   const address = server.address() as { port: number };
   const dir = await mkdtemp(join(tmpdir(), "remote-transcriber-"));
   dirs.push(dir);
   await writeFile(join(dir, "token"), "x".repeat(48));
   await writeFile(join(dir, "audio.wav"), "synthetic audio");
   return {
      dir,
      client: new RemoteTranscriber({
         url: `http://127.0.0.1:${address.port}/workloads/v1/transcription/run`,
         tokenFile: join(dir, "token"),
         retryMs: 1,
         timeoutMs: 3000,
         admissionWaitMs: 0,
         ...options,
      }),
   };
}

/** The worker's status body, as Burbuja.Worker serves it. */
function statusBody(headroom: { admit: boolean; reason: string } | null) {
   return JSON.stringify({ active: null, completed: 1, failed: 0, headroom });
}

it("waits out the worker's Retry-After on a capacity refusal, sends options and retains raw output", async () => {
   let posts = 0;
   const raw = {
      transcription: [{ offsets: { from: 0, to: 1000 }, text: " hola " }],
   };
   const { dir, client } = await fixture(
      (req, res) => {
         expect(req.headers.authorization).toBe(`Bearer ${"x".repeat(48)}`);
         if (req.method === "GET") {
            expect(req.url).toBe("/workloads/v1/status");
            res.end(statusBody({ admit: false, reason: "CPU saturated" }));
            return;
         }
         const params = JSON.parse(
            Buffer.from(
               req.headers["x-workload-parameters"] as string,
               "base64",
            ).toString(),
         );
         expect(params).toEqual({ prompt: "Vocabulary", context: "0" });
         req.resume();
         if (++posts === 1) {
            res.writeHead(429, { "Retry-After": "0" });
            res.end();
         } else {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify(raw));
         }
      },
      { admissionWaitMs: 1_000 },
   );
   await expect(
      client.transcribe(join(dir, "audio.wav"), join(dir, "out"), {
         prompt: "Vocabulary",
         noContext: true,
      }),
   ).resolves.toEqual([{ startMs: 0, endMs: 1000, text: "hola" }]);
   expect(JSON.parse(await readFile(join(dir, "out.json"), "utf8"))).toEqual(
      raw,
   );
   expect(posts).toBe(2);
});

it("gives up on a refusal that outlasts the admission budget, with the worker's reason", async () => {
   let posts = 0;
   const { dir, client } = await fixture(
      (req, res) => {
         if (req.method === "GET") {
            res.end(
               statusBody({
                  admit: false,
                  reason: "protected service unhealthy",
               }),
            );
            return;
         }
         posts++;
         req.resume();
         res.writeHead(429, { "Retry-After": "15" });
         res.end();
      },
      { admissionWaitMs: 2_000 },
   );
   const started = Date.now();
   const err = await client
      .transcribe(join(dir, "audio.wav"), join(dir, "out"))
      .catch((e: unknown) => e);
   expect(err).toBeInstanceOf(RemoteRefusedError);
   expect((err as RemoteRefusedError).reason).toBe(
      "protected service unhealthy",
   );
   // 15 s Retry-After cannot fit a 2 s budget: no pointless wait, one ask.
   expect(Date.now() - started).toBeLessThan(1_500);
   expect(posts).toBe(1);
});

it.each([
   ["busy worker", { active: "transcription", headroom: null }, "busy"],
   [
      "refusal already cleared",
      { active: null, headroom: { admit: true, reason: "available" } },
      "cleared",
   ],
   ["status unreachable", null, "status HTTP 500"],
])("names the refusal reason: %s", async (_label, status, reason) => {
   const { dir, client } = await fixture((req, res) => {
      if (req.method === "GET") {
         if (status === null) res.writeHead(500);
         res.end(JSON.stringify(status));
         return;
      }
      req.resume();
      res.writeHead(429);
      res.end();
   });
   await expect(
      client.transcribe(join(dir, "audio.wav"), join(dir, "out")),
   ).rejects.toMatchObject({ reason });
});

it("reads Retry-After as bounded seconds, defaulting to the worker's 15 s", () => {
   expect(retryAfterMs("15", 1_000)).toBe(15_000);
   expect(retryAfterMs(null, 1_000)).toBe(15_000);
   expect(retryAfterMs("Wed, 21 Oct 2026 07:28:00 GMT", 1_000)).toBe(15_000);
   expect(retryAfterMs("600", 1_000)).toBe(30_000);
   expect(retryAfterMs("0", 1_000)).toBe(1_000);
});

it("does not retry authentication errors inside the remote client", async () => {
   let calls = 0;
   const { dir, client } = await fixture((req, res) => {
      ++calls;
      req.resume();
      res.writeHead(401);
      res.end();
   });
   await expect(
      client.transcribe(join(dir, "audio.wav"), join(dir, "out")),
   ).rejects.toThrow("HTTP 401");
   expect(calls).toBe(1);
   expect(await readFile(join(dir, "audio.wav"), "utf8")).toBe(
      "synthetic audio",
   );
});

it.each([401, 429, 500, 502, 503, 504])(
   "automatically falls back after bounded HTTP %s failure without sending Pi paths",
   async (status) => {
      let calls = 0;
      const { dir, client } = await fixture((req, res) => {
         if (req.method === "GET") {
            res.end(statusBody({ admit: false, reason: "CPU saturated" }));
            return;
         }
         calls++;
         const chunks: Buffer[] = [];
         req.on("data", (chunk) => chunks.push(chunk));
         req.on("end", () => {
            expect(Buffer.concat(chunks).toString()).toBe("synthetic audio");
            expect(req.headers["x-workload-parameters"]).toBe(
               Buffer.from("{}").toString("base64"),
            );
            res.writeHead(status);
            res.end();
         });
      });
      const local = {
         isAvailable: () => true,
         transcribe: vi.fn(async () => [
            { startMs: 0, endMs: 1, text: "local" },
         ]),
      };
      const t = new FailoverTranscriber(client, local);
      expect(
         await t.transcribe(join(dir, "audio.wav"), join(dir, "out")),
      ).toEqual([{ startMs: 0, endMs: 1, text: "local" }]);
      // 5xx/transport get a second attempt; a refusal that outlasts the
      // admission budget (zero here) is not re-asked a second later.
      expect(calls).toBe([502, 503, 504].includes(status) ? 2 : 1);
      expect(local.transcribe).toHaveBeenCalledTimes(1);
      expect(await readFile(join(dir, "audio.wav"), "utf8")).toBe(
         "synthetic audio",
      );
   },
);

it.each(["headers", "body"])(
   "aborts a stalled remote %s before invoking Pi fallback",
   async (stall) => {
      let closed = false;
      const { dir, client } = await fixture(
         (req, res) => {
            req.resume();
            res.on("close", () => {
               closed = true;
            });
            if (stall === "body") {
               res.writeHead(200);
               res.write('{"transcription":[');
            }
         },
         { timeoutMs: 100 },
      );
      const local = {
         isAvailable: () => true,
         transcribe: vi.fn(async () => []),
      };
      const t = new FailoverTranscriber(client, local);
      expect(
         await t.transcribe(join(dir, "audio.wav"), join(dir, "out")),
      ).toEqual([]);
      await vi.waitFor(() => expect(closed).toBe(true));
      expect(local.transcribe).toHaveBeenCalledTimes(1);
      await expect(readFile(join(dir, "out.json"))).rejects.toThrow();
   },
);

it("bounds transport retries and rejects invalid worker output before Pi fallback", async () => {
   let calls = 0;
   const { dir, client } = await fixture((req) => {
      calls++;
      req.socket.destroy();
   });
   const local = { isAvailable: () => true, transcribe: vi.fn(async () => []) };
   const t = new FailoverTranscriber(client, local);
   await expect(
      t.transcribe(join(dir, "audio.wav"), join(dir, "out")),
   ).resolves.toEqual([]);
   expect(calls).toBe(2);
   const bad = await fixture((req, res) => {
      req.resume();
      res.end('{"transcription":[{}]}');
   });
   await expect(
      new FailoverTranscriber(bad.client, local).transcribe(
         join(bad.dir, "audio.wav"),
         join(bad.dir, "out"),
      ),
   ).resolves.toEqual([]);
   await expect(readFile(join(bad.dir, "out.json"))).rejects.toThrow();
});

it("recovers a transient worker failure before acknowledging the audio", async () => {
   let calls = 0;
   const { dir, client } = await fixture((req, res) => {
      req.resume();
      if (++calls === 1) {
         res.writeHead(503);
         res.end();
      } else res.end(JSON.stringify({ transcription: [] }));
   });
   await expect(
      client.transcribe(join(dir, "audio.wav"), join(dir, "out")),
   ).resolves.toEqual([]);
   expect(calls).toBe(2);
});

it("scales the deadline to audio duration using an integer number of milliseconds", async () => {
   const { dir, client } = await fixture(
      (req, res) => {
         req.resume();
         req.on("end", () => res.end('{"transcription":[]}'));
      },
      { timeoutMs: undefined },
   );
   await writeFile(join(dir, "audio.wav"), Buffer.alloc(32_000 * 31 + 44));
   const timeout = vi.spyOn(AbortSignal, "timeout");
   try {
      await expect(
         client.transcribe(join(dir, "audio.wav"), join(dir, "out")),
      ).resolves.toEqual([]);
      expect(timeout).toHaveBeenCalledWith(92_003);
   } finally {
      timeout.mockRestore();
   }
});

it("rejects malformed output instead of ledgering missing speech as silence", () => {
   for (const value of [
      {},
      null,
      { transcription: [{}] },
      { transcription: [{ text: "bad", offsets: { from: 20, to: 10 } }] },
   ])
      expect(() => parseRemoteTranscript(value)).toThrow();
   expect(parseRemoteTranscript({ transcription: [] })).toEqual([]);
});

it("requires encrypted transport except for an existing loopback tunnel", () => {
   expect(
      () =>
         new RemoteTranscriber({
            url: "http://example.com/run",
            tokenFile: "token",
         }),
   ).toThrow();
   expect(
      () =>
         new RemoteTranscriber({
            url: "https://user:pass@example.com/run",
            tokenFile: "token",
         }),
   ).toThrow();
});
