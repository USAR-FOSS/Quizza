# Threat model

Security analysis of quizza using STRIDE (Spoofing, Tampering, Repudiation,
Information disclosure, Denial of service, Elevation of privilege). It maps
threats onto the architecture in [sdd.md](./sdd.md) and records mitigations and
their status. Status values: Done, Planned, Accepted risk.

## 1. Scope and assets

Assets to protect:

- Quiz integrity: correct answers must not leak before they are revealed.
- Result integrity: scores and rankings must reflect real, server-computed
  answers, not client claims.
- Secrets: `sessions.host_token` (host control) and `participants.client_token`
  (submit and reconnect).
- Host accounts and their PII (email, OIDC identity).
- Participant data: nickname and, in future, host-defined custom fields.
- Availability: a running quiz must stay up for its audience.

## 2. Trust boundaries

```mermaid
flowchart LR
  subgraph untrusted[Untrusted]
    bp[Participant browser]
    bh[Host browser]
  end
  subgraph tb1[Boundary: public HTTP]
    app[quizza app<br/>pages, API, SSE]
  end
  subgraph tb2[Boundary: data]
    db[(Postgres)]
    redis[(Redis + QStash)]
  end
  subgraph ext[External]
    oidc[(FOSSClub OIDC)]
  end
  bp -->|JSON, EventSource| app
  bh -->|JSON, OIDC redirect| app
  app --> db
  app --> redis
  app -->|auth code + PKCE| oidc
```

The primary boundary is the browser to app edge: every request from a
participant or host is untrusted input. The app to database boundary is trusted
within the deployment. OIDC is an external trusted identity provider reached over
TLS.

## 3. STRIDE analysis

### Spoofing

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Impersonate a host and control a session | Guess or steal `host_token` | 32-char high-entropy token (nanoid), returned only once at creation, never exposed by any read endpoint | Done |
| Impersonate another participant | Guess `client_token` | 32-char high-entropy token; unique per session and participant | Done |
| Fake host identity at sign-in | Forged OIDC assertion | Authorization code flow with PKCE (S256), state and nonce, RS256 ID token verified against JWKS with issuer/audience/nonce checks, client_secret_basic token auth | Code-complete; provider integration needs deployment testing |
| Join code guessing to enter a room | Six-digit code | Codes grant only participant actions, never host control; distributed Redis rate limiting applies across instances | Mitigated; capacity testing open |

### Tampering

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Inflate own score | Submit points or correctness from the client | Server computes correctness from stored options and points from `scoring.ts`; the client cannot set either | Done |
| Game the speed bonus | Report a tiny `elapsedMs` in scheduled mode | Persistent first-view timestamps and signed per-question view tokens make scheduled timing authoritative; live mode uses the server clock | Done |
| Submit to a question that is not live | Post to an arbitrary question id | Live mode checks `current_question_id`; scheduled mode checks the open window; question must belong to the quiz | Done |
| Answer a question twice | Repeat submission | Unique index `(question_id, participant_id)` returns 409 | Done |
| Modify quiz content you do not own | Edit another host's quiz | Signed-in ownership checks on quiz, question, and option actions; edits locked during active sessions | Done |

### Repudiation

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Deny having submitted an answer | Dispute results | Answers are immutable rows with `created_at`, one per participant per question | Done |
| Deny a host control action | Dispute a session change | Audit log of host actions (who, what, when) keyed by session | Planned |

### Information disclosure

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Learn correct answers before reveal | Read the questions endpoint | `GET /questions` strips `is_correct`; participant feedback and results follow reveal policies | Done |
| Read the host token | Inspect session info | `GET /sessions/{code}` never returns `host_token`; it is only in the create response | Done |
| See other participants' answers | Enumerate answers | No endpoint exposes per-participant answers to participants; results are aggregates and the leaderboard | Done |
| Leak host PII | Access user records | No endpoint returns user records to participants; host data is only in host-scoped views | Done |
| Enumerate quizzes or sessions by id | Guess UUIDs | Owner checks protect draft/builder reads; run results follow session reveal policies | Done for current routes |

### Denial of service

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Submit storm | Live burst of a few hundred submits when a question closes | Indexed inserts, pooled Postgres, Redis answer counters, and no full-snapshot broadcast per answer | Mitigated; capacity testing open |
| Join flooding | Mass anonymous participant creation | Distributed Redis rate limiting per IP; participant caps remain planned | Partial |
| SSE connection exhaustion | Open many streams | Cross-instance Redis fan-out, bounded stream lifetime, reconnects, and cleanup; per-IP stream limits remain planned | Partial |
| Code brute force | Rapid guesses against join codes | Redis rate limiting on join and session-info endpoints | Mitigated; capacity testing open |
| Oversized payloads | Large bodies to API | zod max lengths on all string fields; body size limits at the proxy | Partial |
| Redis credential theft | Read or publish to the backplane | TLS Redis URL, provider ACLs, environment-only secrets, namespaced UUID channels, envelope validation, and no tokens in events | Mitigated |
| Forged or replayed reveal callback | POST directly to the internal reveal route | Verify QStash signature with current/next signing keys; exact session/question/start-time conditional update makes replay harmless | Mitigated |
| Pub/Sub message loss | Redis subscriber disconnects during a phase change | Pub/Sub is treated as ephemeral; SSE reconnects build a fresh Postgres snapshot, and QStash retries reveal callbacks | Accepted with recovery |

### Elevation of privilege

| Threat | Vector | Mitigation | Status |
|--------|--------|------------|--------|
| Participant performs host actions | Call host-only endpoints | Host endpoints require the `host_token`; participant tokens cannot control a session | Done for current endpoints |
| Host acts as admin | Call admin functions | Role-based checks (`users.role`), admin recovery path separated from normal host flows | Planned |
| Cross-session access | Use a token from another session | Tokens are scoped to a session; participant lookups are keyed by `(session_id, client_token)` | Done |

## 4. Cheat prevention

The PRD calls out cheat prevention as desirable. Vectors and responses:

- Reading answers from the network: correct answers are never sent to the client
  before reveal (Information disclosure, Done). This closes the most common
  inspect-the-response cheat.
- Score or correctness forgery: scoring is server-authoritative (Tampering,
  Done).
- Timing manipulation in scheduled mode: persistent server timestamps and signed
  view tokens prevent timer resets and client-clock forgery (Done).
- Multiple identities: an explicitly anonymous participant can rejoin under a
  new nickname. One-per-device (the default) blocks another attempt while its
  cookie persists, but a cleared cookie or another device bypasses it.
  Signed-in mode binds a saved player token to the original account and is the
  strongest available one-attempt policy; a person can still create another
  account. Per-session rate limits reduce casual abuse.
- Collusion and out-of-band sharing: partially mitigated by per-question timers,
  option shuffling (`shuffleOptions`), and question shuffling
  (`shuffleQuestions`). Not fully solvable; documented as accepted residual risk
  for anonymous mode.
- Tab or focus switching during a timed question: optional focus and visibility
  checks on the player client can flag or penalize (Planned, best-effort only).

## 5. Transport and platform controls

- TLS everywhere; HTTP/2 at the proxy for SSE multiplexing.
- Secrets in environment variables, never in the client bundle or the repo
  (`.env.local` is gitignored).
- Frame, content-type, referrer, and permissions headers are configured in
  `next.config.ts`. A site-wide CSP remains planned.
- Dependency hygiene: lockfile pinned; periodic audit.

## 6. Prioritized follow-ups

1. Local email verification, password recovery, session revocation, and explicit
   authenticated account linking. OIDC now rejects unverified email claims and
   never links separate accounts merely by matching email. Review historical links.
2. Trusted proxy configuration for rate-limit IPs, per-stream limits, and failure
   behavior during Redis outages.
3. Session snapshots and immutable archival identifiers.
4. Site-wide CSP and bounded JSON request bodies.
5. Host-action audit log and moderation controls.

## Content security policy

Set for every route in `next.config.ts`, and enforced. `e2e/screens.e2e.ts` runs the pages,
uploads, question media, API reference and the sign-in redirect twice, first with the policy sent
as report-only and then enforced, and fails on any violation in either. Run it in report-only mode
first when changing the policy.

| Needs | Source allowed |
| --- | --- |
| Fonts, styles | own origin (inline styles allowed) |
| Scripts | own origin and inline (Next bootstraps inline without a nonce) |
| Question media | own uploads and https |
| API reference at /docs | also jsdelivr and fonts.scalar.com |
| OIDC | a top-level redirect, not restricted by the policy |

Inline scripts are the remaining broad allowance. A nonce would need every page rendered per
request.
\n