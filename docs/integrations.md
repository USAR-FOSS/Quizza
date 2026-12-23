# Quiz files, API tokens and webhooks

## Portable quiz format 1.0.0

The schema is `PortableQuizSchema` in `src/lib/portable-quiz.ts`. Unknown fields are refused.

```json
{ "schemaVersion": "1.0.0", "exportedAt": "2026-01-01T00:00:00.000Z", "generator": "Quizza-Engine",
  "quiz": { "title": "T", "description": null, "settings": {}, "questions": [
    { "position": 0, "type": "true_false", "prompt": "Water boils at 100 C at sea level.",
      "timeLimitSec": 20, "points": 100, "settings": {}, "mediaUrl": null, "explanation": null,
      "options": [ { "position": 0, "label": "True", "isCorrect": true },
                   { "position": 1, "label": "False", "isCorrect": false } ] } ] } }
```

- Types: `multiple_choice`, `true_false`, `poll`, `word_cloud`, `scale`, `open_text`.
- Limits: 200 questions, 8 options, 1 MB per import.
- Never exported: ids, owners, sessions, players, team rosters, the participant cap.
- Media is referenced by https URL, not embedded. Uploaded images are exported only when the
  instance has a public https `APP_URL`.
- Import validates everything, creates a private draft with new ids, all or nothing.
  `?preview=1` validates without writing.
- There is one version. A breaking change gets a new `schemaVersion` and a converter here.

## API tokens

| Endpoint | Scope | Browser session also works |
| --- | --- | --- |
| `GET /api/v1/quizzes/{id}/export` | `quiz:read` | yes |
| `POST /api/v1/quizzes/import` | `quiz:write` | yes, same origin only |

No other endpoint accepts these tokens. A token is shown once, stored as a hash, belongs to one
user, expires after 1 to 365 days and can be revoked at once. To rotate, create the new one, move
the client over, revoke the old one. At most 10 active per user. The only audit record is the
last-used time. Import allows 30 requests a minute per address. There is no account deletion yet;
tokens are removed with their user row by the database.

## Webhooks

Events: `session.created`, `session.started`, `session.question_revealed`, `session.ended`.

```json
{ "id": "uuid", "event": "session.ended", "timestamp": 1767225600, "apiVersion": "v1",
  "data": { "sessionId": "uuid", "quizId": "uuid", "mode": "live", "status": "ended",
            "joinCode": "123456", "currentQuestionId": null, "revealed": false,
            "startedAt": null, "endedAt": "2026-01-01T00:00:00.000Z" } }
```

No player names or answers are sent. Headers: `X-Quizza-Event`, `X-Quizza-Delivery-Id` (equals
`id`), `X-Quizza-Timestamp`, `X-Quizza-Signature`; verification is in the
[cookbook](api-cookbook.md#verifying-a-webhook).

- Public https only, checked at connect time; redirects are not followed.
- A failed delivery is retried after 10 s, 1 min, 5 min, 30 min, 2 h, 6 h and 24 h, then dropped.
  Retries live in Postgres and survive restarts.
- Events can arrive twice or out of order. Store `id` and ignore repeats; trust `data.status`,
  not arrival order.
- To rotate a signing secret, add a second endpoint, switch the receiver, delete the first.
