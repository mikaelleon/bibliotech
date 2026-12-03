import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { sanitizeChapterHtml } from "./epub-sanitize.ts";

const ALLOWED_ATTRIBUTES = new Set(["href", "target", "rel", "src", "alt", "title", "id", "lang", "dir", "colspan", "rowspan", "width", "height", "start"]);

/** Every tag in the output must be one the sanitizer builds: quoted, allowlisted attributes only. */
function assertInert(output: string) {
  assert.doesNotMatch(output, /<(script|style|svg|math|iframe|object|embed|form|input|button|meta|link|base|template|noscript)\b/i);
  for (const tag of output.match(/<[^>]*>/g) ?? []) {
    assert.match(tag, /^<\/?[a-z][a-z0-9]*( [a-z]+="[^"<>]*")*>$/, `unexpected tag shape: ${tag}`);
    for (const [, name, value] of tag.matchAll(/ ([a-z]+)="([^"]*)"/g)) {
      assert.ok(ALLOWED_ATTRIBUTES.has(name), `attribute not allowed: ${tag}`);
      if (name === "href") assert.match(value, /^(#|https?:\/\/)/i, `unsafe href: ${tag}`);
      if (name === "src") assert.match(value, /^data:image\/(png|jpeg|gif|webp);base64,/, `unsafe src: ${tag}`);
    }
  }
}

const ATTACKS = [
  "<script>alert(1)</script>",
  "<script >alert(1)</script >",
  "<SCRIPT SRC=//evil.test/x.js></SCRIPT>",
  "<scr<script></script>ipt>alert(1)</script>",
  "<script>alert(1)",
  "<img src=x onerror=alert(1)>",
  "<img src=\"x\" OnError=\"alert(1)\"/>",
  "<p onclick=\"alert(1)\">x</p>",
  "<p/onmouseover=alert(1)>x</p>",
  "<div title=\">\" onclick=\"alert(1)\">x</div>",
  "<svg onload=alert(1)>",
  "<svg><a xlink:href=\"javascript:alert(1)\"><text>x</text></a></svg>",
  "<math><mtext><img src=x onerror=alert(1)></mtext></math>",
  "<a href=\"javascript:alert(1)\">x</a>",
  "<a href=\"JaVaScRiPt:alert(1)\">x</a>",
  "<a href=\"java&#10;script:alert(1)\">x</a>",
  "<a href=\"&#106;avascript:alert(1)\">x</a>",
  "<a href=\"&#x6A;avascript&colon;alert(1)\">x</a>",
  "<a href=\" \tjavascript:alert(1)\">x</a>",
  "<a href=\"data:text/html,<script>alert(1)</script>\">x</a>",
  "<a href=\"vbscript:msgbox(1)\">x</a>",
  "<img src=\"data:image/svg+xml;base64,PHN2Zz4=\">",
  "<img src=\"https://tracker.test/pixel.gif\">",
  "<iframe srcdoc=\"<script>alert(1)</script>\"></iframe>",
  "<object data=\"javascript:alert(1)\"></object>",
  "<embed src=\"javascript:alert(1)\">",
  "<form action=\"https://evil.test\"><input name=password><button>Log in</button></form>",
  "<meta http-equiv=\"refresh\" content=\"0;url=https://evil.test\">",
  "<base href=\"https://evil.test/\">",
  "<link rel=stylesheet href=https://evil.test/x.css>",
  "<style>body{display:none}</style>",
  "<div style=\"position:fixed;inset:0\" class=\"fixed inset-0\">overlay</div>",
  "<!--><img src=x onerror=alert(1)>-->",
  "<![CDATA[<img src=x onerror=alert(1)>]]>",
  "<noscript><p title=\"</noscript><img src=x onerror=alert(1)>\">",
  "<img src=x onerror=alert(1)//",
  "<p title='a\"><img src=x onerror=alert(1)>'>x</p>",
  "<xmp><img src=x onerror=alert(1)></xmp>",
];

describe("sanitizeChapterHtml blocks script and markup injection", () => {
  for (const attack of ATTACKS) {
    it(JSON.stringify(attack), () => {
      const output = sanitizeChapterHtml(`<html><body>${attack}</body></html>`);
      assertInert(output);
    });
  }

  it("stays inert for random combinations of markup fragments", () => {
    const parts = ["<", ">", "</", "/", "\"", "'", "=", " ", "!--", "-->", "script", "img", "a", "p", "svg", "href", "onerror", "javascript:", "&#", "x", ";", "<body>", "</body>", "![CDATA[", "?"];
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647);
    for (let run = 0; run < 20_000; run += 1) {
      let input = "";
      for (let n = next() % 30; n >= 0; n -= 1) input += parts[next() % parts.length];
      assertInert(sanitizeChapterHtml(input));
    }
  });
});

describe("sanitizeChapterHtml keeps book content", () => {
  it("keeps headings, emphasis, lists and tables", () => {
    const input = "<h2>One</h2><p>It <em>was</em> a <strong>day</strong>.<br/></p><ul><li>a</li></ul><table><tr><td colspan=\"2\">b</td></tr></table>";
    assert.equal(
      sanitizeChapterHtml(input),
      "<h2>One</h2><p>It <em>was</em> a <strong>day</strong>.<br></p><ul><li>a</li></ul><table><tr><td colspan=\"2\">b</td></tr></table>",
    );
  });

  it("renders only the body of an XHTML chapter file", () => {
    const input = "<?xml version=\"1.0\"?><!DOCTYPE html><html><head><title>T</title><style>p{}</style></head><body><p>Text</p></body></html>";
    assert.equal(sanitizeChapterHtml(input), "<p>Text</p>");
  });

  it("keeps entities and escapes stray angle brackets", () => {
    assert.equal(sanitizeChapterHtml("<p>Tom &amp; Jerry &#8212; 1 < 2 > 0 & done</p>"), "<p>Tom &amp; Jerry &#8212; 1 &lt; 2 &gt; 0 &amp; done</p>");
  });

  it("does not swallow the page after a self-closed dropped tag", () => {
    assert.equal(sanitizeChapterHtml("<script/><title /><p>Still here</p>"), "<p>Still here</p>");
  });

  it("balances tags so a chapter cannot close the reader around it", () => {
    assert.equal(sanitizeChapterHtml("</article></main><div><p>x"), "<div><p>x</p></div>");
    assert.equal(sanitizeChapterHtml("<div/>after"), "<div></div>after");
  });

  it("keeps safe links, opening external ones apart from the app", () => {
    assert.equal(
      sanitizeChapterHtml("<a href=\"https://www.gutenberg.org/?a=1&amp;b=2\">g</a>"),
      "<a href=\"https://www.gutenberg.org/?a=1&amp;b=2\" target=\"_blank\" rel=\"noopener noreferrer\">g</a>",
    );
    assert.equal(sanitizeChapterHtml("<a href=\"#note1\">1</a><p id=\"note1\">n</p>"), "<a href=\"#epub-note1\">1</a><p id=\"epub-note1\">n</p>");
  });

  it("drops relative links and keeps inline raster images", () => {
    assert.equal(sanitizeChapterHtml("<a href=\"ch2.xhtml\">next</a>"), "<a>next</a>");
    assert.equal(sanitizeChapterHtml("<img src=\"data:image/png;base64,iVBORw0=\" alt=\"Map\"/>"), "<img src=\"data:image/png;base64,iVBORw0=\" alt=\"Map\">");
    assert.equal(sanitizeChapterHtml("<img src=\"images/map.png\" alt=\"Map\"/>"), "Map");
  });
});
