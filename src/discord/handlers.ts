import { DISCORD_REPLY_FORMAT } from "./format.js";
import {
   Client,
   Events,
   Message,
   PermissionFlagsBits,
   type ClientEvents,
   type CloseEvent,
   type Guild,
} from "discord.js";
import { log } from "../log.js";
import { ask } from "../llm/client.js";
import { reportSpanishStyle } from "../lang/report.js";
import { LOG_CHANNEL_IDS } from "../moderation/store.js";
import { chunkBotReply } from "./chunk.js";
import { buildHistory, normalizeTurns, type Turn } from "./history.js";
import { ReactionTurnPresenter } from "./presenter.js";
import { QueueBusyError, type TurnQueue } from "./turn-queue.js";
import {
   resolveAttachments,
   listImageAttachments,
} from "../attachments/resolver.js";
import type { TurnAuthority } from "./mod-roles.js";
import type { CapabilityRegistry } from "../capabilities/registry.js";
import type { CapabilityRouter } from "../capabilities/routing.js";
import { CALENDAR_CAPABILITY_ID } from "../capabilities/calendar/capability.js";
import { GENERAL_CHAT_CAPABILITY_ID } from "../capabilities/general_chat/constants.js";
import type { UserDirectory } from "../users/store.js";
import { config } from "../config.js";
import {
   composeUserText,
   displayNameOf,
   hasImages,
   parentImagesLabel,
   renderThreadContext,
   repairMemberMentions,
} from "./turn-context.js";
import {
   createDiscordConversationProvider,
   renderConversationContext,
} from "./conversation.js";
import { transcriptCacheFor } from "./transcript-cache.js";
import { allowErrorReply } from "./error-replies.js";

export interface HandlerDeps {
   registry: CapabilityRegistry;
   router: CapabilityRouter;
   userDirectory: UserDirectory;
   /**
    * Orders turns per channel (strict FIFO) and caps how many run at once
    * globally — the "two messages at the same time" fix. Shared with the
    * workshop watcher so private-session turns count against the same cap.
    */
   turnQueue: TurnQueue;
   /**
    * Optional guard for channels "claimed" by a passive capability that runs its
    * own MessageCreate listener (e.g. event_intake owns the ticket categories).
    * When it returns true, the main mention-gated handler stays out so the
    * passive capability owns the channel — preventing a double-reply.
    */
   claimedChannel?: (message: Message) => boolean;
}

/** Reply when a channel's queue is already packed (anti-spam backstop). */
export const QUEUE_BUSY_REPLY =
   "Tengo varias respuestas pendientes en este canal — dame un momento y vuelve a intentarlo.";

/** Last-resort reply when the turn threw. Spanish and user-facing — the reader
 * is a community member, so it says what happened and invites a retry rather
 * than telling them to read the logs. */
export const GENERIC_ERROR_REPLY =
   "Se me atravesó un error al responder eso. Inténtalo de nuevo en un momento.";

const FLYER_EDIT_WINDOW_MS = 10 * 60_000;
const MAX_PENDING_FLYER_EDITS = 200;

export function registerHandlers(client: Client, deps: HandlerDeps): void {
   // Only uploads observed unaddressed on this connection can become edit
   // triggers. An old message reloaded from history might already have run.
   const pendingFlyerEdits = new Set<string>();
   client.once(Events.ClientReady, (c) => {
      log.info(
         {
            tag: c.user.tag,
            authorizedChannels: deps.router.allChannelIds().size,
         },
         "Discord client ready",
      );
   });

   client.on(Events.ShardDisconnect, (event: CloseEvent, id: number) => {
      log.warn(
         { shardId: id, closeCode: event.code, reason: event.reason },
         "Discord shard disconnected",
      );
   });

   client.on(Events.ShardReconnecting, (id: number) => {
      log.info({ shardId: id }, "Discord shard reconnecting");
   });

   client.on(Events.ShardResume, (id: number, replayedEvents: number) => {
      log.info({ shardId: id, replayedEvents }, "Discord shard resumed");
   });

   client.on(Events.ShardError, (err: Error, id: number) => {
      log.error({ shardId: id, err }, "Discord shard error");
   });

   client.on(Events.Error, (err: Error) => {
      log.error({ err }, "Discord client error");
   });

   const handleMessage = async (
      message: ClientEvents[Events.MessageCreate][0],
      trigger: "create" | "flyer_edit",
   ) => {
      try {
         // A passive capability (e.g. event_intake in the ticket categories) owns
         // this channel via its own listener — stay out to avoid a double-reply.
         if (deps.claimedChannel?.(message)) return;
         const isCalendar =
            deps.router.resolve(message.channelId) === CALENDAR_CAPABILITY_ID;
         const isFlyerEdit = trigger === "flyer_edit";
         // An update may replace Discord.js's cached attachments while a turn
         // is queued. Keep the text and files from the same accepted version.
         const ownFiles = { attachments: message.attachments };
         if (
            isFlyerEdit &&
            (!isCalendar || !listImageAttachments(ownFiles).length)
         )
            return;
         if (!shouldRespond(client, message, deps.router.allChannelIds())) {
            if (
               !isFlyerEdit &&
               isCalendar &&
               message.guildId &&
               !message.author.bot &&
               !message.webhookId &&
               listImageAttachments(ownFiles).length
            ) {
               pendingFlyerEdits.add(message.id);
               if (pendingFlyerEdits.size > MAX_PENDING_FLYER_EDITS)
                  pendingFlyerEdits.delete(
                     pendingFlyerEdits.values().next().value!,
                  );
            }
            return;
         }

         // Words (mentions resolved to names) + notes for stickers/files, or a
         // placeholder for an image-only mention — which used to be dropped
         // here, before its image was ever looked at.
         const requestText = stripBotMention(
            client,
            message.content,
            message.guild,
         ).trim();
         const userText = composeUserText(requestText, message);
         if (!userText) return;
         // Claim before any await: a repeated edit must not enqueue another
         // calendar write or announcement, even if the first turn is pending.
         pendingFlyerEdits.delete(message.id);

         // Lazily register the Discord user. Idempotent; refreshes tag +
         // last_seen_at on every interaction so capabilities can attribute and
         // rank by recency.
         deps.userDirectory.upsert(
            message.author.id,
            message.author.tag,
            Date.now(),
         );

         // Public conversation style: status reactions (⏳🤔🛠️/❌) + the native
         // typing indicator, and nothing else — no extra bot messages. Workshop
         // sessions use the richer WorkshopTurnPresenter (live status line).
         const presenter = new ReactionTurnPresenter(message, client.user?.id);

         let reply: string;
         // Which capability actually served the turn (after the general_chat
         // fallback), captured for the style lint on the way out.
         let servedBy = "";
         let turnToolNames: string[] = [];
         let verifyDelivery: (() => Promise<boolean>) | undefined;
         try {
            // Per-channel FIFO + global cap. History is built INSIDE the queued
            // task, so a message queued behind another sees the earlier reply.
            reply = await deps.turnQueue.run(
               message.channelId,
               async () => {
                  await presenter.begin();
                  const capabilityId = deps.router.resolve(message.channelId);
                  let capability = capabilityId
                     ? deps.registry.get(capabilityId)
                     : undefined;
                  if (isFlyerEdit && capability?.id !== CALENDAR_CAPABILITY_ID)
                     return "";
                  if (!capability) {
                     // Fallback: any unbound channel in a guild the bot is in falls
                     // through to general_chat for a conversational intro + redirect.
                     capability = deps.registry.get(GENERAL_CHAT_CAPABILITY_ID);
                  }
                  if (!capability) {
                     log.error(
                        { channelId: message.channelId, capabilityId },
                        "No capability resolvable for channel (general_chat not registered either) — refusing to answer",
                     );
                     return "";
                  }

                  const history = await buildHistory(client, message, {
                     attributeAuthors:
                        capability.id === GENERAL_CHAT_CAPABILITY_ID,
                  });
                  const attachments = await resolveAttachments(ownFiles);
                  const imageRefs = listImageAttachments(ownFiles);
                  const context = await gatherTurnContext(
                     client,
                     message,
                     capability.channelContext === true,
                  );
                  // The replied-to message's images ride this turn: historical
                  // turns are text-only (and DeepSeek 400s on images in assistant
                  // turns), so the live user turn is the one place they can go.
                  const room = config.MAX_ATTACHMENT_COUNT - attachments.length;
                  if (context.parent && room > 0) {
                     const parentImages = (
                        await resolveAttachments(context.parent)
                     ).slice(0, room);
                     if (parentImages.length > 0) {
                        attachments.push(...parentImages);
                        imageRefs.push(...listImageAttachments(context.parent));
                        context.blocks.push(
                           parentImagesLabel(
                              displayNameOf(context.parent),
                              parentImages.length,
                              context.parent.author.id === client.user?.id,
                           ),
                        );
                     }
                  }
                  const turnText = [
                     ...context.blocks.filter((b) => b !== context.transcript),
                     userText,
                  ].join("\n\n");
                  const turns: Turn[] = normalizeTurns([
                     ...history,
                     { role: "user", content: turnText, attachments },
                  ]);

                  servedBy = capability.id;

                  const turn = await capability.buildTurn({
                     channelId: message.channelId,
                     guildId: message.guildId,
                     userId: message.author.id,
                     userTag: message.author.tag,
                     userDisplayName: displayNameOf(message),
                     requestText,
                     messageId: message.id,
                     replyMessageId: message.reference?.messageId,
                     now: new Date(),
                     attachments: imageRefs,
                     ...(await resolveAuthority(message, {
                        fresh: isFlyerEdit,
                     })),
                  });

                  verifyDelivery = turn.verifyDelivery;
                  turnToolNames = turn.tools.tools.map((t) => t.name);

                  log.info(
                     {
                        capability: capability.id,
                        trigger,
                        channelId: message.channelId,
                        messageId: message.id,
                        replyMessageId: message.reference?.messageId ?? null,
                        user: message.author.tag,
                        len: userText.length,
                        historyTurns: history.length,
                        attachments: attachments.length,
                        contextBlocks: context.blocks.length,
                     },
                     "Answering question",
                  );

                  return ask({
                     conversationKey: `discord:${message.channelId}`,
                     webSearch: true,
                     webSearchRequestText: userText,
                     system:
                        turn.system +
                        "\n\n" +
                        DISCORD_REPLY_FORMAT.instructions,
                     stableSystem: turn.stableSystem
                        ? turn.stableSystem +
                          "\n\n" +
                          DISCORD_REPLY_FORMAT.instructions
                        : undefined,
                     systemTail: turn.systemTail,
                     channelTranscript: context.transcript,
                     messages: turns,
                     tools: turn.tools,
                     // Capability-declared tier. `ask()` normalises, so omitting it
                     // means `high` (thinking ON) — the conservative default for a
                     // capability that forgot to declare one. The conversational
                     // capabilities declare `low` explicitly (see capability.ts).
                     effort: turn.effort,
                     onPhase: (phase, detail) =>
                        presenter.onPhase(phase, detail),
                  });
               },
               { onQueued: () => presenter.onQueued() },
            );
         } catch (err) {
            if (err instanceof QueueBusyError) {
               await presenter.fail(QUEUE_BUSY_REPLY);
               return;
            }
            log.error({ err }, "Failed to handle message");
            // Spanish, and free of operator instructions: this lands in a community
            // channel, not in the config channel. (2026-08-06: a member asked a
            // political question, the provider's risk filter refused the prompt, and
            // the channel got the English "check the logs" — which read as the bot
            // brushing the question off. The filter case now recovers inside ask();
            // this is the generic last resort.)
            // A suppressed repeat still shows ❌ so the member isn't ignored.
            await presenter.fail(
               allowErrorReply(message.channelId, GENERIC_ERROR_REPLY)
                  ? GENERIC_ERROR_REPLY
                  : "",
            );
            return;
         }

         if (!reply) {
            await presenter.discard();
            return;
         }
         if (verifyDelivery && !(await verifyDelivery())) {
            log.warn(
               { channelId: message.channelId },
               "moderation.delivery_access_revoked",
            );
            await presenter.deliver([
               "Los permisos cambiaron mientras revisaba la evidencia. No puedo compartir esa revisión aquí.",
            ]);
            return;
         }
         if (message.guildId && /<@!?[^!&\d]/.test(reply)) {
            try {
               const provider = createDiscordConversationProvider(
                  () => client,
                  message.guildId,
                  message.author.id,
                  message.channelId,
                  client.user?.id ?? null,
               );
               reply = repairMemberMentions(
                  reply,
                  await transcriptCacheFor(client).identities(
                     provider,
                     message.channelId,
                  ),
               );
            } catch {
               reply = repairMemberMentions(reply, []);
            }
         }
         reportSpanishStyle(reply, {
            capability: servedBy,
            channelId: message.channelId,
            toolNames: turnToolNames,
         });
         await presenter.deliver(chunkBotReply(reply));
      } catch (err) {
         log.error({ err }, "Failed to handle message");
         if (allowErrorReply(message.channelId, GENERIC_ERROR_REPLY))
            await message.reply(GENERIC_ERROR_REPLY).catch(() => {});
      }
   };

   client.on(Events.MessageCreate, (message) =>
      handleMessage(message, "create"),
   );
   client.on(Events.MessageUpdate, (before, message) => {
      if (!pendingFlyerEdits.has(message.id)) return;
      if (Date.now() - message.createdTimestamp > FLYER_EDIT_WINDOW_MS) {
         pendingFlyerEdits.delete(message.id);
         return;
      }
      if (message.partial || before.content === message.content) return;
      return handleMessage(message, "flyer_edit");
   });
   client.on(Events.ShardReady, () => pendingFlyerEdits.clear());
}

/**
 * Context beyond the message's own words: the replied-to message (whose images
 * the caller attaches), and — only for capabilities that opt in via
 * `channelContext` — the thread title/opening post and the bounded rolling transcript of
 * the channel, including replies.
 *
 * Opt-in because ambient text is OTHER members' words: fine as context for
 * general_chat and calendar. Writes have independent current-request gates;
 * configuration does not opt in. Every lookup is
 * best-effort — a failed fetch costs the context, never the turn.
 */
export async function gatherTurnContext(
   client: Client,
   message: Message,
   withChannelContext: boolean,
): Promise<{ parent: Message | null; blocks: string[]; transcript?: string }> {
   const blocks: string[] = [];
   let transcript: string | undefined;
   const refId = message.reference?.messageId;
   let parent: Message | null = null;
   if (refId) {
      // Usually a cache hit: buildHistory fetched the same parent just before.
      const fetched = await (async () => {
         if (message.guildId) {
            await createDiscordConversationProvider(
               () => client,
               message.guildId,
               message.author.id,
               message.channelId,
               client.user?.id ?? null,
            ).checkAccess!(message.channelId);
         }
         return message.channel.messages.fetch(refId);
      })().catch(() => null);
      // Only a member's or our own message — another bot's is not context.
      if (
         fetched &&
         hasImages(fetched) &&
         (!fetched.author.bot || fetched.author.id === client.user?.id)
      ) {
         parent = fetched;
      }
   }
   if (!withChannelContext) return { parent, blocks };

   try {
      if (message.channel.isThread()) {
         const starter = await message.channel
            .fetchStarterMessage()
            .catch(() => null);
         blocks.push(
            renderThreadContext(
               message.channel.name,
               starter && starter.id !== message.id ? starter.content : null,
            ),
         );
      }
      if (message.guildId) {
         const cache = transcriptCacheFor(client);
         const tokenBudget = cache.busy(
            message.channelId,
            message.createdTimestamp,
         )
            ? config.CONTEXT_AMBIENT_TOKENS
            : config.CONTEXT_QUIET_TOKENS;
         const recent = await cache.read(
            createDiscordConversationProvider(
               () => client,
               message.guildId,
               message.author.id,
               message.channelId,
               client.user?.id ?? null,
            ),
            message.channelId,
            {
               now: message.createdTimestamp,
               before: message.id,
               pages: config.CONTEXT_BACKFILL_PAGES,
               maxChars:
                  Math.min(config.CONTEXT_AMBIENT_CHARS, tokenBudget * 3) - 600,
               botId: client.user?.id ?? null,
            },
         );
         const block = renderConversationContext(recent);
         if (block) {
            blocks.push(block);
            transcript = block;
         }
         log.info(
            {
               channelId: message.channelId,
               messageId: message.id,
               messages: recent.messages.length,
               chars: block?.length ?? 0,
               complete: recent.complete,
               truncated: recent.truncated,
               oldestMessageId: recent.messages[0]?.id ?? null,
               newestMessageId: recent.messages.at(-1)?.id ?? null,
               estimatedTokens: Math.ceil((block?.length ?? 0) / 3),
               tokenBudget,
            },
            "conversation.recent_context",
         );
      }
   } catch (err) {
      log.debug(
         { err, channelId: message.channelId },
         "turn_context.fetch_failed",
      );
   }
   return { parent, blocks, transcript };
}

/**
 * The caller's Discord standing for this turn: their guild roles and whether
 * they hold Administrator. Capabilities that gate privileged tools read this
 * (via `isModTurn`) instead of trusting "you can post in this channel".
 *
 * Roles come from the MESSAGE_CREATE payload's partial member — no privileged
 * GuildMembers intent needed, since the ids resolve against the guild role
 * cache the Guilds intent already fills. A member we cannot resolve leaves
 * `memberRoles` undefined, which every gate reads as "not a mod" (fail closed).
 */
async function resolveAuthority(
   message: Message,
   { fresh }: { fresh: boolean },
): Promise<TurnAuthority> {
   if (!message.inGuild()) return {};
   let member = fresh ? null : message.member;
   if (!member) {
      member = await message.guild.members
         .fetch({ user: message.author.id, force: fresh })
         .catch((err) => {
            log.warn(
               { err, user: message.author.id },
               "authority.member_fetch_failed",
            );
            return null;
         });
   }
   if (!member) return {};
   return {
      isBot: message.author.bot,
      memberRoles: member.roles.cache.map((r) => ({ id: r.id, name: r.name })),
      isAdministrator: member.permissions.has(
         PermissionFlagsBits.Administrator,
      ),
   };
}

export function shouldRespond(
   client: Client,
   message: Message,
   authorizedChannels: Set<string>,
): boolean {
   if (message.webhookId || LOG_CHANNEL_IDS.has(message.channelId))
      return false;
   if (message.author.bot) {
      log.debug(
         { user: message.author.tag, reason: "author_is_bot" },
         "Ignoring message",
      );
      return false;
   }
   // Specialized bindings always win. Otherwise, any channel inside a guild the
   // bot is in is allowed (general_chat will pick it up as the fallback in the
   // handler). DMs (message.guild == null) still require explicit authorization.
   const inAuthorizedSet = authorizedChannels.has(message.channelId);
   const inGuild = message.guild != null;
   if (!inAuthorizedSet && !inGuild) {
      log.debug(
         { channelId: message.channelId, reason: "dm_not_authorized" },
         "Ignoring message",
      );
      return false;
   }
   if (!client.user) {
      log.debug(
         { user: message.author.tag, reason: "client_not_ready" },
         "Ignoring message",
      );
      return false;
   }

   const mentioned = message.mentions.users.has(client.user.id);
   const isReplyToBot =
      message.reference?.messageId !== undefined &&
      message.mentions.repliedUser?.id === client.user.id;
   // A copy-pasted mention arrives as the literal text "@ChopperBot" with no
   // mention entity, so message.mentions is empty — accept it too. The leading
   // "@" is required: a bare "chopperbot" is someone talking ABOUT the bot.
   const plainTextMention =
      plainTextMentionPattern(client, message.guild)?.test(
         message.content ?? "",
      ) ?? false;

   if (!mentioned && !isReplyToBot && !plainTextMention) {
      log.debug(
         {
            user: message.author.tag,
            reason: "no_mention_or_reply",
            hasMentions: message.mentions.users.size > 0,
         },
         "Ignoring message",
      );
      return false;
   }

   return true;
}

function escapeRegExp(s: string): string {
   return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Matches "@<bot username or guild nickname>" typed as plain text. */
function plainTextMentionPattern(
   client: Client,
   guild: Guild | null,
): RegExp | null {
   if (!client.user) return null;
   const names = new Set<string>([client.user.username]);
   const nickname = guild?.members?.me?.displayName;
   if (nickname) names.add(nickname);
   const alternatives = [...names].filter(Boolean).map(escapeRegExp).join("|");
   if (!alternatives) return null;
   return new RegExp(`@(?:${alternatives})(?!\\w)`, "gi");
}

export function stripBotMention(
   client: Client,
   content: string,
   guild: Guild | null = null,
): string {
   if (!client.user) return content;
   const patterns = [new RegExp(`<@!?${client.user.id}>`, "g")];
   const plainText = plainTextMentionPattern(client, guild);
   if (plainText) patterns.push(plainText);
   let out = content;
   for (const p of patterns) out = out.replace(p, "");
   return out;
}
