# Decision log

A running record of the architecture and product decisions behind quizza. Each
entry states the context, the decision, and the status. Newest decisions are
appended at the bottom. This file is the source of truth for "why is it built
this way".

Status values: Accepted, Superseded, Proposed.

---

## 0001 - Framework: Next.js 16 (App Router)

- Context: We want one deployable unit serving the marketing site, the builder,
  the player, and the API, with server rendering and good streaming support.
- Decision: Next.js 16 with the App Router, React 19, TypeScript. Cache
  Components are enabled; dynamic routes use Suspense boundaries.
- Status: Accepted.

## 0002 - ORM: Drizzle with Postgres (not Prisma)

- Context: The primary dev machine runs NixOS, where Prisma's prebuilt native
  query engines do not resolve cleanly and the nixpkgs engine version drifts
  from the pinned Prisma version.
- Decision: Use Drizzle ORM with the `postgres` (postgres.js) driver. Drizzle is
  pure TypeScript with no native engine download, which avoids the problem
  entirely. Schema lives in `src/lib/db/schema.ts`.
- Status: Accepted.

## 0003 - Migrations: generate plus migrate (not push)

- Context: `drizzle-kit push` requires an interactive TTY to confirm, which fails
  in non-interactive shells and CI.
- Decision: Use `pnpm db:generate` to produce SQL in `drizzle/`, then
  `pnpm db:migrate` (a small runner at `src/lib/db/migrate.ts`) to apply it. This
  is non-interactive and is the production-correct flow.
- Status: Accepted.

## 0004 - Styling and motion

- Context: The product should feel lively without a heavy UI framework.
- Decision: Tailwind CSS v4 with theme tokens defined in CSS, and `motion`
  (Framer Motion) for animation. Animations respect `prefers-reduced-motion`.
- Status: Accepted.

## 0005 - Tone and visual identity: plain, no emoji

- Context: The product should read as professional and clean.
- Decision: No emoji, no em dashes, and no jokey copy anywhere, including UI,
  docs, and code comments. Liveliness comes from motion, color, and typography.
  Identity that previously used emoji is now color plus icon: quiz covers use a
  lucide icon key (`quizzes.cover_icon`) and a theme color; player avatars use a
  palette color (`participants.avatar_color`) with a monogram derived from the
  nickname.
- Status: Accepted. (Supersedes the earlier emoji-forward direction.)

## 0006 - Anonymous-first participation

- Context: Lowering the barrier to join is a core goal.
- Decision: Players join a room with only a nickname and a chosen color. No
  account is required. Reconnection uses a client token stored on the device.
  Sign-in is additive and never required to play.
- Status: Accepted.

## 0007 - Join codes

- Context: Codes are read off a screen and typed on phones.
- Decision: Six-digit numeric codes. A code is unique among non-ended sessions
  (enforced by a partial unique index) and may be reused after a session ends.
- Status: Accepted.

## 0008 - Two run modes: live and scheduled

- Context: Some sessions are run live with a host; others should be open for a
  window so people take them on their own time (for example over a day).
- Decision: A session has a `mode` of `live` or `scheduled`. Live mode is
  host-driven and synced. Scheduled mode opens between `opens_at` and
  `closes_at` and is self-paced. Both modes write through the same `answers`
  pipeline, which records `is_correct`, `response_ms`, and `points`, so results
  and timing are captured identically.
- Status: Accepted.

## 0009 - Realtime transport: SSE plus request/response (not WebSockets)

- Context: A room is asymmetric. One presenter broadcasts to many players
  (downstream, high fan-out), and players send occasional one-shot submissions
  (upstream, low volume). At the target scale this does not need a bidirectional
  socket.
- Decision: Server-to-client updates use Server-Sent Events. Client-to-server
  actions (join, submit) use server actions and REST route handlers. A small
  in-process pub/sub bus fans events out to SSE connections, behind an interface
  so a Postgres `LISTEN/NOTIFY` adapter can replace it for multi-instance
  deployments without touching call sites. We do not rebroadcast per answer:
  phase changes broadcast once to everyone, and live answer counts go to the
  presenter connection only.
- Status: Accepted.

## 0010 - Scale posture

- Context: Premature scaling work would slow the build.
- Decision: Target roughly 1000 concurrent participants for about an hour on a
  single self-hosted instance. Do not optimize beyond that now. The documented
  path to scale out is horizontal app instances with a `LISTEN/NOTIFY` or Redis
  backplane and a Postgres connection pooler; revisit when needed.
- Status: Superseded by 0015 (the PRD sets a concrete capacity target).

## 0011 - API surface and documentation: REST plus OpenAPI

- Context: The project requires clear, standard API documentation from the
  start. Server actions are opaque RPC and are not describable in OpenAPI.
- Decision: The runtime and play surface (sessions, join, submit, results) is
  built as versioned REST route handlers under `/api/v1`. An OpenAPI 3.1
  document is generated from the same zod schemas used for validation and served
  through a docs UI. Builder CRUD (used only by our own builder UI) stays as
  server actions for now and is recorded here as internal; it may be exposed as
  REST later. The OpenAPI tooling is introduced alongside the first REST
  endpoints so the spec always reflects real routes.
- Status: Accepted.

## 0012 - Authentication: OIDC via FOSSClub

- Context: Hosts need durable accounts to own quizzes and revisit them (the
  save-for-later feature). FOSSClub provides an OIDC provider.
- Decision: Integrate FOSSClub OIDC (`https://oidc.fossclub.tech`) using the
  authorization code flow with PKCE (S256). Sign-in is for hosts and is
  additive; anonymous play is unaffected. There is no dynamic client
  registration, so client credentials are configured via environment variables.
- Status: Proposed (not yet implemented).

## 0013 - Scoring

- Context: Both run modes need the same scoring so a response is worth the same
  regardless of how the session is run.
- Decision: Scoring is pure (`src/lib/scoring.ts`). Non-scorable questions and
  wrong answers earn 0. Correct answers earn the question's points. When a
  question enables a speed bonus, points scale from full (instant) down to half
  at the time limit, never below half. Response time is measured server-side in
  live mode (from when the question went live) and reported by the client in
  scheduled mode (clamped to the time limit), since scheduled play is self-paced.
- Status: Accepted.

## 0014 - Host authentication: OIDC and email/password

- Context: The PRD requires hosts to sign in before creating quizzes, via
  FOSSClub SSO or an email and password account. Participants stay anonymous.
- Decision: Support two host sign-in methods: FOSSClub OIDC (authorization code
  with PKCE, per 0012) and local email and password accounts. Both resolve to a
  row in `users`. Local accounts add `password_hash` (Argon2id); OIDC accounts
  use `subject`. A `role` column distinguishes host and admin. Authorization is
  enforced on quiz ownership and host-only session control.
- Update: FOSSClub OIDC is the primary and intended sign-in path. Email and
  password stays only as a lightweight fallback, so there is deliberately no
  email verification or password-reset flow (nothing to verify when sign-in is
  delegated to the provider). Argon2id was replaced by Node's built-in scrypt to
  avoid a native dependency.
- Status: Implemented. OIDC (0012) and email/password both work; session is a
  signed cookie.

## 0015 - Capacity target and scale-out architecture

- Context: The PRD sets a concrete target: up to 10 quizzes in parallel at 1000
  participants each (about 10,000 concurrent), with a peak of 1000 simultaneous
  submissions within one quiz. This supersedes the earlier informal posture in
  0010.
- Decision: Target the PRD capacity with a horizontally scaled, room-sharded
  design. Run multiple stateless app instances behind a load balancer. Replace
  the in-process bus with a shared backplane (Postgres `LISTEN/NOTIFY` first,
  Redis pub/sub as the fallback) behind the existing bus interface. Put PgBouncer
  in front of Postgres. Keep fan-out cheap: one snapshot per phase change, host-
  only answer counts, never per-answer broadcasts to all players. Build and
  validate this before taking multi-room production load. The current shipped
  build remains single-instance and is sufficient for a single room of the
  target size.
- Status: Accepted. Not yet implemented.

## 0016 - Engagement features are post-MVP with reserved extension points

- Context: The PRD lists powerups (shield, attack, hint), in-question
  multimedia, host-defined custom participant fields, and quests. These are
  valuable but not required for the first usable product.
- Decision: Defer these past the MVP, but reserve data-model extension points now
  so they do not force a redesign: `questions.media_url` already exists; powerups
  will add a catalog and a per-participant ledger; custom fields will add a quiz-
  level field definition plus a participant-response store. Documented in the
  data dictionary under planned extensions.
- Status: Accepted.

## 0017 - Documentation standard

- Context: The project values clear documentation from the start.
- Decision: Maintain a fixed documentation set: a PRD (product), an SDD with C4
  and sequence diagrams (design), this ADR log (decisions), a STRIDE threat model
  (security), a data dictionary (storage), and OpenAPI (API reference). Diagrams
  use Mermaid so they render in common viewers. An index in `docs/README.md` maps
  the set. New significant decisions are appended here, never rewritten in place.
- Status: Accepted.

## 0018 - Operating capacity target (single instance)

- Context: The 10-by-1000 figure in 0015 was an aspiration. The realistic target
  the system must run stably against is 1000 to 2000 participants, each making
  about 30 submissions over 30 to 45 minutes of active play, inside an event
  window of up to 4 hours (primarily scheduled mode).
- Decision: Target a single instance. The load works out to roughly 4
  submissions per second averaged over the window, about 22 per second if
  clustered into a 45-minute block, and 50 to 70 per second at peak; a live room
  of this size adds 1000 to 2000 held-open SSE connections and a synchronized
  burst of a few hundred inserts per second for a few seconds. One Node process
  plus Postgres handles all of this with headroom. No horizontal scaling, no
  external backplane, and no connection pooler are needed for this target. The
  binding requirement is stability over 4 hours: SSE cleanup on disconnect, no
  unbounded memory growth, and a Postgres pool of about 15 to 20 connections.
- Consequences: 0015's scale-out architecture is retained as a documented
  contingency, not near-term work. Effort goes to correctness and stability
  rather than premature scaling.
- Status: Accepted. Supersedes 0015 as the near-term target; 0015 remains the
  contingency plan.

## 0019 - Containerized deployment

- Context: We want reproducible builds, dev and prod parity, deploy-anywhere, and
  a clean path to scaling later without re-platforming.
- Decision: Ship the app as a Docker image. A multi-stage Dockerfile installs
  dependencies, builds Next's standalone output, and runs it from a minimal
  non-root runtime image. A separate `migrator` build target applies database
  migrations. `docker-compose.yml` wires Postgres, a one-shot migration, and the
  app for local and single-host deployment. The single-instance target (ADR
  0018) is one app container plus Postgres; the in-process bus is unaffected.
  Scaling to multiple replicas is a config change (replica count) and is exactly
  when the shared backplane from ADR 0015 becomes required, because the in-
  process bus does not span containers.
- Consequences: `next.config.ts` sets `output: "standalone"`. Secrets stay in the
  environment, never baked into the image (`.dockerignore` excludes `.env*`).
- Status: Accepted.

## 0020 - Future high-scale backend in Go (direction only)

- Context: Beyond the operating target (ADR 0018), there is a longer-term ambition
  to serve very large scale with a resource-efficient system.
- Decision: The intended direction is to move the high-throughput realtime and
  submission tier to a dedicated Go backend for lower memory and CPU per
  connection, while keeping the Next.js app for the builder, pages, and
  non-hot-path APIs. This is a direction note only. Nothing is built or changed
  now. The current TypeScript and Next.js backend is sufficient for the operating
  target, and the realtime bus already sits behind an interface, which keeps this
  future split cheap. Revisit when real load approaches the limits in ADR 0015.
- Status: Proposed (not scheduled; no work now).

## 0021 - Redis Pub/Sub and QStash for horizontally scaled live play

- Context: Vercel functions can be created on different instances and can scale
  to zero. The in-process event bus, reveal timers, and rate limiter cannot
  provide reliable live play across those instances.
- Decision: Postgres remains the source of truth. Standard Redis Pub/Sub carries
  versioned state, roster, and host-only answer-count events across instances;
  a local subscription registry fans each Redis channel out to the SSE streams
  in that instance. Redis counters handle host answer counts and fixed-window
  rate limits. QStash sends a signed, delayed reveal callback. The callback is
  idempotent and conditionally updates the exact session/question/start-time
  tuple. SSE streams rotate before the platform duration limit and reconnect to
  rebuild state from Postgres because Pub/Sub is at-most-once.
- Consequences: Redis and QStash are required for production live mode. A Redis
  outage may delay UI fan-out but cannot corrupt durable answers or reveal state.
  Load testing must measure SSE duration, function concurrency, Redis subscriber
  count, database pool usage, reveal skew, and cost before claiming capacity.
- Status: Implemented; capacity validation remains open.

## 0022 - Reveal scheduling for one self-hosted process

`REVEAL_SCHEDULER=local` keeps deadlines in process timers instead of QStash. The deadline
itself lives in Postgres, so after a restart the first reconnecting host or player settles an
overdue round and re-arms the timer. Use it only with exactly one app process. With more than
one instance, use QStash, whose callback is signed and idempotent, or `postgres` (0040).

## 0023 - Forwarded headers and limits

Only the last `TRUSTED_PROXY_HOPS` entries of `X-Forwarded-For` are believed. IP limits are
generous because a whole hall often shares one address; per-player limits key on the token.
If Redis is unreachable, rate limits fall back to a bounded per-process window so joining and
sign-in keep working, at N times the limit for N instances.

## 0024 - API tokens and webhooks

Tokens are random, stored hashed, scoped (`quiz:read`, `quiz:write`), expiring and revocable,
instead of self-contained JWTs that cannot be withdrawn. Webhooks are signed with
HMAC-SHA256 over `timestamp.body`, sent with up to three in-process retries to a public
address checked at connect time. Delivery is best effort: a process restart drops pending
retries, and receivers should deduplicate on `X-Quizza-Delivery-Id`.

## 0025 - Portable quiz format 1.0.0

One JSON document with the app's own limits. Media must be https. Import is all or nothing
and always creates a private draft.

## 0026 - LMS interoperability: evaluated, not built

LTI 1.3 is the only option worth supporting: OIDC launch, Assignment and Grade Services for
scores, Names and Roles for rosters. It needs a registered platform to test against, per
platform key management and grade passback retries, and it should sit on the assignment
model (0027) once that has real use. Until then the gradebook CSV covers manual import.
QTI import would be a second, separate adapter into the portable format.

## 0027 - Classes, assignments and learner privacy

A class is private to its teacher. Learners join with a code while signed in; the teacher
sees their display name, and email addresses only by choosing the email gradebook export.
An assignment is a scheduled session tied to a class: enrolled accounts only, one attempt.
Work after the due date is accepted until the late cutoff and marked late. Extra time is a
per-learner percentage, copied onto the attempt when it starts and never shown to others.
Removing a learner stops new attempts; past attempts stay with the session. Deleting a
class closes its open assignments. Deleting a quiz deletes its sessions and answers.

## 0028 - AI drafts use the host's own key over plain HTTP

Five providers speak three wire formats, so `src/lib/ai/providers.ts` calls them through
`safeFetch` instead of five SDKs; the cost is no automatic retries. Keys are sealed with
`secret-box` and only a hint is shown again. PDF text is extracted on the server (unpdf),
which works with every provider and lets a quoted source passage be checked against the
material; scanned pages and figures are lost. A draft is never published automatically.

## 0029 - Typed answers are scored against a host-written list

`settings.accepted` holds the answers. Matching ignores case and spacing only; no fuzzy or
model-based marking. The list is removed from every payload a player receives.

## 0030 - Each phone gets the top ten and its own row

The full leaderboard on every phone was most of the stream traffic (see `load.md`).

## 0031 - The room is the interface

Flat room colours (`src/lib/rooms.ts`), Big Shoulders Stencil for posters, Atkinson
Hyperlegible Next for reading, one block per player in three.js (instanced, lazy-loaded,
static under reduced motion or without WebGL), synthesized cues. Motion stays on the
installed `motion` library; no second animation library.

## 0032 - Load test in plain Node

`scripts/load/node-load.mjs` needs nothing installed; the k6 harness stays for CI-like use.

## 0033 - Every player is one instanced character
Body, fold, feet, hands, faces and hats are each one instanced mesh, so 1,000 players cost the same handful of draw calls as two. Layout is a pure function (`src/lib/stage-layout.ts`) and the camera frames whatever box it returns. Name tags are DOM and stop above 36 players, where they would overlap anyway.

## 0034 - The wall learns who picked what, polls stay anonymous
The host snapshot carries each player's pick so the right character can walk to the right platform. For polls it carries counts only. Reactions are four fixed words, rate limited, never stored.

## 0035 - Webhook retries live in Postgres
One row per pending delivery, claimed with `for update skip locked` and a lease, swept every 15 seconds by each process. It survives restarts and needs no queue service. A receiver can see an event twice after a crash; events carry an id for that.

## 0036 - Soft paper, candy colour, ink outlines
The look of the first public release stays: off-white paper, bright flat colour, dark outlines and hard shadows, Bricolage Grotesque for headings. A darker purple version was tried and dropped. A shadow marks something to press, or the one card on a page; everything else is an outline or a flat tint. Rooms are bright grounds with one dark ink, so every palette passes the same contrast test.

## 0037 - AI sources are opened by the server, or only named
A host can give a topic, a description, notes, a PDF and references. Links are fetched with
`safeFetch`, one checked redirect at a time, and never reach a private address: the switch that
allows a local model server does not apply to them, because their text comes back to the user.
Pages become text in one pass over the tags, no parser dependency. A book or chapter is passed on
by name and the model is told not to quote it. A quoted passage names the source it was found in,
and is dropped when it is in none.

## 0038 - Two page shapes
Working pages are one column on plain paper (`Sheet`), single-task pages are one card on dotted paper (`Room`), both in `src/components/site/page.tsx`. Fields and panels have one utility each. Pictures show the product or a real object, not a pattern. The stage fades at its edges and the camera keeps headroom, so nothing is cut by a box.

## 0039 - Pause, removal and class codes

Pause stores `pausedAt`; resume moves the question start forward by the pause, so time left and
speed points are unchanged. Reveal jobs carry the start time they were scheduled for, which is the
generation: older jobs are stale. Pausing or resuming twice does nothing; concurrent workers are
settled by a conditional update under the session lock. Extend and reveal wait for resume.

A removed player loses their answers and cannot rejoin that run with the same account or device.
Anonymous players who clear cookies can return; use signed-in entry where that matters.

## 0040 - Reveal scheduling in Postgres for self-hosting

Status: accepted by the maintainer on 2026-12-24 and implemented as `REVEAL_SCHEDULER=postgres`. QStash stays
the choice for serverless hosting, where nothing keeps running to poll.

| | Postgres worker | Redis queue | QStash (today) | Local timer (today) |
| --- | --- | --- | --- | --- |
| New moving parts | one table, a poll loop | sorted set, a poll loop | hosted service | none |
| Survives restart | yes | only with persistence | yes | rebuilt when a screen reads the room |
| Many instances | `skip locked` | atomic pop plus lease | yes | no |

Shared contract: a job is (session, question, start time, due time). Delivery is at least once.
Settlement is the only writer and ignores a job whose start time no longer matches, so duplicates
and stale jobs are harmless. Decision: a Postgres worker like the webhook queue (0035), with
a 30 second lease, polled every 500 ms.

| Failure | Behaviour |
| --- | --- |
| Worker dies holding a job | lease expires, another claims it |
| Duplicate or stale job | settlement returns already revealed or stale |
| Shutdown | stop claiming; leases expire on their own |
| Clock skew | due time is compared with the database clock |

Postgres won because the app already depends on it: Redis here may run without persistence, and a
lost job would leave a room stuck. The local timer still runs beside the worker and usually reveals first; the
worker covers restarts and rooms nobody is reading. Tested by `src/lib/backend.integration.test.ts` (stale,
early, crashed and concurrent workers) and `scripts/integration/reveal-restart.mjs` (killed processes, then two).

## 0041 - Audience questions and voting

Joined players ask; a question stays hidden from others until the host approves it, and can then
be answered or hidden. One vote per player per question, toggled. Players never learn who asked,
and neither does the host view. Text passes the word filter and a rate limit; removing a player
removes their questions and votes. Order is votes, then age. Screens reread the list after a
realtime notice or reconnect, so no event needs replaying. Retention follows the session: deleting
the quiz deletes the questions.

## 0042 - LMS comparison and data contract (extends 0026)

Status: accepted by the maintainer on 2026-12-24. The gradebook CSV is the supported route. LTI is not built until a
college asks for it and offers a platform to test on: it needs admin consent, per-platform keys and a
real LMS, and teachers can already upload the CSV.

| | CSV import | LTI 1.3 |
| --- | --- | --- |
| Identity | teacher matches learner name or email | platform `sub` mapped to a Quizza account |
| Grades | manual upload | Assignment and Grade Services |
| Consent and data | email only if the teacher exports it | platform shares names and roles; admin consent needed |
| Deployment | none | public https, per-platform keys, a platform to test on |

Sample contracts. CSV: `learner_id,learner,email,<title (date) [session id]>`. LTI score:
`{ "userId": "<sub>", "scoreGiven": 80, "scoreMaximum": 100, "activityProgress": "Completed",
"gradingProgress": "FullyGraded" }`. Permissions: only the class owner links a course; grades go
only for learners enrolled in both. Retention: keep the mapping while the class exists.

Proof of concept: `scripts/poc/lti-score.mjs` turns a gradebook cell into an AGS score and posts it to
a line item; `src/lib/tooling.test.ts` runs it against a stub platform. Registration, OAuth and a real
platform are untried, and it is not a supported adapter.
\n