"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { aiSettings } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { seal, unseal } from "@/lib/secret-box";
import { importPortableQuiz } from "@/lib/quiz-import";
import { generateQuiz, MAX_SOURCE_CHARS } from "@/lib/ai/generate";
import { MAX_LINKS, MAX_PDF_BYTES, pdfText, readLink, readReferences } from "@/lib/ai/sources";
import { AiError, allowPrivateAiUrls, PROVIDERS, type Provider } from "@/lib/ai/providers";

async function userId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in first.");
  return user.id;
}

const Settings = z.object({
  provider: z.enum(Object.keys(PROVIDERS) as [Provider, ...Provider[]]),
  model: z.string().trim().min(1).max(120),
  baseUrl: z.string().trim().max(300).optional(),
  apiKey: z.string().trim().max(500).optional(),
});

/** An empty key keeps the stored one, so a model can be changed without pasting it again. */
export async function saveAiSettings(input: unknown): Promise<{ error?: string }> {
  const owner = await userId();
  const parsed = Settings.safeParse(input);
  if (!parsed.success) return { error: "Choose a provider and name a model." };
  const { provider, model, apiKey } = parsed.data;
  const baseUrl = provider === "compatible" ? parsed.data.baseUrl || null : null;
  if (provider === "compatible") {
    if (!baseUrl) return { error: "Enter the server address, ending in /v1." };
    if (!allowPrivateAiUrls() && !baseUrl.startsWith("https://")) return { error: "Use a public https address." };
  }
  const current = await db.query.aiSettings.findFirst({ where: eq(aiSettings.ownerId, owner) });
  // A stored key is only ever sent to the endpoint it was saved for.
  const sameTarget = current?.provider === provider && current.baseUrl === baseUrl;
  const sealedKey = apiKey ? seal(apiKey, "ai") : sameTarget ? current.sealedKey : null;
  if (!sealedKey && provider !== "compatible") return { error: "Paste your API key." };
  const row = {
    provider,
    model,
    baseUrl,
    sealedKey,
    keyHint: apiKey ? apiKey.slice(-4) : sealedKey ? (current?.keyHint ?? null) : null,
    updatedAt: new Date(),
  };
  await db.insert(aiSettings).values({ ownerId: owner, ...row }).onConflictDoUpdate({ target: aiSettings.ownerId, set: row });
  revalidatePath("/create/generate");
  return {};
}

export async function deleteAiSettings(): Promise<void> {
  const owner = await userId();
  await db.delete(aiSettings).where(eq(aiSettings.ownerId, owner));
  revalidatePath("/create/generate");
}

export async function generateDraft(form: FormData): Promise<{ error: string }> {
  const owner = await userId();
  const limited = await rateLimit(`ai:${owner}`, 10, 10 * 60_000);
  if (!limited.ok) return { error: `Too many requests. Try again in ${limited.retryAfter} seconds.` };

  const parsed = z
    .object({
      topic: z.string().trim().max(200),
      description: z.string().trim().max(2_000),
      references: z.string().max(4_000),
      text: z.string().max(MAX_SOURCE_CHARS * 2),
      count: z.coerce.number().int().min(3).max(20),
      difficulty: z.enum(["easy", "medium", "hard"]),
    })
    .safeParse(Object.fromEntries(["topic", "description", "references", "text", "count", "difficulty"].map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return { error: "Check the lengths and the question count (3 to 20)." };

  const saved = await db.query.aiSettings.findFirst({ where: eq(aiSettings.ownerId, owner) });
  if (!saved) return { error: "Add your provider first." };
  const apiKey = saved.sealedKey ? unseal(saved.sealedKey, "ai") : "";
  if (apiKey === null) return { error: "The stored key can no longer be read. Paste it again." };

  let quizId: string;
  try {
    const { topic, description, count, difficulty } = parsed.data;
    const { links, named } = readReferences(parsed.data.references);
    if (links.length > MAX_LINKS) return { error: `Use up to ${MAX_LINKS} links.` };
    const file = form.get("pdf");
    const sources: { name: string; text: string }[] = [];
    if (parsed.data.text.trim()) sources.push({ name: "the notes", text: parsed.data.text.trim() });
    if (file instanceof File && file.size) {
      if (file.size > MAX_PDF_BYTES) return { error: "The PDF is larger than 6 MB." };
      sources.push({ name: file.name.slice(0, 100), text: await pdfText(new Uint8Array(await file.arrayBuffer())) });
    }
    const own = sources.reduce((n, s) => n + s.text.length, 0);
    if (own > MAX_SOURCE_CHARS)
      return { error: `Your notes and PDF come to ${own} characters. The limit is ${MAX_SOURCE_CHARS}; use a shorter section.` };
    if (links.length) {
      // Pages share what the host's own text leaves, each read from the top.
      const room = Math.floor((MAX_SOURCE_CHARS - own) / links.length);
      if (room < 1_000) return { error: "Your notes and PDF leave no room for the links. Use a shorter section." };
      const pages = await Promise.all(links.map((link) => readLink(link)));
      sources.push(...pages.map((p) => ({ name: p.name, text: p.text.slice(0, room) })));
    }
    if (!sources.length && !topic && !description && !named.length)
      return { error: "Give a topic, a description, some notes, a PDF or a reference." };
    const { quiz } = await generateQuiz(
      { provider: saved.provider as Provider, model: saved.model, baseUrl: saved.baseUrl, apiKey },
      { topic, description, sources, references: named, count, difficulty },
    );
    ({ quizId } = await importPortableQuiz(owner, quiz));
  } catch (error) {
    if (error instanceof AiError) return { error: error.message };
    throw error;
  }
  redirect(`/build/${quizId}`);
}
