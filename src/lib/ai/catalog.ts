/** Safe to import from the browser: names and default models only. */
export const PROVIDERS = {
  anthropic: { label: "Anthropic", base: "https://api.anthropic.com/v1", model: "claude-opus-5-6" },
  openai: { label: "OpenAI", base: "https://api.openai.com/v1", model: "gpt-6.2-sol" },
  google: { label: "Google", base: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-3.8-flash" },
  openrouter: { label: "OpenRouter", base: "https://openrouter.ai/api/v1", model: "" },
  compatible: { label: "OpenAI-compatible (Ollama, vLLM, LM Studio)", base: "", model: "" },
} as const;

export type Provider = keyof typeof PROVIDERS;
