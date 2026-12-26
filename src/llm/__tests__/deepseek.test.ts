import { afterEach, beforeEach, expect, test, vi } from "vitest";

const directURL = "https://api.deepseek.com/v1/chat/completions";
const searchURL = "https://api.deepseek.com/v1/tools/search";
const endpointLog: Array<{ url: string; auth: string | null }> = [];

beforeEach(() => {
   vi.resetModules();
   vi.stubEnv("LLM_CHAT_PROVIDER", "opencode-go");
   vi.stubEnv("OPENCODE_GO_API_KEY", "go-chat-key");
   vi.stubEnv("DEEPSEEK_API_KEY", "deepseek-test-key");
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

test("chat and search use the same DeepSeek key even with stale provider settings", async () => {
   let calls = 0;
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
      expect(request.url).toBe(directURL);
      expect(body.model).toBe("deepseek-flash");
      if (++calls === 1) {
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
      if (calls === 2) {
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
   expect(endpointLog).toEqual(
      [directURL, searchURL, directURL].map((url) => ({
         url,
         auth: "Bearer deepseek-test-key",
      })),
   );
});

test("an hours-long retry-after fails promptly without changing providers", async () => {
   mockFetch(
      () =>
         new Response("rate limited", {
            status: 429,
            headers: { "retry-after": "10800" },
         }),
   );
   const { ask } = await import("../client.js");
   const { composeToolSources } = await import("../../tools/source.js");
   await expect(
      ask({
         system: "Test",
         messages: [{ role: "user", content: "Hi" }],
         tools: composeToolSources([]),
      }),
   ).rejects.toMatchObject({ status: 429 });
   expect(endpointLog).toEqual([
      { url: directURL, auth: "Bearer deepseek-test-key" },
   ]);
});
