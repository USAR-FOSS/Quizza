// Fails on relative Markdown links that point at a missing file or heading.
//   node scripts/check-doc-links.mjs [directory]
// Not checked: external URLs (no network, so no rate limits or redirects to chase) and
// links starting with "/", which are routes of the running app.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const skip = new Set(["node_modules", ".next", ".git"]);
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (skip.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : path.endsWith(".md") ? [path] : [];
  });
const prose = (file) => readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");

/** GitHub's heading anchors: lower case, punctuation dropped, spaces to dashes, repeats numbered. */
function anchors(file) {
  const seen = new Map();
  const found = new Set();
  for (const [, heading] of prose(file).matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
    const slug = heading.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, "").replaceAll(" ", "-");
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    found.add(n ? `${slug}-${n}` : slug);
  }
  return found;
}

let broken = 0;
for (const file of walk(process.argv[2] ?? ".")) {
  for (const [, angled, plain] of prose(file).matchAll(/\]\((?:<([^>]+)>|([^)\s]+))\)/g)) {
    const link = angled ?? plain;
    if (/^([a-z]+:|\/)/i.test(link)) continue;
    const [path, anchor] = link.split("#");
    const target = path ? resolve(dirname(file), decodeURI(path)) : file;
    const problem = !existsSync(target) ? "missing file"
      : anchor && target.endsWith(".md") && !anchors(target).has(decodeURIComponent(anchor)) ? "missing heading"
      : null;
    if (problem) {
      console.error(`${file}: ${problem} ${link}`);
      broken++;
    }
  }
}
process.exit(broken ? 1 : 0);
