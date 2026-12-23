// Fails on relative Markdown links that point at missing files.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const skip = new Set(["node_modules", ".next", ".git"]);
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (skip.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".md") ? [path] : [];
  });

let broken = 0;
for (const file of walk(".")) {
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");
  for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^([a-z]+:|#)/i.test(link)) continue;
    if (!existsSync(resolve(dirname(file), decodeURI(link.split("#")[0])))) {
      console.error(`${file}: missing ${link}`);
      broken++;
    }
  }
}
process.exit(broken ? 1 : 0);
