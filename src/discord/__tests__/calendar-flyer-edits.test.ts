import { EventEmitter } from "node:events";
import { Collection, Events, type Client } from "discord.js";
import { afterEach, describe, expect, test, vi } from "vitest";
import { CapabilityRegistry } from "../../capabilities/registry.js";
import { buildRouter } from "../../capabilities/routing.js";
import { ask } from "../../llm/client.js";
import type { UserDirectory } from "../../users/store.js";
import { registerHandlers } from "../handlers.js";
import { TurnQueue } from "../turn-queue.js";

vi.mock("../../llm/client.js", () => ({ ask: vi.fn() }));

const BOT = "100000000000000001";
const STAFF = "100000000000000002";
const ROLE = { id: "100000000000000003", name: "Gestión" };
const CHANNEL = "100000000000000004";
const IMAGE = "https://cdn.discordapp.com/attachments/1/2/flyer.png";
const REQUEST = "crea el evento de este flyer";
const ANSWER = "Leí el flyer.";

function setup() {
   const emitter = new EventEmitter();
   const client = Object.assign(emitter, {
      user: { id: BOT, username: "ChopperBot" },
   }) as unknown as Client;
   const buildTurn = vi.fn(async () => ({
      system: "Calendario",
      tools: { tools: [] },
   }));
   const registry = new CapabilityRegistry();
   registry.register({
      id: "calendar",
      description: "Calendario",
      init: async () => {},
      buildTurn,
   });
   const router = buildRouter(new Map([[CHANNEL, "calendar"]]));
   registerHandlers(client, {
      registry,
      router,
      turnQueue: new TurnQueue({ maxConcurrent: 1 }),
      userDirectory: { upsert: vi.fn() } as unknown as UserDirectory,
   });
   const dispatch = (event: string, ...args: unknown[]) =>
      Promise.all(emitter.listeners(event).map((fn) => fn(...args)));
   vi.mocked(ask).mockResolvedValue(ANSWER);
   const download = vi.fn(
      async () => new Response(Uint8Array.of(137, 80, 78, 71)),
   );
   vi.stubGlobal("fetch", download);
   return { dispatch, buildTurn, router, download };
}

function flyer(channelId = CHANNEL) {
   const member = {
      displayName: "Staff",
      roles: { cache: new Collection([[ROLE.id, ROLE]]) },
      permissions: { has: () => false },
   };
   const fetchMember = vi.fn(async () => member);
   const msg = {
      id: "100000000000000006",
      content: REQUEST,
      partial: false,
      createdTimestamp: Date.now(),
      guildId: "100000000000000007",
      channelId,
      guild: { members: { me: null, fetch: fetchMember } },
      inGuild: () => true,
      member,
      author: { id: STAFF, tag: "staff", username: "staff", bot: false },
      attachments: new Collection([
         [
            "2",
            {
               url: IMAGE,
               name: "flyer.png",
               contentType: "image/png",
               size: 4,
            },
         ],
      ]),
      mentions: { users: new Collection(), roles: new Collection() },
      channel: { sendTyping: vi.fn(async () => {}) },
      react: vi.fn(async () => null),
      reply: vi.fn(async () => ({})),
   };
   return { msg, fetchMember };
}

function address(msg: ReturnType<typeof flyer>["msg"]) {
   return {
      ...msg,
      content: `<@${BOT}> ${REQUEST}`,
      mentions: {
         ...msg.mentions,
         users: new Collection([[BOT, { id: BOT }]]),
      },
   };
}

afterEach(() => {
   vi.clearAllMocks();
   vi.unstubAllGlobals();
   vi.restoreAllMocks();
});

describe("editing a calendar flyer to address ChopperBot", () => {
   test("answers the original upload with its image after a direct mention is added", async () => {
      const { dispatch, buildTurn, download } = setup();
      const { msg } = flyer();
      await dispatch(Events.MessageCreate, msg);
      await dispatch(Events.MessageUpdate, msg, {
         ...msg,
         content: `<@&${ROLE.id}> ${REQUEST}`,
      });
      expect(msg.reply).not.toHaveBeenCalled();
      expect(download).not.toHaveBeenCalled();

      await dispatch(Events.MessageUpdate, msg, address(msg));

      expect(msg.reply).toHaveBeenCalledExactlyOnceWith(
         expect.objectContaining({ content: ANSWER }),
      );
      expect(buildTurn).toHaveBeenCalledWith(
         expect.objectContaining({
            userId: STAFF,
            messageId: msg.id,
            requestText: REQUEST,
            memberRoles: [ROLE],
            attachments: [expect.objectContaining({ url: IMAGE })],
         }),
      );
      expect(
         vi.mocked(ask).mock.calls[0]?.[0].messages.at(-1)?.attachments,
      ).toEqual([
         expect.objectContaining({ bytes: Uint8Array.of(137, 80, 78, 71) }),
      ]);
   });

   test("starts only one turn even when the same edit is delivered twice before the reply", async () => {
      const { dispatch } = setup();
      const { msg } = flyer();
      await dispatch(Events.MessageCreate, msg);
      await Promise.all([
         dispatch(Events.MessageUpdate, msg, address(msg)),
         dispatch(Events.MessageUpdate, msg, address(msg)),
      ]);
      await dispatch(Events.MessageUpdate, address(msg), msg);
      await dispatch(Events.MessageUpdate, msg, address(msg));
      expect(msg.reply).toHaveBeenCalledTimes(1);
   });

   test("does not re-run a flyer that already addressed the bot on upload", async () => {
      const { dispatch } = setup();
      const { msg } = flyer();
      const addressed = address(msg);
      await dispatch(Events.MessageCreate, addressed);
      await dispatch(Events.MessageUpdate, addressed, msg);
      await dispatch(Events.MessageUpdate, msg, addressed);
      expect(msg.reply).toHaveBeenCalledTimes(1);
   });

   test("does not start a turn outside the calendar binding or from unknown historical edits", async () => {
      const { dispatch, router } = setup();
      const { msg } = flyer();
      await dispatch(Events.MessageUpdate, msg, address(msg));
      await dispatch(Events.MessageCreate, msg);
      router.removeBinding(CHANNEL);
      await dispatch(Events.MessageUpdate, msg, address(msg));
      expect(msg.reply).not.toHaveBeenCalled();
   });

   test("does not act on stale uploads or edits that removed the image", async () => {
      const { dispatch, download } = setup();
      const { msg } = flyer();
      await dispatch(Events.MessageCreate, msg);
      await dispatch(Events.MessageUpdate, msg, {
         ...address(msg),
         attachments: new Collection(),
      });
      expect(msg.reply).not.toHaveBeenCalled();
      expect(download).not.toHaveBeenCalled();

      vi.spyOn(Date, "now").mockReturnValue(msg.createdTimestamp + 11 * 60_000);
      await dispatch(Events.MessageUpdate, msg, address(msg));
      expect(msg.reply).not.toHaveBeenCalled();
      expect(download).not.toHaveBeenCalled();
   });

   test("uses refreshed roles for a delayed edit rather than the upload's cached roles", async () => {
      const { dispatch, buildTurn } = setup();
      const { msg, fetchMember } = flyer();
      fetchMember.mockResolvedValue({
         ...msg.member,
         roles: { cache: new Collection() },
      });
      await dispatch(Events.MessageCreate, msg);
      await dispatch(Events.MessageUpdate, msg, address(msg));
      expect(msg.reply).toHaveBeenCalledTimes(1);
      expect(buildTurn).toHaveBeenCalledWith(
         expect.objectContaining({
            memberRoles: [],
            isAdministrator: false,
         }),
      );
   });
});
