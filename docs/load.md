# Live room load results

Measured 2026-12-23 with `scripts/load/node-load.mjs` against one production server process
(`node .next/standalone/server.js`), local Postgres 16 and Redis 7 in containers, pool of 20.
Machine: 16 threads, about 24 GB RAM. **The load generator, the server and both databases
shared this one machine**, so the figures include the generator's own cost and are not a
statement about a production network. Everyone answers within five seconds of each question,
three rounds. Latencies in milliseconds as p50 / p95 / p99.

| Players | Answer request | Question reaches phones | Reveal reaches phones | Errors | Stream data | Server memory peak |
|---|---|---|---|---|---|---|
| 200 | 18 / 69 / 118 | 34 / 46 / 46 | 32 / 38 / 38 | 0 | 17 MB | 325 MB |
| 1,000 (before) | 45 / 116 / 163 | 54 / 82 / 84 | 101 / 173 / 175 | 0 | 343 MB | 647 MB |
| 1,000 (after) | 81 / 302 / 360 | 63 / 98 / 100 | 76 / 86 / 88 | 0 | 193 MB | 700 MB |
| 10 rooms x 1,000 (before) | 10158 / 53505 / 55236 | 4029 / 21651 / 47540 | 8254 / 50310 / 52709 | 3,493 | 3.4 GB | 2.7 GB |
| 10 rooms x 1,000 (after) | 14302 / 31660 / 35532 | 1538 / 14115 / 22854 | 2310 / 8086 / 19435 | 0 | 2.0 GB | 2.7 GB |

A second 1,000-player run after the redesign: answer 47 / 165 / 225, question 137 / 169 / 171,
reveal 62 / 134 / 135, 0 errors, 193 MB, 688 MB peak.

The 50-player run was done with an earlier version of the script and only its join, answer and
first-question numbers were valid, so it is left out.

## Bottleneck found and fixed
Every phone received the whole leaderboard at every reveal. Phones now get the top ten and their
own row (`src/lib/realtime/tailor.ts`). Stream data fell 44% at 1,000 players. Answer latency in
the single-room run went up between runs; one run each was taken, so treat differences of this
size as noise until repeated.

## What one instance can do
One 1,000-player room works with every request under half a second. Ten such rooms at once on one
process do not: nothing is lost, but answers queue for tens of seconds. Run more instances behind
a load balancer (they share state through Redis and Postgres) for more than one large room.
The lobby is the other large cost: each arrival is announced to every phone already there.
