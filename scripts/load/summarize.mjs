// Pools the raw samples of several node-load processes (OUT=file) into one set of percentiles.
import { readFileSync } from "node:fs";

const all = {};
const errors = {};
for (const file of process.argv.slice(2)) {
  const run = JSON.parse(readFileSync(file, "utf8"));
  for (const [name, list] of Object.entries(run.metrics)) (all[name] ??= []).push(...list);
  for (const [name, n] of Object.entries(run.errors)) errors[name] = (errors[name] ?? 0) + n;
}
const at = (list, p) => Math.round(list[Math.min(list.length - 1, Math.floor((p / 100) * list.length))] ?? 0);
const row = Object.fromEntries(
  Object.entries(all).map(([name, list]) => {
    list.sort((a, b) => a - b);
    return [name, [at(list, 50), at(list, 95), at(list, 99)].join("/")];
  }),
);
console.log(JSON.stringify({ ...row, errors }));
