/**
 * The OpenAI SDK sleeps for whatever `retry-after` a 429 carries, with no
 * upper bound, before retrying inside `chat.completions.create`. OpenCode Go
 * answers an exhausted usage window with `retry-after` set to the window reset,
 * which can be hours away. The 2026-12-11 incident: a general_chat turn slept
 * inside the SDK for about 3 hours, held an LLM gate slot and never reached the
 * quota fallback.
 *
 * This fetch wrapper leaves short throttles to the SDK's normal retries. A
 * longer requested wait is marked `x-should-retry: false`, the SDK's own
 * server-directed opt-out, so the 429 reaches the caller (and the Go quota
 * fallback) immediately.
 */
export const MAX_SDK_RETRY_AFTER_MS = 10_000;

export function retryAfterMs(headers: Headers, now = Date.now()) {
   const ms = Number.parseFloat(headers.get("retry-after-ms") ?? "");
   if (!Number.isNaN(ms)) return ms;
   const value = headers.get("retry-after");
   if (!value) return undefined;
   const seconds = Number.parseFloat(value);
   if (!Number.isNaN(seconds)) return seconds * 1000;
   const date = Date.parse(value);
   return Number.isNaN(date) ? undefined : date - now;
}

export const boundedRetryFetch: typeof fetch = async (input, init) => {
   const response = await fetch(input, init);
   if (response.status !== 429) return response;
   const wait = retryAfterMs(response.headers);
   if (wait === undefined || wait <= MAX_SDK_RETRY_AFTER_MS) return response;
   const headers = new Headers(response.headers);
   headers.set("x-should-retry", "false");
   return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
   });
};
