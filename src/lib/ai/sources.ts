/** Turns the links a host gives into plain text a model can be asked about. */
import { extractText, getDocumentProxy } from "unpdf";
import { AiError } from "@/lib/ai/providers";
import { safeFetch, UnsafeUrlError } from "@/lib/safe-fetch";

export const MAX_PDF_BYTES = 6 * 1024 * 1024;
export const MAX_LINKS = 5;

const SKIP = new Set(["script", "style", "noscript", "template", "svg", "nav", "footer", "aside", "head", "button", "select"]);
const INLINE = new Set(["a", "abbr", "b", "bdi", "cite", "code", "em", "i", "mark", "q", "s", "small", "span", "strong", "sub", "sup", "time", "u", "var", "wbr"]);
const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026",
  lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d", deg: "\u00b0", times: "\u00d7", minus: "\u2212", middot: "\u00b7",
};

const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (whole, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/**
 * One pass over the tags, so a hostile page cannot make it slow. Prefers <main> or <article>.
 * shortcut: no script runs, so pages drawn in the browser come back empty; use a reader service if that matters.
 */
export function htmlToText(html: string): string {
  let out: string[] = [];
  let at = 0;
  let skip = "";
  let body: "" | "article" | "main" = "";
  for (const tag of html.matchAll(/<!--|-->|<(\/?)([a-z][a-z0-9-]*)(?=[\s/>])[^<>]*>/gi)) {
    if (!skip) out.push(html.slice(at, tag.index));
    at = tag.index + tag[0].length;
    if (tag[0] === "<!--") skip ||= "!";
    else if (tag[0] === "-->") {
      if (skip === "!") skip = "";
      else if (!skip) out.push(tag[0]);
    } else {
      const name = tag[2].toLowerCase();
      const closing = tag[1] === "/";
      if (skip) {
        if (closing && name === skip) skip = "";
      } else if (!closing && SKIP.has(name)) skip = name;
      else if (closing && name === "main" && body === "main") {
        at = html.length;
        break;
      } else if (!closing && ((name === "main" && body !== "main") || (name === "article" && !body))) {
        body = name;
        out = [];
      } else if (!INLINE.has(name)) out.push("\n");
    }
  }
  if (!skip) out.push(html.slice(at));
  return decode(out.join(""))
    .replace(/\[\d{1,3}\]/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .trim();
}

export async function pdfText(bytes: Uint8Array): Promise<string> {
  if (bytes.length > MAX_PDF_BYTES) throw new AiError("The PDF is larger than 6 MB.");
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") throw new AiError("That file is not a PDF.");
  try {
    const pdf = await getDocumentProxy(bytes);
    if (pdf.numPages > 80) throw new AiError("The PDF has more than 80 pages. Upload the chapter you want.");
    const { text } = await extractText(pdf, { mergePages: true });
    if (!text.trim()) throw new AiError("No text found. Scanned pages are not supported.");
    return text;
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError("This PDF could not be read.");
  }
}

/** Splits the references box into links to open and references, such as a book chapter, to name. */
export function readReferences(text: string): { links: string[]; named: string[] } {
  const lines = [...new Set(text.split("\n").map((l) => l.trim()).filter(Boolean))];
  const isLink = (l: string) => /^(https?:\/\/|www\.)\S+$/i.test(l);
  return {
    links: lines.filter(isLink).map((l) => (/^www\./i.test(l) ? `https://${l}` : l)),
    named: lines.filter((l) => !isLink(l)),
  };
}

/** allowPrivate is for tests only: a host must never be able to read the server's own network. */
export async function readLink(link: string, allowPrivate = false): Promise<{ name: string; text: string }> {
  let url = link;
  const fail = (why: string) => new AiError(`${link.slice(0, 120)}: ${why}`);
  try {
    for (let hop = 0; hop < 4; hop++) {
      const res = await safeFetch(url, {
        headers: { "user-agent": "Quizza source reader", accept: "text/html,text/plain,application/pdf;q=0.9,*/*;q=0.1" },
        maxBytes: MAX_PDF_BYTES,
        timeoutMs: 15_000,
        allowPrivate,
      });
      if (res.status >= 300 && res.status < 400 && res.location) {
        url = new URL(res.location, url).href;
        continue;
      }
      if (res.status !== 200) throw fail(`the site answered ${res.status}. Paste the text instead.`);
      const type = res.contentType.toLowerCase();
      const { host, pathname } = new URL(url);
      const name = (host.replace(/^www\./, "") + (pathname === "/" ? "" : pathname)).slice(0, 100);
      if (type.includes("application/pdf")) return { name, text: await pdfText(new Uint8Array(res.bytes)) };
      if (type && !/^(text\/|application\/xhtml)/.test(type)) throw fail("only web pages, text and PDF files can be read.");
      const text = /html/.test(type) || /^\s*<(!doctype|html)/i.test(res.text) ? htmlToText(res.text) : res.text.trim();
      if (text.length < 80) throw fail("no readable text there. It may need a sign-in. Paste the text instead.");
      return { name, text };
    }
    throw fail("too many redirects.");
  } catch (error) {
    if (error instanceof AiError) throw error.message.startsWith(link.slice(0, 120)) ? error : fail(error.message);
    if (error instanceof UnsafeUrlError) throw fail("that address is not allowed.");
    throw fail("could not be opened. Check the link or paste the text.");
  }
}
