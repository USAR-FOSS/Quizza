/**
 * The user's own key, called over plain HTTPS. Five providers share three wire formats
 * (Anthropic Messages, Gemini generateContent, OpenAI chat completions), so no SDKs.
 */
import { safeFetch, UnsafeUrlError } from "@/lib/safe-fetch";

export const PROVIDERS = {
  anthropic: { label: "Anthropic", base: "https://api.anthropic.com/v1", model: "claude-opus-5-6" },
  openai: { label: "OpenAI", base: "https://api.openai.com/v1", model: "gpt-6.2-sol" },
  google: { label: "Google", base: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-3.8-flash" },
  openrouter: { label: "OpenRouter", base: "https://openrouter.ai/api/v1", model: "" },
  compatible: { label: "OpenAI-compatible (Ollama, vLLM, LM Studio)", base: "", model: "" },
} as const;

export type Provider = keyof typeof PROVIDERS;
export type AiConfig = { provider: Provider; model: string; apiKey: string; baseUrl?: string | null };

export class AiError extends Error {}

export const allowPrivateAiUrls = () => process.env.AI_ALLOW_PRIVATE_URLS === "true";

export function buildRequest(config: AiConfig, system: string, prompt: string, schema: object) {
  const { provider, model, apiKey } = config;
  const base = (provider === "compatible" ? (config.baseUrl ?? "") : PROVIDERS[provider].base).replace(/\/+$/, "");
  const json = { "content-type": "application/json" };

  if (provider === "anthropic") {
    // Server-side fallback exists for these model families only; other ids reject the field.
    const fallback = /^claude-(opus|sonnet|fable)-5/.test(model);
    return {
      url: `${base}/messages`,
      headers: {
        ...json,
        "x-api-key": apiKey,
        "anthropic-version": "2026-10-21",
        ...(fallback && { "anthropic-beta": "server-side-fallback-2026-07-01" }),
      },
      body: {
        model,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: prompt }],
        output_config: { format: { type: "json_schema", schema } },
        ...(fallback && { fallbacks: "default" }),
      },
    };
  }
  if (provider === "google") {
    return {
      url: `${base}/models/${encodeURIComponent(model)}:generateContent`,
      headers: { ...json, "x-goog-api-key": apiKey },
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
      },
    };
  }
  return {
    url: `${base}/chat/completions`,
    headers: { ...json, ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
    body: {
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_schema", json_schema: { name: "quiz", strict: true, schema } },
    },
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- provider payloads are untrusted and validated by the caller */
export function readReply(provider: Provider, data: any): string {
  let text: unknown;
  let stop: unknown;
  if (provider === "anthropic") {
    stop = data?.stop_reason;
    text = data?.content?.filter?.((b: any) => b.type === "text").map((b: any) => b.text).join("");
    if (stop === "end_turn") stop = "stop";
  } else if (provider === "google") {
    stop = data?.candidates?.[0]?.finishReason;
    text = data?.candidates?.[0]?.content?.parts?.filter?.((p: any) => !p.thought).map((p: any) => p.text ?? "").join("");
    if (stop === "STOP") stop = "stop";
  } else {
    stop = data?.choices?.[0]?.finish_reason;
    text = data?.choices?.[0]?.message?.content;
  }
  if (stop === "refusal" || stop === "content_filter" || stop === "SAFETY")
    throw new AiError("The model declined this request. Try different source material.");
  if (stop === "max_tokens" || stop === "length" || stop === "MAX_TOKENS")
    throw new AiError("The reply was cut off. Ask for fewer questions.");
  if (stop === "schema_enforcement_failed" || typeof text !== "string" || !text.trim())
    throw new AiError("The model did not return a usable answer. Try again.");
  return text;
}

export async function callModel(config: AiConfig, system: string, prompt: string, schema: object): Promise<string> {
  const request = buildRequest(config, system, prompt, schema);
  let reply: { status: number; text: string };
  try {
    reply = await safeFetch(request.url, {
      method: "POST",
      headers: request.headers as Record<string, string>,
      body: JSON.stringify(request.body),
      timeoutMs: 180_000,
      maxBytes: 4_000_000,
      allowPrivate: config.provider === "compatible" && allowPrivateAiUrls(),
    });
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw new AiError(error.message);
    throw new AiError("Could not reach the model provider. Check the address and try again.");
  }
  let data: any;
  try {
    data = JSON.parse(reply.text);
  } catch {
    throw new AiError(`The provider answered with status ${reply.status} and no readable body.`);
  }
  if (reply.status < 200 || reply.status >= 300) {
    // Some providers echo the key in auth errors.
    const detail = String(data?.error?.message ?? data?.message ?? "").slice(0, 200);
    const safe = config.apiKey ? detail.replaceAll(config.apiKey, "[key]") : detail;
    throw new AiError(`The provider refused the request (${reply.status}). ${safe}`.trim());
  }
  return readReply(config.provider, data);
}
