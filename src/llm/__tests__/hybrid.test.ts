import { afterEach, beforeEach, expect, test, vi } from "vitest";

const chatURL = "https://opencode.ai/inference/go/openai/v1/chat/completions";
const usageURL = "https://opencode.ai/inference/go/v1/usage";
const directURL = "https://api.deepseek.com/v1/chat/completions";
const searchURL = "https://api.deepseek.com/v1/tools/search";
const endpointLog: Array<{ url: string; auth: string | null }> = [];

beforeEach(() => {
   vi.resetModules();
   vi.stubEnv("LLM_CHAT_PROVIDER", "opencode-go");
   vi.stubEnv("OPENCODE_GO_API_KEY", "go-chat-key");
   vi.stubEnv("DEEPSEEK_API_KEY", "deepseek-search-key");
   vi.stubEnv("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1");
   vi.stubEnv("DEEPSEEK_MODEL_ID", "deepseek-flash");
   vi.stubEnv("OPENCODE_GO_QUOTA_FALLBACK", "true");
   endpointLog.length = 0;
});

afterEach(() => {
   vi.unstubAllGlobals();
   vi.unstubAllEnvs();
   vi.useRealTimers();
});

function mockFetch(
   respond: (request: Request) => Response | Promise<Response>,
) {
   vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const request = new Request(url, init);
      endpointLog.push({
         url: request.url,
         auth: request.headers.get("authorization"),
      });
      return respond(request);
   });
}

function completion(content: string) {
   return Response.json({
      choices: [{ message: { content }, finish_reason: "stop" }],
   });
}

test("Go carries the conversation and tool result while only DeepSeek receives the search key", async () => {
   const sessions: Array<string | null> = [];
   const answer = "Encontré la fuente: https://example.org/fixture";
   mockFetch(async (request) => {
      const body = await request.json();
      if (request.url === searchURL) {
         expect(body).toEqual({
            query: "consulta pública",
            count: 5,
            need_content: false,
         });
         return Response.json({
            results: [{ title: "Fuente", url: "https://example.org/fixture" }],
         });
      }
      expect(request.url).toBe(chatURL);
      expect(request.headers.get("user-agent")).toBe("ChopperBot");
      expect(body.model).toBe("deepseek-v4.1-flash");
      sessions.push(request.headers.get("x-opencode-session"));
      if (sessions.length === 1) {
         expect(body.tool_choice.function.name).toBe("web_search");
         expect(body.thinking.type).toBe("disabled");
         return Response.json({
            choices: [
               {
                  finish_reason: "tool_calls",
                  message: {
                     content: null,
                     tool_calls: [
                        {
                           id: "lookup",
                           type: "function",
                           function: {
                              name: "web_search",
                              arguments: JSON.stringify({
                                 query: "consulta pública",
                              }),
                           },
                        },
                     ],
                  },
               },
            ],
         });
      }
      if (sessions.length === 2) {
         expect(body.messages.at(-1)).toMatchObject({
            role: "tool",
            tool_call_id: "lookup",
         });
         expect(body.messages.at(-1).content).toContain(
            "https://example.org/fixture",
         );
         expect(body.thinking.type).toBe("enabled");
      }
      return completion(answer);
   });

   const { ask } = await import("../client.js");
   const { composeToolSources } = await import("../../tools/source.js");
   const turn = {
      conversationKey: "discord:private-channel-id",
      system: "Respond in Spanish.",
      messages: [
         { role: "user" as const, content: "Busca en internet la fuente." },
      ],
      tools: composeToolSources([]),
   };
   await expect(
      ask({
         ...turn,
         webSearch: true,
         webSearchRequestText: turn.messages[0].content,
      }),
   ).resolves.toBe(answer);
   await ask(turn);
   await ask({ ...turn, conversationKey: "discord:another-channel" });

   expect(sessions[0]).toBeTruthy();
   expect(sessions[0]).not.toContain("private-channel-id");
   expect(sessions.slice(0, 3)).toEqual(Array(3).fill(sessions[0]));
   expect(sessions[3]).not.toBe(sessions[0]);
   expect(endpointLog).toEqual([
      { url: chatURL, auth: "Bearer go-chat-key" },
      { url: searchURL, auth: "Bearer deepseek-search-key" },
      ...Array(3).fill({ url: chatURL, auth: "Bearer go-chat-key" }),
   ]);
});

function goDenied() {
   return Response.json(
      { error: { message: "Go rejected the completion" } },
      { status: 429, headers: { "x-should-retry": "false" } },
   );
}

function goUsage(
   blocked: Partial<Record<"rolling" | "weekly" | "monthly", string>>,
) {
   const meter = (key: keyof typeof blocked) => ({
      status: blocked[key] ? "rate-limited" : "ok",
      percent: blocked[key] ? 100 : 42,
      resetsAt: blocked[key] ?? "2026-12-31T00:00:00Z",
   });
   return Response.json({
      usage: {
         rolling: meter("rolling"),
         weekly: meter("weekly"),
         monthly: meter("monthly"),
      },
   });
}

async function chatTurn() {
   const { ask } = await import("../client.js");
   const { composeToolSources } = await import("../../tools/source.js");
   return {
      ask,
      input: {
         system: "Respond in Spanish.",
         messages: [{ role: "user" as const, content: "Hola" }],
         tools: composeToolSources([]),
      },
   };
}

test("confirmed quota uses paid DeepSeek until the last blocked window resets, then returns to Go", async () => {
   vi.useFakeTimers({ toFake: ["Date"] });
   vi.setSystemTime(new Date("2026-12-08T20:00:00Z"));
   const rollingReset = "2026-12-08T21:00:00Z";
   const weeklyReset = "2026-12-14T00:00:00Z";
   let recovered = false;
   mockFetch(async (request) => {
      if (request.url === chatURL)
         return recovered ? completion("Go") : goDenied();
      if (request.url === usageURL)
         return goUsage({ rolling: rollingReset, weekly: weeklyReset });
      expect(request.url).toBe(directURL);
      expect(request.headers.get("x-opencode-session")).toBeNull();
      expect(await request.json()).toMatchObject({ model: "deepseek-flash" });
      return completion("DeepSeek");
   });

   const { ask, input } = await chatTurn();
   const { llmRoutingSnapshot } = await import("../go-quota.js");
   await expect(ask(input)).resolves.toBe("DeepSeek");
   expect(llmRoutingSnapshot()).toMatchObject({
      provider: "deepseek",
      quota: { mode: "fallback", limits: ["rolling", "weekly"] },
   });
   vi.setSystemTime(new Date(rollingReset));
   await expect(ask(input)).resolves.toBe("DeepSeek");
   vi.setSystemTime(new Date(weeklyReset));
   recovered = true;
   await expect(ask(input)).resolves.toBe("Go");
   expect(llmRoutingSnapshot()).toMatchObject({
      provider: "opencode-go",
      quota: { mode: "go" },
   });

   expect(endpointLog).toEqual([
      { url: chatURL, auth: "Bearer go-chat-key" },
      { url: usageURL, auth: "Bearer go-chat-key" },
      { url: directURL, auth: "Bearer deepseek-search-key" },
      { url: directURL, auth: "Bearer deepseek-search-key" },
      { url: chatURL, auth: "Bearer go-chat-key" },
   ]);
});

test("an ordinary Go throttle with available allowance does not start paid inference", async () => {
   mockFetch((request) =>
      request.url === usageURL ? goUsage({}) : goDenied(),
   );
   const { ask, input } = await chatTurn();
   await expect(ask(input)).rejects.toMatchObject({ status: 429 });
   expect(endpointLog.map(({ url }) => url)).toEqual([chatURL, usageURL]);
});

test.each(["disabled", "usage unavailable", "authentication failed"])(
   "%s does not authorize paid fallback",
   async (reason) => {
      if (reason === "disabled") vi.stubEnv("OPENCODE_GO_QUOTA_FALLBACK", "");
      mockFetch((request) => {
         if (request.url === usageURL)
            return new Response(null, { status: 503 });
         expect(request.url).toBe(chatURL);
         return reason === "authentication failed"
            ? new Response(null, { status: 401 })
            : goDenied();
      });
      const { ask, input } = await chatTurn();
      await expect(ask(input)).rejects.toMatchObject({
         status: reason === "authentication failed" ? 401 : 429,
      });
      expect(endpointLog.map(({ url }) => url)).toEqual(
         reason === "usage unavailable" ? [chatURL, usageURL] : [chatURL],
      );
   },
);

test("a mid-turn quota switch preserves an already executed tool result", async () => {
   let goCompletions = 0;
   const handle = vi.fn(async () => ({
      status: "success" as const,
      payload: { receipt: "event-42" },
   }));
   mockFetch(async (request) => {
      if (request.url === usageURL)
         return goUsage({ monthly: "2090-01-01T00:00:00Z" });
      const body = await request.json();
      if (request.url === chatURL) {
         if (++goCompletions > 1) return goDenied();
         return Response.json({
            choices: [
               {
                  finish_reason: "tool_calls",
                  message: {
                     content: null,
                     reasoning_content: "Need the event creation tool.",
                     tool_calls: [
                        {
                           id: "create",
                           type: "function",
                           function: { name: "create_event", arguments: "{}" },
                        },
                     ],
                  },
               },
            ],
         });
      }
      expect(request.url).toBe(directURL);
      expect(body.messages.at(-1)).toMatchObject({
         role: "tool",
         tool_call_id: "create",
      });
      expect(body.messages.at(-1).content).toContain("event-42");
      expect(body.messages.at(-2).reasoning_content).toBe(
         "Need the event creation tool.",
      );
      return completion("Evento creado.");
   });
   const { ask, input } = await chatTurn();
   await expect(
      ask({
         ...input,
         tools: {
            tools: [
               {
                  name: "create_event",
                  description: "Create an event",
                  inputSchema: { type: "object", properties: {} },
               },
            ],
            handle,
         },
      }),
   ).resolves.toBe("Evento creado.");
   expect(handle).toHaveBeenCalledTimes(1);
});

test("overlapping Go denials share one usage read before using paid fallback", async () => {
   let bothStarted!: () => void;
   const started = new Promise<void>((resolve) => {
      bothStarted = resolve;
   });
   let requests = 0;
   mockFetch(async (request) => {
      if (request.url === chatURL) {
         if (++requests === 2) bothStarted();
         await started;
         return goDenied();
      }
      if (request.url === usageURL)
         return goUsage({ monthly: "2090-01-01T00:00:00Z" });
      expect(request.url).toBe(directURL);
      return completion("DeepSeek");
   });
   const { ask, input } = await chatTurn();
   await expect(Promise.all([ask(input), ask(input)])).resolves.toEqual([
      "DeepSeek",
      "DeepSeek",
   ]);
   expect(endpointLog.filter(({ url }) => url === usageURL)).toHaveLength(1);
});

test("cancellation during quota confirmation never pays for the abandoned turn", async () => {
   let cancelled = false;
   mockFetch((request) => {
      if (request.url === chatURL) return goDenied();
      expect(request.url).toBe(usageURL);
      cancelled = true;
      return goUsage({ rolling: "2090-01-01T00:00:00Z" });
   });
   const { ask, input } = await chatTurn();
   const { llmHealth } = await import("../health.js");
   await expect(
      ask({ ...input, shouldAbort: () => cancelled }),
   ).rejects.toMatchObject({ name: "TurnAbortedError" });
   expect(endpointLog.map(({ url }) => url)).toEqual([chatURL, usageURL]);
   expect(llmHealth.snapshot().consecutive_failures).toBe(0);
});

// Go's real quota denial (observed 2026-12-11): retry-after set to the window
// reset, hours away, and no x-should-retry header. Before the fix the SDK slept
// for the whole retry-after inside the request and the turn froze.
function goQuotaDenied(retryAfterSeconds: string) {
   return Response.json(
      {
         type: "error",
         error: {
            type: "GoUsageLimitError",
            message: "OpenCode Go usage limit reached (5-hour)",
         },
      },
      { status: 429, headers: { "retry-after": retryAfterSeconds } },
   );
}

test("a real-shaped Go quota denial reaches paid DeepSeek without waiting for the reset", async () => {
   mockFetch((request) => {
      if (request.url === chatURL) return goQuotaDenied("11083");
      if (request.url === usageURL)
         return goUsage({ rolling: "2099-01-01T00:00:00Z" });
      return completion("DeepSeek");
   });
   const { ask, input } = await chatTurn();
   await expect(ask(input)).resolves.toBe("DeepSeek");
   expect(endpointLog.map(({ url }) => url)).toEqual([
      chatURL,
      usageURL,
      directURL,
   ]);
}, 2_000);

test("a short Go throttle is still retried on Go without a usage read", async () => {
   let denials = 0;
   mockFetch((request) => {
      expect(request.url).toBe(chatURL);
      return denials++ === 0 ? goQuotaDenied("0") : completion("Go");
   });
   const { ask, input } = await chatTurn();
   await expect(ask(input)).resolves.toBe("Go");
   expect(endpointLog.map(({ url }) => url)).toEqual([chatURL, chatURL]);
});
