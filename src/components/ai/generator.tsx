"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteAiSettings, generateDraft, saveAiSettings } from "@/lib/actions/ai";
import { PROVIDERS, type Provider } from "@/lib/ai/catalog";
import { useTypedForm } from "@/lib/use-typed-form";

const label = "block text-sm font-bold";
const legend = "mb-3 font-display text-xl font-extrabold";

export type SavedProvider = { provider: Provider; model: string; baseUrl: string | null; keyHint: string | null };

function ProviderForm({ saved, onDone }: { saved: SavedProvider | null; onDone: () => void }) {
  const { ref, ready } = useTypedForm();
  const [provider, setProvider] = useState<Provider>(saved?.provider ?? "anthropic");
  const [model, setModel] = useState<string>(saved?.model ?? PROVIDERS.anthropic.model);
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      ref={ref}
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
          className="field"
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
        <input className="field" value={model} onChange={(e) => setModel(e.target.value)} required />
      </label>
      {provider === "compatible" && (
        <label className={label}>
          Server address
          <input className="field" type="url" placeholder="https://example.com/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
        </label>
      )}
      <label className={label}>
        API key
        <input
          className="field"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder={saved?.keyHint && saved.provider === provider ? `Saved, ends in ${saved.keyHint}` : ""}
        />
      </label>
      <p className="text-sm text-ink-soft">The key is encrypted on this server and used only for your requests. Your provider bills you.</p>
      {error && <p role="alert" className="rounded-xl border-2 border-coral bg-paper p-3 font-semibold">{error}</p>}
      <Button type="submit" disabled={!ready || pending}>{pending ? "Saving" : "Save provider"}</Button>
    </form>
  );
}

export function Generator({ saved }: { saved: SavedProvider | null }) {
  const { ref, ready } = useTypedForm();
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
      ref={ref}
      className="space-y-6"
      // Not a form action: React clears those afterwards, and an error must not cost anyone their notes.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          setError("");
          const result = await generateDraft(form);
          if (result) setError(result.error);
        });
      }}
    >
      <p className="font-semibold">
        {PROVIDERS[saved.provider].label}, {saved.model}{" "}
        <button type="button" className="underline" onClick={() => setEditing(true)}>Change</button>
      </p>
      <fieldset className="space-y-4">
        <legend className={legend}>What it is about</legend>
        <label className={label}>
          Topic
          <input className="field" name="topic" maxLength={200} placeholder="The water cycle" />
        </label>
        <label className={label}>
          Description
          <textarea className="field" name="description" rows={3} maxLength={2000} placeholder="Class 7, second lesson. Cover evaporation and rain, skip the chemistry. Two trick questions at the end." />
        </label>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className={legend}>What to draw from <span className="font-semibold text-ink-soft">(optional)</span></legend>
        <label className={label}>
          Notes
          <textarea className="field" name="text" rows={6} placeholder="Paste a lesson, a transcript, meeting notes" />
        </label>
        <label className={label}>
          References, one per line
          <textarea className="field" name="references" rows={3} maxLength={4000} aria-describedby="references-help" placeholder={"https://en.wikipedia.org/wiki/Water_cycle\nNCERT Science class 7, chapter 16"} />
        </label>
        <p id="references-help" className="-mt-2 text-sm text-ink-soft">
          Up to 5 links to public pages or PDFs are opened and read from the top. A book or chapter is passed on by name, so check those questions yourself.
        </p>
        <label className={label}>
          PDF, up to 6 MB
          <input className="field" type="file" name="pdf" accept="application/pdf" />
        </label>
      </fieldset>
      <div className="flex gap-3">
        <label className={`${label} flex-1`}>
          Questions
          <input className="field" type="number" name="count" min={3} max={20} defaultValue={8} required />
        </label>
        <label className={`${label} flex-1`}>
          Difficulty
          <select className="field" name="difficulty" defaultValue="medium">
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
      </div>
      {error && <p role="alert" className="rounded-xl border-2 border-coral bg-paper p-3 font-semibold">{error}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={!ready || pending}>{pending ? "Writing questions" : "Make a draft"}</Button>
        <p role="status" className="min-w-52 flex-1 text-sm text-ink-soft">
          {pending ? "Reading your sources and writing. This can take a minute or two." : "Nothing is published. Check every answer before you present it."}
        </p>
      </div>
    </form>
  );
}
