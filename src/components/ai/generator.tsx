"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteAiSettings, generateDraft, saveAiSettings } from "@/lib/actions/ai";
import { PROVIDERS, type Provider } from "@/lib/ai/providers";

const field = "w-full rounded-xl border-2 border-ink bg-paper px-4 py-2.5 font-semibold text-ink";
const label = "block text-sm font-bold";

export type SavedProvider = { provider: Provider; model: string; baseUrl: string | null; keyHint: string | null };

function ProviderForm({ saved, onDone }: { saved: SavedProvider | null; onDone: () => void }) {
  const [provider, setProvider] = useState<Provider>(saved?.provider ?? "anthropic");
  const [model, setModel] = useState<string>(saved?.model ?? PROVIDERS.anthropic.model);
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await saveAiSettings({ provider, model, baseUrl, apiKey });
          setError(result.error ?? "");
          if (!result.error) onDone();
        });
      }}
    >
      <label className={label}>
        Provider
        <select
          className={field}
          value={provider}
          onChange={(e) => {
            const next = e.target.value as Provider;
            setProvider(next);
            setModel(PROVIDERS[next].model);
          }}
        >
          {Object.entries(PROVIDERS).map(([id, p]) => (
            <option key={id} value={id}>{p.label}</option>
          ))}
        </select>
      </label>
      <label className={label}>
        Model
        <input className={field} value={model} onChange={(e) => setModel(e.target.value)} required />
      </label>
      {provider === "compatible" && (
        <label className={label}>
          Server address
          <input className={field} type="url" placeholder="https://example.com/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
        </label>
      )}
      <label className={label}>
        API key
        <input
          className={field}
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={saved?.keyHint && saved.provider === provider ? `Saved, ends in ${saved.keyHint}` : ""}
        />
      </label>
      <p className="text-sm text-ink-soft">The key is encrypted on this server and used only for your requests. Your provider bills you.</p>
      <p role="alert" className="font-semibold">{error}</p>
      <Button type="submit" disabled={pending}>{pending ? "Saving" : "Save provider"}</Button>
    </form>
  );
}

export function Generator({ saved }: { saved: SavedProvider | null }) {
  const [editing, setEditing] = useState(!saved);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  if (editing || !saved)
    return (
      <>
        <ProviderForm saved={saved} onDone={() => setEditing(false)} />
        {saved && (
          <div className="mt-3 flex gap-4 text-sm font-bold">
            <button type="button" className="underline" onClick={() => setEditing(false)}>Cancel</button>
            <button type="button" className="underline" onClick={() => start(() => deleteAiSettings())}>Delete saved key</button>
          </div>
        )}
      </>
    );

  return (
    <form
      className="space-y-4"
      action={(form) =>
        start(async () => {
          setError("");
          const result = await generateDraft(form);
          if (result) setError(result.error);
        })
      }
    >
      <p className="font-semibold">
        {PROVIDERS[saved.provider].label}, {saved.model}{" "}
        <button type="button" className="underline" onClick={() => setEditing(true)}>Change</button>
      </p>
      <label className={label}>
        Topic
        <input className={field} name="topic" maxLength={200} placeholder="The water cycle" />
      </label>
      <label className={label}>
        Or paste your notes
        <textarea className={field} name="text" rows={8} />
      </label>
      <label className={label}>
        Or upload a PDF (up to 6 MB, text pages)
        <input className={field} type="file" name="pdf" accept="application/pdf" />
      </label>
      <div className="flex gap-3">
        <label className={`${label} flex-1`}>
          Questions
          <input className={field} type="number" name="count" min={3} max={20} defaultValue={8} required />
        </label>
        <label className={`${label} flex-1`}>
          Difficulty
          <select className={field} name="difficulty" defaultValue="medium">
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
      </div>
      <p role="alert" className="font-semibold">{error}</p>
      <Button type="submit" disabled={pending}>{pending ? "Writing questions" : "Make a draft"}</Button>
      <p className="text-sm text-ink-soft">The result is a private draft. Check every answer before you present it.</p>
    </form>
  );
}
