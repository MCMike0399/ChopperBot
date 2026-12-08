import { z } from "zod";
import { config, directDeepSeekBackend, textBackend } from "../config.js";
import { log } from "../log.js";

const GO_USAGE_URL = "https://opencode.ai/inference/go/v1/usage";
const UNKNOWN_RESET_RECHECK_MS = 60_000;
const meter = z.object({
   status: z.enum(["ok", "rate-limited"]),
   resetsAt: z.string().nullish(),
});
const usageResponse = z.object({
   usage: z.object({ rolling: meter, weekly: meter, monthly: meter }),
});

type Hold = { retryAt: number; limits: string[] };

class GoQuotaFallback {
   private hold: Hold | undefined;
   private checking: Promise<Hold | undefined> | undefined;

   constructor(private readonly key: string) {}

   snapshot() {
      const hold = this.hold;
      if (!hold) return { mode: "go" as const };
      return {
         mode:
            Date.now() < hold.retryAt
               ? ("fallback" as const)
               : ("retry_due" as const),
         retry_at: new Date(hold.retryAt).toISOString(),
         limits: [...hold.limits],
      };
   }

   async complete<T>(
      go: () => Promise<T>,
      direct: () => Promise<T>,
   ): Promise<T> {
      const previous = this.hold;
      if (previous && Date.now() < previous.retryAt) return direct();
      try {
         const reply = await go();
         // A request that started before the quota denial cannot end the hold.
         if (previous && this.hold === previous) {
            this.hold = undefined;
            log.info("llm.go_quota.recovered");
         }
         return reply;
      } catch (err) {
         if ((err as { status?: unknown } | null)?.status !== 429) throw err;
         if (!(await this.confirmQuota())) throw err;
         return direct();
      }
   }

   private async confirmQuota(): Promise<Hold | undefined> {
      if (this.hold && Date.now() < this.hold.retryAt) return this.hold;
      // In-flight chat requests can hit the same limit together. Share the
      // read and its state update instead of racing multiple reset deadlines.
      this.checking ??= this.readUsage().finally(() => {
         this.checking = undefined;
      });
      return this.checking;
   }

   private async readUsage(): Promise<Hold | undefined> {
      try {
         const response = await fetch(GO_USAGE_URL, {
            headers: {
               Authorization: `Bearer ${this.key}`,
               "User-Agent": "ChopperBot",
            },
            redirect: "error",
            signal: AbortSignal.timeout(5_000),
         });
         if (!response.ok) {
            await response.body?.cancel();
            log.warn(
               { status: response.status },
               "llm.go_quota.usage_unavailable",
            );
            return;
         }
         const { usage } = usageResponse.parse(await response.json());
         const blocked = Object.entries(usage).filter(
            ([, value]) => value.status === "rate-limited",
         );
         if (!blocked.length) return;
         const now = Date.now();
         const retryAt = Math.max(
            ...blocked.map(([, value]) => {
               const reset = Date.parse(value.resetsAt ?? "");
               return reset > now ? reset : now + UNKNOWN_RESET_RECHECK_MS;
            }),
         );
         this.hold = { retryAt, limits: blocked.map(([key]) => key) };
         log.warn(this.snapshot(), "llm.go_quota.paid_fallback");
         return this.hold;
      } catch {
         log.warn("llm.go_quota.usage_unavailable");
      }
   }
}

export const goQuotaFallback =
   config.OPENCODE_GO_QUOTA_FALLBACK &&
   textBackend.provider === "opencode-go" &&
   textBackend.apiKey
      ? new GoQuotaFallback(textBackend.apiKey)
      : undefined;

export function llmRoutingSnapshot() {
   const quota = goQuotaFallback?.snapshot() ?? { mode: "disabled" as const };
   const { provider, modelId, baseUrl, maxOutputTokens } =
      quota.mode === "fallback" ? directDeepSeekBackend : textBackend;
   return { provider, modelId, baseUrl, maxOutputTokens, quota };
}
