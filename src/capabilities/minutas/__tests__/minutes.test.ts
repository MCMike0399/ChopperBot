import { describe, test, expect } from "vitest";
import {
   BLOCK_MAX_CHARS,
   buildMinutesSystemPrompt,
   buildMinutesUserPrompt,
   buildFinalFromNotesPrompt,
   renderMinutesPost,
   splitTranscriptIntoBlocks,
   stripMinutesChatSection,
   withReadableName,
   type MinutesMeta,
} from "../minutes.js";
import { SPANISH_VOICE_RULES } from "../../../lang/voice.js";

const META: MinutesMeta = {
   title: "Asamblea de prueba",
   channelName: "🔊 Ágora 🔊",
   dateLabel: "16 de agosto de 2026",
   durationLabel: "47 min",
   participants: ["Ana", "Beto"],
};

describe("splitTranscriptIntoBlocks", () => {
   test("keeps short drafts in one block", () => {
      expect(splitTranscriptIntoBlocks("[00:00] Ana: hola")).toEqual([
         "[00:00] Ana: hola",
      ]);
   });

   test("splits on line boundaries, never mid-line", () => {
      const line = `[00:00] Ana: ${"x".repeat(1000)}`;
      const text = Array.from({ length: 100 }, () => line).join("\n");
      const blocks = splitTranscriptIntoBlocks(text, 10_000);
      expect(blocks.length).toBeGreaterThan(1);
      for (const b of blocks) {
         expect(b.length).toBeLessThanOrEqual(10_000 + 1);
         for (const l of b.split("\n"))
            expect(l.startsWith("[00:00] Ana:")).toBe(true);
      }
      expect(blocks.join("\n")).toBe(text);
   });

   test("a single line longer than the cap stays intact (never cut)", () => {
      const huge = `[00:00] Ana: ${"y".repeat(BLOCK_MAX_CHARS * 2)}`;
      const blocks = splitTranscriptIntoBlocks(huge);
      expect(blocks).toEqual([huge]);
   });
});

describe("buildMinutesSystemPrompt", () => {
   test("carries the Spanish voice contract verbatim", () => {
      expect(buildMinutesSystemPrompt()).toContain(SPANISH_VOICE_RULES);
   });

   test("forbids inventing speakers and demands the minutes sections", () => {
      const p = buildMinutesSystemPrompt();
      expect(p).toContain("## Resumen");
      expect(p).toContain("## Acuerdos y decisiones");
      expect(p).toContain("## Compromisos");
      expect(p).toMatch(/Nunca inventes/i);
   });

   test("treats chat as unpublished context and forbids a chat section", () => {
      // 2026-08-18: the acta listed chat jokes («tomamos palacio nacional») as
      // record. Chat stays in the draft as 💬 context; it must not be a section.
      const p = buildMinutesSystemPrompt();
      expect(p).toMatch(/El chat NO se publica/);
      expect(p).toMatch(/Bromas, memes, hipérboles/);
      expect(p).not.toContain("## Comentarios del chat");
   });

   test("user prompt keeps chat in the draft as unpublished context", () => {
      const u = buildMinutesUserPrompt("[00:02] 💬 Carla (chat): jeje", META);
      expect(u).toContain("💬 Carla (chat): jeje");
      expect(u).toMatch(/no las copies al acta/);
   });

   test("agenda remains planned context in both direct and multi-pass writing", () => {
      const meta = {
         ...META,
         agenda: "Brigadas; formación; aprobar un comunicado",
      };
      for (const prompt of [
         buildMinutesUserPrompt("[00:00] Ana: hola", meta),
         buildFinalFromNotesPrompt("Notas de la sesión", meta),
      ]) {
         expect(prompt).toContain(meta.agenda);
         expect(prompt).toContain("no transcripción");
         expect(prompt).toContain(
            "No demuestra que un tema se trató, se aprobó o se pospuso",
         );
         expect(prompt).toContain("no consta en la grabación");
      }
      expect(buildMinutesUserPrompt("Hola", META)).not.toContain(
         "Agenda prevista",
      );
   });
});

describe("stripMinutesChatSection", () => {
   test("drops a trailing Comentarios del chat section", () => {
      const body = [
         "## Resumen",
         "Nos organizamos.",
         "## Acuerdos y decisiones",
         "Seguir la asamblea.",
         "## Comentarios del chat",
         "- El 2do aniversario tomamos palacio nacional.",
      ].join("\n");
      const stripped = stripMinutesChatSection(body);
      expect(stripped).toContain("## Resumen");
      expect(stripped).toContain("## Acuerdos y decisiones");
      expect(stripped).not.toMatch(/Comentarios del chat/i);
      expect(stripped).not.toMatch(/palacio nacional/i);
   });

   test("drops a chat section sitting between other headings", () => {
      const body = [
         "## Resumen",
         "Ok.",
         "## Comentarios del chat",
         "jaja",
         "## Compromisos",
         "Sin compromisos.",
      ].join("\n");
      expect(stripMinutesChatSection(body)).toBe(
         "## Resumen\nOk.\n## Compromisos\nSin compromisos.",
      );
   });
});

describe("renderMinutesPost", () => {
   test("header carries title, channel, date, duration and participants", () => {
      const post = renderMinutesPost("## Resumen\nCuerpo.", META);
      expect(post).toContain("# 📜 Minuta — Asamblea de prueba");
      expect(post).toContain("🔊 Ágora 🔊");
      expect(post).toContain("16 de agosto de 2026");
      expect(post).toContain("47 min");
      expect(post).toContain("Ana, Beto");
      expect(post.trimEnd().endsWith("Cuerpo.")).toBe(true);
   });
});

describe("2026-11-28 review rules", () => {
   test("styled Unicode names get a readable form; plain and emoji-only names do not", () => {
      expect(withReadableName("🌙✨𝖘𝖆𝖓𝖉𝖎𝖆𝖝✨🌙")).toBe(
         "🌙✨𝖘𝖆𝖓𝖉𝖎𝖆𝖝✨🌙 (se lee «sandiax»)",
      );
      expect(withReadableName("Cana  (futuro ssj)")).toBe("Cana  (futuro ssj)");
      expect(withReadableName("Ла калабаза")).toBe("Ла калабаза");
      expect(withReadableName("tlacuache ✩‧₊˚")).toBe("tlacuache ✩‧₊˚");
      expect(withReadableName("ೀ܀⊹˙┆✽ 𝜗𝜚┆˙⊹܀ೀ☆")).toBe("ೀ܀⊹˙┆✽ 𝜗𝜚┆˙⊹܀ೀ☆");
      expect(withReadableName("ЅσуКαяєηѴιятυαℓ")).toBe("ЅσуКαяєηѴιятυαℓ");
      const prompt = buildMinutesUserPrompt("[00:00] Ana: hola", {
         ...META,
         participants: ["Ana", "𝖘𝖆𝖓𝖉𝖎𝖆𝖝"],
      });
      expect(prompt).toContain(
         "Participantes: Ana, 𝖘𝖆𝖓𝖉𝖎𝖆𝖝 (se lee «sandiax»)",
      );
   });

   test("the writer is told about untranscribed audio, one-person tasks and harassment privacy", () => {
      const p = buildMinutesSystemPrompt();
      expect(p).toContain("«[audio sin transcribir, ~N s]»");
      expect(p).toContain("nunca inventes lo que dijo");
      expect(p).toContain("es un compromiso suyo, no un acuerdo del grupo");
      expect(p).toContain(
         "aunque haya ocurrido fuera del servidor, no es asunto de convivencia",
      );
   });

   test("technical steps, unresolved objections and in-call work are not acuerdos or compromisos (2026-12-04)", () => {
      const p = buildMinutesSystemPrompt();
      expect(p).toContain("los pasos técnicos que se van haciendo");
      expect(p).toContain(
         "la objeción no se resuelve ni hay después aprobación",
      );
      expect(p).toContain("también el que se hizo durante la misma llamada");
   });
});
