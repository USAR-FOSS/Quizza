"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { createApiToken, createWebhook, deleteWebhook, revokeApiToken } from "@/lib/actions/integrations";
import { useTypedForm } from "@/lib/use-typed-form";


type Token = { id: string; name: string; scopes: string[]; expires: string; lastUsed: string | null };
type Hook = { id: string; url: string; lastStatus: string | null };

function Once({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <p role="status" className="mt-3 text-sm font-semibold">
      {label} Copy it now, it is not shown again.
      <code className="mt-1 block break-all rounded-lg bg-ink px-3 py-2 text-paper">{value}</code>
    </p>
  );
}

export function Integrations({ tokens, hooks }: { tokens: Token[]; hooks: Hook[] }) {
  const { ref: tokenRef, ready: tokenReady } = useTypedForm();
  const { ref: hookRef, ready: hookReady } = useTypedForm();
  const [name, setName] = useState("");
  const [write, setWrite] = useState(false);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="font-semibold">{error}</p>}
      <section className="panel" aria-labelledby="tokens">
        <h2 id="tokens" className="font-display text-2xl font-extrabold">API tokens</h2>
        <p className="text-ink-soft">For scripts that import or export your quizzes. <a href="/docs" className="font-semibold text-grape underline">Read the API reference</a></p>
        <form
          ref={tokenRef}
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createApiToken({ name, days: 90, scopes: write ? ["quiz:read", "quiz:write"] : ["quiz:read"] });
              if ("error" in res) setError(res.error);
              else { setToken(res.token); setName(""); setError(""); }
            });
          }}
        >
          <label className="min-w-52 flex-1 font-semibold">Name<input className="field" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="flex items-center gap-2 py-2.5 font-semibold"><input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} />Can create quizzes</label>
          <Button type="submit" disabled={!tokenReady || pending}>Create token (90 days)</Button>
        </form>
        <Once label="New token." value={token} />
        <ul className="mt-4 divide-y-2 divide-ink/10">
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span><b>{t.name}</b> <span className="text-sm text-ink-soft">{t.scopes.join(", ")}; expires {t.expires}; {t.lastUsed ? `last used ${t.lastUsed}` : "never used"}</span></span>
              <button type="button" className="font-semibold underline" onClick={() => start(() => revokeApiToken(t.id))}>Revoke</button>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel" aria-labelledby="hooks">
        <h2 id="hooks" className="font-display text-2xl font-extrabold">Webhooks</h2>
        <p className="text-ink-soft">Signed events when your rooms are created, started, revealed and ended.</p>
        <form
          ref={hookRef}
          className="mt-4 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createWebhook(url);
              if ("error" in res) setError(res.error);
              else { setSecret(res.secret); setUrl(""); setError(""); }
            });
          }}
        >
          <label className="min-w-64 flex-1 font-semibold">Endpoint URL<input className="field" type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
          <Button type="submit" disabled={!hookReady || pending}>Add endpoint</Button>
        </form>
        <Once label="Signing secret." value={secret} />
        <ul className="mt-4 divide-y-2 divide-ink/10">
          {hooks.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="break-all"><b>{h.url}</b> <span className="text-sm text-ink-soft">{h.lastStatus ?? "no deliveries yet"}</span></span>
              <button type="button" className="font-semibold underline" onClick={() => start(() => deleteWebhook(h.id))}>Remove</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
