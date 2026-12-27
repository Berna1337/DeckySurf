import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const script = readFileSync(
  new URL("../deckysurf/page.js", import.meta.url),
  "utf8",
);
function page(host) {
  const { window } = new JSDOM("<input>", {
    runScripts: "outside-only",
    url: "https://" + host,
  });
  window.requestAnimationFrame = (fn) => fn();
  window.cancelAnimationFrame = () => {};
  window.CSSStyleSheet = class {
    replaceSync(source) {
      this.source = source;
    }
  };
  window.document.adoptedStyleSheets = [];
  const install = (enabled) =>
    window.eval(script.replace("FIT_VIDEO", String(enabled)));
  install(true);
  return { window, install, doc: window.document };
}
test("only supported video domains receive small-screen rules and disabling cleans up", () => {
  for (const [site, pattern] of [
    ["www.youtube.com", /ytp-fullscreen/],
    ["m.twitch.tv", /consent-banner/],
    ["youtube.com.example.org", null],
    ["web.stremio.com", null],
  ]) {
    const { window, install, doc } = page(site);
    install(true);
    assert.equal(doc.adoptedStyleSheets.length, pattern ? 1 : 0);
    if (pattern) assert.match(doc.adoptedStyleSheets[0].source, pattern);
    install(false);
    assert.equal(doc.adoptedStyleSheets.length, 0);
    window.close();
  }
});
test("only an offscreen field scrolls on resize and the selection survives", () => {
  const { window, doc } = page("example.org");
  const input = doc.querySelector("input");
  input.value = "hello";
  input.focus();
  input.setSelectionRange(2, 4);
  let count = 0;
  input.scrollIntoView = () => count++;
  window.dispatchEvent(new window.Event("resize"));
  assert.equal(count, 0);
  input.getBoundingClientRect = () => ({ bottom: window.innerHeight + 1 });
  window.dispatchEvent(new window.Event("resize"));
  assert.equal(count, 1);
  assert.equal(doc.activeElement, input);
  assert.equal(input.selectionStart, 2);
  assert.equal(input.selectionEnd, 4);
  window.close();
});
