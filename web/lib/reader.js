// Che do doc: trich noi dung chinh (Mozilla Readability) -> cac khoi JSON co cau truc.
// Client render bang React (KHONG dangerouslySetInnerHTML) -> khong the chen script / style.
import "server-only";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";

const MAX_BLOCKS = 500;
const MAX_TEXT = 4000;

const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();

function absUrl(href, base) {
  try {
    const u = new URL(href, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Doan van ban noi tuyen: [{ text, href?, b?, i?, code? }] */
function inline(node, base, marks = {}, out = []) {
  for (const child of node.childNodes || []) {
    if (child.nodeType === 3) {
      const text = child.textContent.replace(/\s+/g, " ");
      if (text) out.push({ text, ...marks });
      continue;
    }
    if (child.nodeType !== 1) continue;
    const tag = child.tagName.toLowerCase();
    if (tag === "br") {
      out.push({ text: "\n", ...marks });
    } else if (tag === "a") {
      const href = absUrl(child.getAttribute("href"), base);
      inline(child, base, href ? { ...marks, href } : marks, out);
    } else if (tag === "strong" || tag === "b") {
      inline(child, base, { ...marks, b: true }, out);
    } else if (tag === "em" || tag === "i") {
      inline(child, base, { ...marks, i: true }, out);
    } else if (tag === "code" || tag === "kbd" || tag === "samp") {
      inline(child, base, { ...marks, code: true }, out);
    } else if (tag !== "script" && tag !== "style" && tag !== "img" && tag !== "svg") {
      inline(child, base, marks, out);
    }
  }
  return out;
}

function compact(segments) {
  const out = [];
  let total = 0;
  for (const s of segments) {
    if (total > MAX_TEXT) break;
    total += s.text.length;
    const prev = out[out.length - 1];
    if (prev && prev.href === s.href && prev.b === s.b && prev.i === s.i && prev.code === s.code) prev.text += s.text;
    else out.push({ ...s });
  }
  if (out.length) {
    out[0].text = out[0].text.replace(/^\s+/, "");
    out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, "");
  }
  return out.filter((s) => s.text);
}

function imgSrc(el, base) {
  const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
  const fromSet = srcset.split(",").map((p) => p.trim().split(/\s+/)[0]).filter(Boolean).pop();
  return absUrl(el.getAttribute("src") || el.getAttribute("data-src") || fromSet, base);
}

function walk(node, base, blocks) {
  for (const el of node.children || []) {
    if (blocks.length >= MAX_BLOCKS) return;
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) {
      const text = clean(el.textContent);
      if (text) blocks.push({ t: "h", level: Number(tag[1]), text });
    } else if (tag === "p") {
      const segs = compact(inline(el, base));
      if (segs.length) blocks.push({ t: "p", segs });
      for (const img of el.querySelectorAll("img")) {
        const src = imgSrc(img, base);
        if (src) blocks.push({ t: "img", src, alt: clean(img.getAttribute("alt")) });
      }
    } else if (tag === "ul" || tag === "ol") {
      const items = [...el.children]
        .filter((li) => li.tagName.toLowerCase() === "li")
        .map((li) => compact(inline(li, base)))
        .filter((s) => s.length)
        .slice(0, 100);
      if (items.length) blocks.push({ t: "list", ordered: tag === "ol", items });
    } else if (tag === "pre") {
      const text = el.textContent.replace(/\s+$/, "");
      if (text) blocks.push({ t: "pre", text: text.slice(0, MAX_TEXT * 2) });
    } else if (tag === "blockquote") {
      const segs = compact(inline(el, base));
      if (segs.length) blocks.push({ t: "quote", segs });
    } else if (tag === "img") {
      const src = imgSrc(el, base);
      if (src) blocks.push({ t: "img", src, alt: clean(el.getAttribute("alt")) });
    } else if (tag === "figure") {
      const img = el.querySelector("img");
      const src = img && imgSrc(img, base);
      const caption = clean(el.querySelector("figcaption")?.textContent);
      if (src) blocks.push({ t: "img", src, alt: clean(img.getAttribute("alt")), caption });
    } else if (tag === "table") {
      const rows = [...el.querySelectorAll("tr")].slice(0, 60).map((tr) =>
        [...tr.children].slice(0, 8).map((td) => clean(td.textContent).slice(0, 200)));
      if (rows.length) blocks.push({ t: "table", rows });
    } else if (tag === "hr") {
      blocks.push({ t: "hr" });
    } else if (!["script", "style", "noscript", "iframe", "form", "button", "svg", "nav", "footer"].includes(tag)) {
      walk(el, base, blocks);
    }
  }
}

/** HTML -> { title, byline, siteName, excerpt, lang, blocks[] } */
export function extractArticle(html, url) {
  const { document } = parseHTML(html);
  const pageTitle = clean(document.querySelector("title")?.textContent);
  const lang = document.documentElement?.getAttribute("lang") || "";
  const article = new Readability(document, { charThreshold: 300, keepClasses: false }).parse();

  const blocks = [];
  if (article?.content) {
    const { document: doc } = parseHTML(`<!doctype html><html><body>${article.content}</body></html>`);
    walk(doc.body, url, blocks);
  }
  // Trang khong co bai viet (vd trang chu): lay cac lien ket noi bat de van dieu huong duoc
  if (blocks.length < 3) {
    const { document: raw } = parseHTML(html);
    const seen = new Set();
    const links = [];
    for (const a of raw.querySelectorAll("a[href]")) {
      const href = absUrl(a.getAttribute("href"), url);
      const text = clean(a.textContent);
      if (!href || text.length < 12 || seen.has(href)) continue;
      seen.add(href);
      links.push([{ text: text.slice(0, 160), href }]);
      if (links.length >= 60) break;
    }
    if (links.length) blocks.push({ t: "h", level: 2, text: "Liên kết trên trang" }, { t: "list", ordered: false, items: links });
  }

  return {
    title: clean(article?.title) || pageTitle || new URL(url).hostname,
    byline: clean(article?.byline),
    siteName: clean(article?.siteName) || new URL(url).hostname,
    excerpt: clean(article?.excerpt).slice(0, 400),
    lang,
    blocks,
  };
}

/** text/plain -> 1 khoi pre */
export function extractText(text, url) {
  return {
    title: new URL(url).pathname.split("/").pop() || new URL(url).hostname,
    byline: "",
    siteName: new URL(url).hostname,
    excerpt: "",
    lang: "",
    blocks: [{ t: "pre", text: text.slice(0, 200_000) }],
  };
}
