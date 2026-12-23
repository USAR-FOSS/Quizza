# Current limits

What the product does not do, or does with a catch. Features are described in the
[guide](guide.md), [classes](classes.md) and [integrations](integrations.md).

## Play and integrity

- Not a proctored exam. A scheduled question is sent when its timer starts, but nothing stops a
  second device.
- One attempt per device is best effort, because cookies can be cleared. Use signed-in entry.
- A host can remove a player. An anonymous player in an open room can clear cookies and return.
- Team rosters check that an address is listed, not that the player owns it.
- Only live rooms can be paused. There are no hints and no uploaded audio or video.
- Uploads are public to anyone who has the address.

## Accounts and classes

- No account deletion, no organisation roles beyond `ADMIN_EMAILS`.
- Class join codes do not expire. Replace the code to stop new joins.
- Marks are visible as soon as they are saved. There are no draft grades and no revision history.

## Operations

- The 10 rooms of 1,000 players in the PRD is a target. See [load results](load.md) for what was
  measured on one machine.
- Redis Pub/Sub is at-most-once; a reconnect rebuilds state from Postgres.
- Backup rehearsal uses a throwaway database, not production backups.
- No LMS connection. See decision 0026.
