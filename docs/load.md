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

### 50 players

Three runs, 2026-12-23, one room on a fresh server each time the script seeds it, same machine and
script, after migration 0021. 150 answers per run, no errors, about 1 MB of stream data.

| Run | Answer request | Question reaches phones | Reveal reaches phones | Server memory peak |
|---|---|---|---|---|
| 1 | 18 / 81 / 95 | 21 / 29 / 29 | 28 / 42 / 42 | 219 MB |
| 2 | 25 / 92 / 109 | 39 / 40 / 41 | 37 / 41 / 41 | 196 MB |
| 3 | 23 / 69 / 113 | 32 / 38 / 38 | 39 / 40 / 40 | 240 MB |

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

## Several instances behind a load balancer (2026-12-23)

`scripts/load/cluster.sh INSTANCES ROOMS PLAYERS` starts that many app processes behind nginx, sharing Postgres and Redis, with one load generator per room. Same 16-thread machine, which also ran the database, the generators and unrelated work. Two rounds; every player answers within five seconds. Milliseconds, p50/p95/p99, three runs each. No request errors in any run.

"Before" and "after" are one build without and with shared reads (`src/lib/shared-read.ts`: the session, question, settings and stream snapshot reads that a whole room asks for at once).

| Instances, rooms x 1,000 | Build | Answer, runs 1 / 2 / 3 | Question on screen, runs 1 / 2 / 3 |
| --- | --- | --- | --- |
| 1, 5 | before | 5854/14060/14922, 4625/7795/8613, 4409/5942/6140 | 2026/9796/9802, 2713/9134/9137, 786/2016/2019 |
| 1, 5 | after | 5109/9331/9516, 1902/3125/3486, 5144/9479/9634 | 1999/7373/7378, 228/4597/4602, 278/4268/4270 |
| 4, 5 | after | 56/152/185, 44/89/123, 141/265/315 | 103/202/211, 73/143/149, 75/132/139 |
| 4, 10 | after | 1324/1777/1901, 1184/1625/1731, 1868/2495/2642 | 430/4082/4121, 141/2982/2997, 395/2556/2569 |

What this shows:

- One Node process is the limit at 5,000 players: one core does socket writes, streams and request handling. A CPU profile had no single hot function.
- Shared reads alone did not clearly help on one process. The spread between runs is as large as the difference.
- Four processes answer 5,000 players with p95 under 300 ms in all three runs. Scaling out is the fix.
- Four processes at 10,000 players do not meet one second. One further run sampled CPU at its peak: app processes about 4.7 cores, Postgres about 3.2, nginx and its Docker path about 1.2, plus the load generators and about 2 cores of unrelated browsers. The machine was close to full, so this run cannot say where the software's own limit is. A test from separate load machines is still needed.

## Faster answers and arrivals (2026-12-25)

Two changes. A live answer without a powerup is one database statement instead of a five-trip transaction. Arrivals in the lobby are grouped per room for a quarter of a second and encoded once: a profile showed one process at 100% CPU through the lobby, writing 1,000 arrivals to 1,000 phones one at a time, with the first question queued behind them.

`scripts/load/cluster.sh 4 10 1000`, two rounds, old and new builds alternating on the same busy 16-thread machine. Milliseconds, p50/p95/p99, no errors in any run.

| Build | Answer, runs 1 / 2 / 3 | Question on screen, runs 1 / 2 / 3 |
| --- | --- | --- |
| before | 1655/2416/2609, 1999/3049/3185, 2357/3344/3532 | 375/3308/3326, 461/3854/3875, 1173/5185/5212 |
| after | 1486/2241/2545, 1114/1551/1709, 1306/2074/2224 | 123/810/839, 114/315/343, 150/621/636 |

- A new question now reaches 95% of 10,000 phones in under one second. Answers do not: 1.6 to 2.2 seconds, though all 10,000 land inside five seconds.
- The old build's rooms drift apart while the lobby backlog drains, which spreads its answers out. The new build takes a sharper peak.
- What remains is spread over every request, with no single hot function. The generators use about half of this machine, so more processes or separate load machines are the next step.
