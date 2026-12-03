/**
 * Turns the HTML of an EPUB chapter into markup that is safe to render on the app's origin.
 *
 * Nothing from the file is passed through. The output is rebuilt: allowlisted tags are written
 * again from scratch with allowlisted, re-escaped attributes, and all other text is escaped.
 * Anything this does not recognize therefore ends up as text or disappears.
 *
 * No `style`, `class`, SVG or MathML: book markup must not restyle or cover the app, and foreign
 * content is parsed by different rules.
 */

const ALLOWED_TAGS = new Set(
  (
    "a abbr address article aside b bdi bdo big blockquote br caption center cite code col colgroup " +
    "dd del dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li " +
    "main mark nav ol p pre q rp rt ruby s samp section small span strong sub sup table tbody td " +
    "tfoot th thead time tr tt u ul var wbr"
  ).split(" "),
);

const VOID_TAGS = new Set(["br", "col", "hr", "img", "wbr"]);

/** Dropped together with everything inside them. Other unknown tags are dropped, their text kept. */
const DROPPED_WITH_CONTENT = new Set(
  "head iframe math noembed noframes noscript object script select style svg template textarea title xmp".split(" "),
);

/** Their content is raw text in HTML, so only the matching end tag closes them. */
const RAW_TEXT = new Set("iframe noembed noframes noscript script style textarea title xmp".split(" "));

const GLOBAL_ATTRIBUTES = new Set(["title", "id", "lang", "dir"]);
const TAG_ATTRIBUTES: Record<string, string[]> = {
  a: ["href"],
  col: ["width"],
  img: ["src", "alt", "width", "height"],
  ol: ["start"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan"],
};
const NUMERIC_ATTRIBUTES = new Set(["colspan", "rowspan", "width", "height", "start"]);

/** Keeps a book's ids from colliding with, or shadowing, ids the app uses. */
const ID_PREFIX = "epub-";

const TAG = /<(\/?)([A-Za-z][A-Za-z0-9:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/y;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>`]+)))?/g;

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return NAMED_ENTITIES[name] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function escapeText(value: string): string {
  return value
    .replace(/&(?!(?:#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);)/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The value to write for an attribute, or null to leave it out. `value` is already decoded. */
function safeValue(name: string, value: string): string | null {
  if (name === "href") {
    const url = value.trim();
    if (url.startsWith("#")) return `#${ID_PREFIX}${url.slice(1)}`;
    return /^https?:\/\//i.test(url) ? url : null;
  }
  // Inline raster images only. A remote image would tell its host who is reading.
  if (name === "src") return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(value) ? value : null;
  if (name === "id") return `${ID_PREFIX}${value}`;
  if (name === "dir") return /^(ltr|rtl|auto)$/i.test(value) ? value : null;
  if (NUMERIC_ATTRIBUTES.has(name)) return /^\d{1,4}%?$/.test(value) ? value : null;
  return value;
}

function readAttributes(tag: string, source: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const match of source.matchAll(ATTRIBUTE)) {
    const name = match[1].toLowerCase();
    if (result.has(name)) continue;
    if (!GLOBAL_ATTRIBUTES.has(name) && !TAG_ATTRIBUTES[tag]?.includes(name)) continue;
    const value = safeValue(name, decodeEntities(match[2] ?? match[3] ?? match[4] ?? ""));
    if (value !== null) result.set(name, value);
  }
  return result;
}

function openTag(tag: string, attributes: Map<string, string>): string {
  let out = `<${tag}`;
  for (const [name, value] of attributes) out += ` ${name}="${escapeAttribute(value)}"`;
  const href = attributes.get("href");
  if (href && !href.startsWith("#")) out += ' target="_blank" rel="noopener noreferrer"';
  return `${out}>`;
}

export function sanitizeChapterHtml(html: string): string {
  // A chapter is a whole XHTML document. Only its body belongs on the page.
  const bodyStart = html.search(/<body[\s/>]/i);
  const source = bodyStart >= 0 ? html.slice(bodyStart) : html;

  let out = "";
  const open: string[] = [];
  /** Set while inside an element that is dropped with its content. */
  let skipping: { tag: string; depth: number } | null = null;
  let position = 0;

  const text = (value: string) => {
    if (!skipping) out += escapeText(value);
  };

  while (position < source.length) {
    const start = source.indexOf("<", position);
    if (start < 0) {
      text(source.slice(position));
      break;
    }
    text(source.slice(position, start));

    // Comments, CDATA, doctype and processing instructions are dropped whole.
    const closer = source.startsWith("<!--", start) ? "-->" : source.startsWith("<![CDATA[", start) ? "]]>" : null;
    if (closer || source[start + 1] === "!" || source[start + 1] === "?") {
      const end = source.indexOf(closer ?? ">", start + 2);
      position = end < 0 ? source.length : end + (closer ?? ">").length;
      continue;
    }

    TAG.lastIndex = start;
    const match = TAG.exec(source);
    if (!match) {
      text("<");
      position = start + 1;
      continue;
    }
    position = TAG.lastIndex;
    const closing = match[1] === "/";
    const tag = match[2].toLowerCase();
    const selfClosing = match[3].trimEnd().endsWith("/");

    if (skipping) {
      if (tag !== skipping.tag) continue;
      if (closing) skipping.depth -= 1;
      else if (!selfClosing && !RAW_TEXT.has(tag)) skipping.depth += 1;
      if (skipping.depth === 0) skipping = null;
      continue;
    }

    if (DROPPED_WITH_CONTENT.has(tag)) {
      if (!closing && !selfClosing) skipping = { tag, depth: 1 };
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (closing) {
      const index = open.lastIndexOf(tag);
      if (index < 0) continue;
      while (open.length > index) out += `</${open.pop()}>`;
      continue;
    }

    const attributes = readAttributes(tag, match[3]);
    // An image that cannot be shown is replaced by its description.
    if (tag === "img" && !attributes.has("src")) {
      out += escapeText(attributes.get("alt") ?? "");
      continue;
    }
    out += openTag(tag, attributes);
    if (VOID_TAGS.has(tag)) continue;
    if (selfClosing) out += `</${tag}>`;
    else open.push(tag);
  }

  while (open.length > 0) out += `</${open.pop()}>`;
  return out;
}
