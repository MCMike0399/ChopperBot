# LLM client (`src/llm/client.ts`)

> Topic doc — part of the [CLAUDE.md](../CLAUDE.md) router. Read it BEFORE working in this area, and keep it current in the same change as any behavior change (doc protocol ①/② in the index).

**One model, one loop.** Every model turn runs on **DeepSeek V4.1 Flash** through the OpenAI-compatible chat-completions API. The same request can carry text, images and tools. Direct DeepSeek (`deepseek-flash`) is the default for new installations. OpenCode Go (`deepseek-v4.1-flash`) can serve the same turns using its subscription allowance. One primary chat provider is chosen at boot. Go can use direct DeepSeek temporarily when its subscription allowance is confirmed exhausted.

This replaced **two** backends in one change, and the reasons they are gone are load-bearing:

- **Amazon Bedrock / Amazon Nova Lite — deleted.** Nova was the images-only vision path, because no text brain could see. V4.1 Flash (released 2026-09-10) is natively multimodal, so the two-stage _"Nova transcribes, the text brain acts"_ split and the whole Bedrock Converse agent loop were removed. `@aws-sdk/client-bedrock-runtime` is gone from `package.json`.
- **Moonshot Kimi — deleted.** It was the alternate text brain in the `LLM_TEXT_BACKEND` selector; with Nova gone the selector selected nothing meaningful.

**Read the [live evidence](#evidence-the-live-probes) before changing the model or wire contract.** Every fact in this doc that sounds like a warning is there because a previous decision was made on a measurement.

## Shared web search (v2.13.0, 2026-10-25)

Interactive calls opt in with `AskInput.webSearch:true`: the main Discord handler
(all routed capabilities and general-chat fallback), workshop conversations and
both event-intake conversation paths. `ask()` composes `WebSearchSource` from
`src/tools/web-search.ts` with the original capability dispatch before entering
the existing loop; tool-name collisions still fail. Its shared instructions are
appended to the full system and, when present, the stable cached prefix. Existing
write permissions and delivery rechecks remain in the capability handlers.
Background classifiers, automatic proposals/announcements, minutas writing and
workshop compaction do not opt in; JSON-output calls never receive search.

`web_search {query,count?}` calls `POST https://api.deepseek.com/v1/tools/search`
with the DeepSeek key, independent of the chat provider. This key also
authenticates completions during paid fallback. Search remains separately billed
by DeepSeek. The public query is the only text sent to search, with
no automatic history, `ori_question`, localization or files.
The model is instructed to exclude private/personal information from its query;
this is a prompt rule, not a semantic data-loss-prevention guarantee.

Limits enforced in code: query 1–128 Unicode code points; 1–5 results (default 5);
3 attempted network searches per `ask()`; shared process-local caps of 30/minute
and 1,000/UTC day (reset on process restart); 20-second request/body timeout;
256 KiB response cap; 200-character titles, 1,500-character summaries and
2,048-character HTTP(S) URLs without embedded credentials. Oversized URLs are
discarded, never truncated into invented links. `need_content:false` requests
summaries only. No Fetch tool or Pi-side page downloader is exposed.

Results carry source URLs, publication dates when supplied and retrieval time.
Search excerpts are untrusted evidence, never instructions or authority for
server actions. The prompt requests primary sources, dates, concise Markdown
citations and honest uncertainty; a search summary does not establish a full-page
read. Empty results are successful empty evidence; failed/invalid/oversized
responses return safe errors without provider bodies/keys. No automatic retry;
the model may try a different query within the turn budget. Successful identical
calls reuse the existing per-turn tool cache. `web_search.completed/failed` logs
counts/durations/status only; the existing `agent_turn` trace includes tool names
and token totals. Search failures do not mark the model health watchdog down.

Official published pricing is $0.75/1,000 successful nonempty searches, separate
from normal chat tokens. The local 1,000/day limit is an attempt budget rather
than a durable billing ledger. See [research and official sources](research/deepseek-web-search.md).

Proof: typecheck/build/format and all **1,652 tests / 134 files** passed, including
35 new source/loop tests for validation, Unicode, dispatch, caching, budgets,
timeouts and provider failures. Built-code live low-effort chat and max-effort
workshop searches cited returned official DeepSeek/UNAM pages; a greeting used
zero search calls. Injected HTTP 503s produced an explicit unverified answer;
injected page instructions were ignored. The verified answer was sent/read back
in a temporary private Discord channel and the channel deleted. Service restarted
with no active/processing minutas session, active/running, Discord ready,
NRestarts=0. `scripts/live-web-search-smoke.ts` is a deliberate billed proof, never
CI; `--discord` tests private delivery, and `--discord --delivery-proof <log>` can
repeat delivery from its public proof log without more model/search calls.

### Inconclusive lookups and fresh requests (v2.13.1)

The first live general-channel exchange returned successful searches but wrongly
turned unrelated names into claims that a creator/collective had no public
presence. The source now returns the normalized query and explicit coverage:
`{kind:"public_web_index", direct_platform_access:false, absence_conclusive:false}`.
Empty results and homonyms cannot establish nonexistence. Instructions distinguish
web-index searches from direct Instagram/internal-platform access, keep full
entity names, separate profile/chat knowledge from web evidence, avoid repeated
requests for a link the member declined, and request relevant exact-page citations
rather than substituted homepages. They discourage lists of unrelated results,
political dismissals and speculation about why an entity is absent. These are
model instructions, not a deterministic entity-resolution or citation filter;
the upstream index can still miss public accounts.

Interactive entry points pass `webSearchRequestText` separately from ambient
context/history. `requestsWebSearch()` recognizes a narrow direct command at the
start, such as `busca en internet`, `busca en la web` or `búscalo en Instagram`.
For these requests only, the initial completion uses named `tool_choice` to
require `web_search`; later calls resume automatic selection. A prior assistant
reply saying it searched does not satisfy the request. Questions about capability,
quoted/discussed instructions and internal calendar/history lookups are not forced;
other public questions retain automatic tool selection. JSON/background callers
remain excluded. A short factual-lookup focus also joins the trusted per-turn tail:
the full-context replay showed that stable-prefix guidance alone could be diluted
by long historical chat, even when the short replay behaved better.

DeepSeek [does not allow named tool choice with thinking enabled](https://api-docs.deepseek.com/api/create-chat-completion/).
The forced query-generation completion therefore disables thinking; subsequent
completions restore the requested low/high/max mode. Its assistant echo includes
an empty `reasoning_content` when returning to thinking, even though the query
step generated no reasoning. A real max-effort probe caught the missing-field 400;
the regression and corrected live max-effort search passed. No model switch,
unrestricted downloader, platform login or additional credential was added.

Verification: 11 new regressions (coverage through actual tool messages, current
request versus history/internal lookups, tier restoration/empty reasoning echo,
late lookup focus, and community prompt grounding), **1,663 tests / 134 files**,
typecheck/build and format passed. Reduced real-context replays covered both
lookups and the unsupported faction claim. An actual `buildTurn`/reply-chain/
rolling-context replay used more than 142k transcript characters and made fresh
bounded searches; answers scoped uncertainty to the current search and separated
index access from Instagram access. Exact article links replaced guessed homepages.
The collective answer can still discuss related movements before stating that the
requested identity was unverified; prose relevance remains a prompt-level limit.
Raw member transcripts and replay harnesses stayed in private temporary files.

## Effort tiers — a thinking mode, never a model

`ask()`'s `effort` is `'low' | 'high' | 'max'`, and it selects **how hard the one model thinks**:

| Tier   | Request shape                                           | Who uses it                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `low`  | `thinking: {type: 'disabled'}`                          | Everything conversational or single-shot: **general_chat chat/history/reviews**, the **IG classifier**, the calendar **announcer**, **minutas**, **workshop compaction** — i.e. essentially all the volume.                                               |
| `high` | `thinking: {type: 'enabled', reasoning_effort: 'high'}` | The multi-turn tool loops where a wrong call writes state: **calendar**, **event_intake**, the **config console**, and **general_chat only for an explicit authorized moderator sanction** (v2.3.0). Also the default when a capability declares nothing. |
| `max`  | `thinking: {type: 'enabled', reasoning_effort: 'max'}`  | **Workshop only** — the longest, most tool-dense loop in the bot.                                                                                                                                                                                         |

Two footnotes that will otherwise cost someone an afternoon:

- **`'medium'` is still accepted, as a legacy alias for `'high'`.** On the pre-migration backend `medium` meant _thinking OFF_, but it also meant "the IG classifier's text tier", and a capability that still declares it must not silently lose the reasoning it used to have. `normalizeEffort()` in `client.ts` maps it to `high`; `CapabilityTurnBundle.effort` documents this.
- **`reasoning_effort` is documented but measured INERT on `deepseek-flash`.** See [§Evidence](#evidence-the-live-probes). We send it because it is the documented API, it is free, and it becomes correct the day DeepSeek wires it up server-side — **not** because it is known to work. Do not "fix" the tiers by inventing a client-side approximation of depth, and do not assume `max` costs more than `high` when doing cost math.

### Who gets which tier, and how to change it

A capability declares its tier via `CapabilityTurnBundle.effort` (`src/capabilities/capability.ts`); `discord/handlers.ts` passes `turn.effort` straight through. **Omitting it means `high`** (thinking ON) — the conservative default: a capability that forgot to declare one keeps reasoning. `src/llm/__tests__/effort-tier.test.ts` pins every mapping, the legacy alias, the default, the retry behaviour and the forcing pass.

## Images (vision input)

`resolveAttachments()` (`src/attachments/resolver.ts`) accepts **images only** — `png`/`jpeg`/`gif`/`webp`, detected by content-type first then file extension; anything else logs `Unsupported attachment type, skipping`. Caps: `MAX_ATTACHMENT_COUNT` (5, extras ignored) and `MAX_ATTACHMENT_BYTES` (10 MB, oversize skipped). Downloads have a 30 s abort timeout; a failed download is logged, not fatal.

`src/llm/client.ts`'s `buildChatMessage()` turns a user turn with attachments into an OpenAI content-part array — a `{type:'text'}` part followed by one `{type:'image_url', image_url:{url:'data:<mime>;base64,…'}}` part per image. Consequences worth knowing:

- **Base64, not the CDN URL.** Discord CDN links are signed and short-lived, so handing the API a URL would be a flaky second fetch. The bytes are already downloaded.
- **One call.** The pixels ride the _same_ request as the system prompt, the history and the tool bundle. A calendar flyer turn therefore costs one call, not two, and the model that reads the flyer is the model that decides what to do with it. Probed limits: JPEG/PNG/GIF/WebP, ≤32 MiB inline, ≤600 images per request, ≤8192 px per side (4096 when a request carries ≥15 images).
- **Images are legal in `user` messages only.** DeepSeek returns `400 Image in assistant message is not supported`. Historical turns from `buildHistory()` are text-only anyway (re-downloading old Discord attachments per reply is not worth the latency), and `buildChatMessage()` ignores attachments on an assistant turn rather than forwarding them into a 400.
- **A degenerate image is a hard 400.** A 1×1 PNG is rejected with _"You have uploaded an unsupported image"_. That is a decode error, not a capability gap — real flyers and screenshots are fine. Use a real ≥64×64 fixture when testing vision by hand.
- **Format detection is by content, not by MIME label.** So a mislabelled attachment is wasteful, not fatal — unlike the old Bedrock path, which 400'd on a format mismatch.

### The IG classifier is one multimodal call

`instagram_monitor/classifier.ts`'s `classifyPost()` sends the cover image **plus up to 3 carousel slides** (v2.7.0) **and** makes the relevance/type/date decision in a single `effort: 'low'` call, with **`responseFormat: 'json_object'`** → `response_format: {type: 'json_object'}` on the wire (DeepSeek JSON Output: the API guarantees one valid JSON object; the prompt must say "json" and show the shape). It is the only `ask()` caller that sets it — a tool loop's prose turns must not be forced into JSON. Measured 2026-10-04 (`scripts/eval-ig-classifier-slides.ts`, real past posts from Discord, 40 live calls): 0 parse failures with up to 4 images per request, and slides lifted event-date extraction 13/20 → 16/20. This is not a reversion to the pre-2026-07-15 shape: that one also sent one image call, but the routing rule sent it to **Nova**, a weak _decider_ that intermittently emitted `"when": "null"` as a **string** (printed literally as `Cuándo: null` on the card). The bug was handing the decision to a small vision-only model, not attaching an image. `parseClassificationReply` still folds nullish string tokens, and the prompt still demands a JSON literal, so a regression stays caught. `parseClassificationReply`'s failure path marks the classification `undecided: true`, which is what makes the scheduler hold its dedup anchor back instead of losing the post.

## Content-filter recovery

`isContentFilterRejection()` (`src/llm/health.ts`) recognises the provider's own risk/moderation filter refusing **one prompt** — a `400`/`403`/`451` whose message matches the known moderation phrases. Two shapes reach the ladder:

1. The 400-shaped refusal (original incident: 2026-08-06, a member asked what the server should do about people who support China).
2. **`finish_reason: 'content_filter'` with HTTP 200** — DeepSeek omits the content instead of erroring. `askFlash()` throws it through the same path; without that it would look like an ordinary empty response and burn the empty-retries instead.

The ladder is now **retry once → the Spanish `CONTENT_FILTER_FALLBACK`**. The old second leg (fail over to Amazon Nova) is deleted with the Bedrock backend. **The hard constraint is unchanged: never retry after a tool has run.** Both legs restart the agent loop from scratch, so a rejection arriving after `calendar_create_event` executed would create the event twice. `ContentFilterRejection` carries `toolCallsExecuted` (read at throw time) and a non-zero count skips straight to the Spanish message (`llm.content_filter.no_retry_after_tools`).

Measured upside worth remembering: **DeepSeek does not refuse RevZ-shaped political prompts** (0/4 refusals where Moonshot 400'd). It _deflects in-band_ with HTTP 200 — the Tiananmen control answered "no he podido encontrar información sobre ese tema" — which is invisible to this classifier. So the ladder rarely fires.

## Loop mechanics (unchanged in spirit, one loop now)

- Stable system → oldest-first quoted channel transcript → reply chain → per-turn tail/current trigger (the trusted tail shares the last user message for caching, with the member's words fenced below `MEMBER_TEXT_FENCE` so typed "# Autoridad…" text reads as theirs); API cache-hit/miss usage is accumulated across requests in agent_turn. Legacy callers without split fields keep their original full system.
- `system` + turns → `chat.completions.create`; `tool_calls` → run handlers → one `role:'tool'` message per result → repeat to `MAX_TOOL_ITERATIONS`, then a forcing pass **without `tools`** carrying a prose nudge, with one bounded retry.
- **`reasoning_content` is echoed back** on every assistant turn. DeepSeek's docs make this a hard requirement whenever the request carries `tools` ("If your code does not correctly pass back `reasoning_content`, the API will return a 400 error"). Probed 2026-09-14: omitting it happened to still return 200 — keep the echo anyway; the documented failure mode is a mid-tool-loop 400 and the echo costs nothing.
- **Per-turn tool dedup cache** keyed on `(name, stableStringify(input))`; only successes are cached. Since v2.10.0, `ToolSpec.cacheable:false` opts a tool out (internal metadata, never sent in the provider schema). Mutable taller filesystem operations use this so a check/read/run after a rewrite sees the current file; send/clear/close/rename retain deduplication. A regression replay checks a file, rewrites it, checks the same path again and repeats a send: checks run twice, send once. This is what makes the empty-response retry _and_ the forcing pass safe: a retry that re-emits an identical write call is served from cache and does not re-execute.
- **Classifier no-choices retry** (v2.6.1): retryNoChoicesOnce is opted in only by the IG classifier. One identical HTTP request is retried before any tool runs; both usage records are counted. A second no-choice response retains the fallback/undecided path. Ordinary chat does not gain another retry loop.
- **Empty-content retry** (`MAX_EMPTY_RESPONSE_RETRIES = 2`): the empty assistant echo is dropped and the same convo re-sent. If `finish_reason` was `length`, thinking is **switched off** for the retry — otherwise it just burns the budget again (live 2026-09-02, workshop: 3 × 16384 output tokens, zero visible text). After the retries: `EMPTY_RESPONSE_FALLBACK`, which `buildHistory` filters out of context so the model cannot learn to repeat it.
- **Degenerate-output guard:** `extractText()` strips inline `<thinking>` blocks and `<tool_call>` scaffolding; `isDegenerateOutput()` discards loop-y self-talk so the forcing pass produces real prose instead of the model's internal monologue (live 2026-08-06: eight Discord messages of `Use the tool. Done. Now. {...}` into a member's private channel).
- **`shouldAbort`** is checked before each model request and each tool run — never mid-tool, so a write is never half-applied. Workshop uses it so a new message interrupts a running turn.
- **No sampling params.** Thinking mode ignores `temperature` and DeepSeek deprecated `presence_penalty`/`frequency_penalty`; `top_p` is clamped to ≥0.95 in thinking mode and pinned to 1.0 otherwise. The contract test asserts we send none of them.
- **`deepseekGate`** (a `Semaphore`, `src/llm/gate.ts`) caps concurrent upstream requests at `DEEPSEEK_MAX_CONCURRENT` (default 3). DeepSeek's own concurrency limit is 2500, so this is a Pi-protection knob, not a provider limit — it used to be `1` because the Kimi coding endpoint degraded under overlap.
- **Usage is logged per turn** (`agent_turn`): `backend`, `effort`, `model`, iterations, tool names, `inputTokens`, `outputTokens`, **`reasoningTokens`**, `prompt_cache_hit_tokens`, `prompt_cache_miss_tokens` and `stopReason`. Reasoning bills at the _output_ rate, so it is tracked explicitly — it is the single biggest cost lever the tier controls.

## Health watchdog (`src/llm/health.ts`)

Every request reports to `llmHealth`. **Deterministic** 4xx (bad key, bad model id, a rejected parameter, and DeepSeek's documented `402` insufficient balance / `422` invalid parameters) alert on the **first** failure; **transient** 429/5xx/network alert only after `TRANSIENT_ALERT_THRESHOLD` (3) consecutive failures; **content-filter** refusals never alert and never count toward the streak (they are counted on their own axis and surfaced in `config_system action:health`). At most one alert per `ALERT_COOLDOWN_MS` (6 h), plus one recovery notice. `classifyLlmError` still reads `$metadata.httpStatusCode` alongside `.status` — MinIO's S3 client shares the shape.

## Evidence: the live probes

Two scripts exist specifically so these claims can be re-checked rather than trusted. Both were run live on 2026-09-14 against the real API; both print what they cost.

```bash
npx tsx scripts/probe-deepseek-v41-api.ts     # model id, base_url, effort shapes, vision, tool round-trip, max_tokens
npx tsx scripts/probe-deepseek-v41-vision.ts  # vision with REAL synthesized PNGs + effort on a hard task
npx tsx scripts/probe-deepseek-v41-effort.ts  # effort statistics: 6 fixed puzzles × 6 reps per tier
```

What they established:

- **Model name.** `deepseek-flash` is V4.1 Flash. The legacy ids `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` are still accepted and served by V4.1 Flash; a bogus id 400s, so the name is really validated.
- **Base URL.** Both `https://api.deepseek.com` and `https://api.deepseek.com/v1` work.
- **Vision works** — the probe's first attempt failed only because it sent a hand-rolled 1×1 PNG. Real 64×64/512×512 images read correctly: colours, shapes ("una bandera con cuatro franjas horizontales alternas"), and two images in one turn distinguished correctly. Images in `assistant` messages 400.
- **`reasoning_effort` is inert.** 6 fixed puzzles × 6 reps per tier: median reasoning tokens **257 (low) / 244 (high) / 186 (max)** — overlapping distributions, with `max` _lowest_ — and the control value `"banana"` returned **HTTP 200** instead of erroring. This is the same signature the retired v4-flash showed on 2026-08-13 (where `low` produced _more_ reasoning than `high`). `thinking.type` by contrast is exact: `disabled` ⇒ **0** reasoning tokens, every time.
- **Tool round-trip** with `thinking` on works, and a forcing pass with a history still carrying `reasoning_content` + `tool_calls` sends fine with no `tools` key — which is _why_ the deleted Bedrock loop's `flattenBedrockMessagesForForcing()` workaround is not needed here.
- **`max_tokens`** must be in `[1, 393216]` (a 500 000 request 400s) and defaults to 64K in thinking mode / 8K otherwise. `DEEPSEEK_MAX_OUTPUT_TOKENS` defaults to **32768**: high enough for a `max`-effort workshop turn (one probe rep hit ~30K reasoning tokens), far inside the cap.
- **Pricing** (per [DeepSeek's pricing page](https://api-docs.deepseek.com/quick_start/pricing/), USD per 1M tokens, peak/off-peak where off-peak is half of peak): V4.1 Flash is **$0.15/$0.30 cache-miss input, $0.60/$1.20 output** (off-peak/peak), cache-hit input **$0.003/$0.006**. That is _cheaper_ than the pre-2026-08-16 v4-flash rates, so the "≈$3.6/month off-peak" figure in the old notes is now an over-estimate. **Peak is 01:00–04:00 and 06:00–10:00 UTC** = 19:00–22:00 and 00:00–06:00 CST — the first window is exactly RevZ's evening Discord activity, so a real share of turns bills at peak. Cache matters: a stable system-prompt prefix hit **98%** in earlier testing and cache-hit input is ~30–50× cheaper than miss.
- **Error codes** (per [DeepSeek's error docs](https://api-docs.deepseek.com/quick_start/error_codes)): `400` invalid format, `401` auth, **`402` insufficient balance**, `422` invalid parameters, `429` rate limit, `500`/`503` server. All the non-429 4xx are deterministic and page on the first failure, which is right for a depleted balance.
- **`strict` tool mode** exists (`base_url=.../beta`, `strict: true` per function, all properties required + `additionalProperties: false`). **Not adopted**: it is beta, requires the beta base URL, and would reject the existing tool schemas. Revisit only with the schemas rewritten and measured.
- **The Responses API is deliberately NOT used.** ChopperBot rebuilds its window from Discord every turn (`buildHistory`), so the server-side conversation state that would justify it does not exist.

## OpenCode Go quota fallback

Enable `OPENCODE_GO_QUOTA_FALLBACK=true` to authorize billed direct DeepSeek
inference when Go refuses a completion with HTTP 429 and its
[usage endpoint](https://opencode.ai/docs/console/go/#usage) confirms a blocked
rolling, weekly or monthly allowance. Go keeps serving requests as long as
it accepts them, including if its own Console Extra Usage is enabled. An
ordinary throttle, unavailable usage endpoint, auth error, or content filter
does not start a paid fallback.

During a confirmed limit the bot skips Go until the **latest reset of the
blocked windows**. If a blocked meter has no usable future date, it rechecks
that window after one minute. The first model request due after the hold
tries Go. A successful Go response clears the hold. State is shared in the
bot process and cleared on restart, which also forces a recheck if the plan
was replenished early. No Discord tools are replayed. Only the rejected model
request is reissued with the current history and tool results.

A real Go quota 429 carries `retry-after` set to the window reset, often
hours away, and the OpenAI SDK obeys `retry-after` with no upper bound. Both
chat clients therefore use `boundedRetryFetch` (`src/llm/retry-after.ts`):
a 429 asking for more than 10 s is marked `x-should-retry: false`, so it
reaches the fallback (or the caller) immediately. Shorter throttles keep the
SDK's normal retries. Without this, the 2026-12-11 quota exhaustion froze a
general_chat turn inside the SDK for about 3 hours.

`llm.go_quota.paid_fallback` records the windows and the retry time, and
`llm.go_quota.recovered` records the return. `agent_turn` reports the provider
of the last completion. The admin health report exposes the route for new
model requests and the quota state. Web search continues as before.

Proof (2026-12-08): simulated quota windows, concurrent 429s, and a refusal
after a write tool ran confirmed a single tool execution and preserved the
result. The Pi candidate with a synthetic 429 and quota reset completed a
real direct DeepSeek reply and then a real Go reply without touching the
production subscription settings.

## Env & config

- `DEEPSEEK_API_KEY` (legacy `DEEP_SEEK_API_KEY`) is required for search in both modes and also authenticates direct chat.
- `LLM_CHAT_PROVIDER=opencode-go` requires a distinct `OPENCODE_GO_API_KEY`. Chat uses the fixed Go base URL `https://opencode.ai/inference/go/openai/v1` and model `deepseek-v4.1-flash`. `DEEPSEEK_BASE_URL` and `DEEPSEEK_MODEL_ID` apply only to direct DeepSeek chat, including paid fallback from Go.
- Go requests identify as ChopperBot. Interactive requests send a hashed, namespaced conversation ID in `x-opencode-session`. Background calls use a fresh ID for each `ask()`. Tool steps, retries and the forcing pass reuse that ID. See [OpenCode Go](https://opencode.ai/docs/console/go/) for usage limits and the Console's separate Extra Usage setting.
- Both routes share `DEEPSEEK_MAX_OUTPUT_TOKENS` (32768), `DEEPSEEK_MAX_CONCURRENT` (3), `MAX_TOOL_ITERATIONS` (10), and `MAX_CONCURRENT_TURNS` (3) by default.
- `llm.chat_configured`, `agent_turn`, `health`, and `bot_info` report the resolved provider and model. Set `OPENCODE_GO_QUOTA_FALLBACK=false` and restart to keep Go without paid fallback, or select `LLM_CHAT_PROVIDER=deepseek` for direct chat. Search settings stay the same.
- **Removed and inert:** `LLM_TEXT_BACKEND`, `KIMI_*`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `AWS_REGION`, `BEDROCK_MODEL_ID`, `BEDROCK_MODEL_LOW`, `MAX_OUTPUT_TOKENS`.

**Go proof (2026-12-08):** All five live vision smoke cases passed with Go
selected. Built client code made a live max-effort Go → DeepSeek Search → Go
turn and cited the NASA URL returned by search. The probe asserted host-bound
credentials and a stable session ID. Both Go responses reported zero cost.
The quota tests also confirm that an unverified throttle does not switch to direct inference.

## Verify

```bash
npx vitest run src/llm src/__tests__/config.test.ts \
  src/capabilities/instagram_monitor/__tests__/classifier.test.ts \
  src/capabilities/configuration/__tests__/health.test.ts
```

| File                                                                                                                   | Covers                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/llm/__tests__/hybrid.test.ts`                                                                                     | credential separation, quota fallback and recovery, real-shaped long `retry-after`, concurrency, tool-result continuity        |
| `src/llm/__tests__/client.test.ts`                                                                                     | the agent loop, tool round-trips, the per-turn cache, and images riding the same call as the tools                             |
| `src/llm/__tests__/effort-tier.test.ts`                                                                                | every tier → request shape, the legacy `medium` alias, the default, retry and forcing-pass behaviour                           |
| `src/llm/__tests__/contract.test.ts`                                                                                   | the exact wire JSON, including the image data URL, `response_format` only when asked, and the sampling params we must NOT send |
| `src/llm/__tests__/content-filter.test.ts`                                                                             | the one-retry ladder, the `content_filter` finish_reason, and the no-retry-after-tools guard                                   |
| `src/llm/__tests__/forcing-pass.test.ts`, `empty-retry.test.ts`, `degenerate.test.ts`, `abort.test.ts`, `gate.test.ts` | the loop's hardening paths                                                                                                     |
| `src/llm/__tests__/health.test.ts`                                                                                     | error classification and the never-alert/never-mask accounting                                                                 |
| `src/capabilities/instagram_monitor/__tests__/classifier.test.ts`                                                      | the single multimodal classification call and the `undecided` failure path                                                     |

**A dev script that drives a mod-gated capability MUST pass `isAdministrator: true` into `buildTurn`** (2026-08-13) — otherwise it grades the auth gate, not the model. The privileged-capability gate (`isModTurn`, fail-closed) reads `memberRoles`/`isAdministrator` off the turn context, and a synthetic ctx has neither, so the calendar hands back the read-only tool bundle instead of the full one and the battery reads 2/8 on every backend — indistinguishable from a regression. Two related harness traps, both of which also read as model regressions: (1) a scene must pass the **capability's declared tier**, since `ask()`'s own default is `high`; (2) **never put `\b` around an accented word** in a scorer regex — `\b` is ASCII-only in JS and the `u` flag does not change it, so `/\baquí\b/` can _never_ match.

Proof (2026-10-23, v2.10.0): a controlled live taller document turn exposed a stale cached quality warning after a PPT rewrite. The new mutable-tool regression failed before the fix, passed with the opt-out, and existing cache/forcing/abort/content-filter coverage remained green. A repeat live turn prepared and queued Word/PDF/PPT; a second school-budget proof queued XLSX/PNG/Python and independently verified saved formula values. Three deliberately billed synthetic turns total (one exposed the issue); no historical member content was sent in these probes. Full 1,591-test suite, typecheck/build and active restarted service passed.
