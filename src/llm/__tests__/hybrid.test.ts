import { afterEach, beforeEach, expect, test, vi } from "vitest";

const chatURL = "https://opencode.ai/inference/go/openai/v1/chat/completions";
const searchURL = "https://api.deepseek.com/v1/tools/search";
const endpointLog: Array<{ url: string; auth: string | null }> = [];

beforeEach(() => {
   vi.resetModules();
   vi.stubEnv("LLM_CHAT_PROVIDER", "opencode-go");
   vi.stubEnv("OPENCODE_GO_API_KEY", "go-chat-key");
   vi.stubEnv("DEEPSEEK_API_KEY", "deepseek-search-key");
   endpointLog.length = 0;
});

afterEach(() => {
   vi.unstubAllGlobals();
   vi.unstubAllEnvs();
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

test("an exhausted Go allowance never falls back to paid DeepSeek inference", async () => {
   mockFetch(() =>
      Response.json(
         { error: { message: "Go usage limit reached" } },
         { status: 429, headers: { "x-should-retry": "false" } },
      ),
   );
   const { ask } = await import("../client.js");
   const { composeToolSources } = await import("../../tools/source.js");
   await expect(
      ask({
         system: "Respond in Spanish.",
         messages: [{ role: "user", content: "Hola" }],
         tools: composeToolSources([]),
      }),
   ).rejects.toMatchObject({ status: 429 });
   expect(endpointLog).toEqual([{ url: chatURL, auth: "Bearer go-chat-key" }]);
});
