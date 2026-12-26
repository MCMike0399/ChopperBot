// A long SDK retry holds a shared inference slot and blocks queued turns.
// Keep short retries but surface longer throttles immediately.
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
