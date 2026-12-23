"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { extractText, getDocumentProxy } from "unpdf";
import { db } from "@/lib/db";
import { aiSettings } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { seal, unseal } from "@/lib/secret-box";
import { importPortableQuiz } from "@/lib/quiz-import";
import { generateQuiz, MAX_SOURCE_CHARS } from "@/lib/ai/generate";
import { AiError, allowPrivateAiUrls, PROVIDERS, type Provider } from "@/lib/ai/providers";

const MAX_PDF_BYTES = 6 * 1024 * 1024;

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

async function pdfText(file: File): Promise<string> {
  if (file.size > MAX_PDF_BYTES) throw new AiError("The PDF is larger than 6 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw new AiError("That file is not a PDF.");
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > 80) throw new AiError("The PDF has more than 80 pages. Upload the chapter you want.");
    const { text } = await extractText(pdf, { mergePages: true });
    if (!text.trim()) throw new AiError("No text found. Scanned pages are not supported.");
    return text;
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError("This PDF could not be read.");
  }
}

export async function generateDraft(form: FormData): Promise<{ error: string }> {
  const owner = await userId();
  const limited = await rateLimit(`ai:${owner}`, 10, 10 * 60_000);
  if (!limited.ok) return { error: `Too many requests. Try again in ${limited.retryAfter} seconds.` };

  const parsed = z
    .object({
      topic: z.string().trim().max(200),
      text: z.string().max(MAX_SOURCE_CHARS * 2),
      count: z.coerce.number().int().min(3).max(20),
      difficulty: z.enum(["easy", "medium", "hard"]),
    })
    .safeParse(Object.fromEntries(["topic", "text", "count", "difficulty"].map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return { error: "Check the topic, text and question count." };

  const saved = await db.query.aiSettings.findFirst({ where: eq(aiSettings.ownerId, owner) });
  if (!saved) return { error: "Add your provider first." };
  const apiKey = saved.sealedKey ? unseal(saved.sealedKey, "ai") : "";
  if (apiKey === null) return { error: "The stored key can no longer be read. Paste it again." };

  let quizId: string;
  try {
    const file = form.get("pdf");
    const source = (file instanceof File && file.size ? await pdfText(file) : parsed.data.text).trim();
    if (!source && !parsed.data.topic) return { error: "Give a topic, some text or a PDF." };
    if (source.length > MAX_SOURCE_CHARS)
      return { error: `That is ${source.length} characters. The limit is ${MAX_SOURCE_CHARS}; use a shorter section.` };
    const { quiz } = await generateQuiz(
      { provider: saved.provider as Provider, model: saved.model, baseUrl: saved.baseUrl, apiKey },
      { topic: parsed.data.topic, source, count: parsed.data.count, difficulty: parsed.data.difficulty },
    );
    ({ quizId } = await importPortableQuiz(owner, quiz));
  } catch (error) {
    if (error instanceof AiError) return { error: error.message };
    throw error;
  }
  redirect(`/build/${quizId}`);
}
