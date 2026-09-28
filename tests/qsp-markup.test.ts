import assert from "node:assert/strict";
import test from "node:test";

import { normalizeQspHtml, normalizeQspText, readQspExec } from "../src/lib/qsp-markup.ts";

test("preserves QSP output boundaries, blank lines, and inline spacing", () => {
  const fragments = ["Before ", "link", "\r\n\r\n\r\n", "  Next\tline\rEnd\r\n"];
  assert.equal(fragments.map(normalizeQspText).join(""), "Before link\n\n\n  Next\tline\nEnd\n");
});

test("keeps compound exec payloads intact for every link renderer", () => {
  const code = " mc_inventory['cosmetics'] += 5 & gt 'brothel', $loc_arg\n";
  for (const scheme of ["exec:", "EXEC:", "Exec:"]) {
    assert.equal(readQspExec(scheme + code), code);
  }
  for (const href of [undefined, null, "", "https://example.com", "javascript:alert(1)"]) {
    assert.equal(readQspExec(href), undefined);
  }
});

test("repairs escaped href quotes without altering surrounding story text", () => {
  const html = String.raw`Before <a href="exec:msg \"Hello\"">link</a>` + "\r\n  After";
  assert.equal(
    normalizeQspHtml(html),
    'Before <a href="exec:msg &quot;Hello&quot;">link</a>\r\n  After',
  );
  const standard = `<a href="exec:mc_inventory['razor'] += 5 & gt 'room'">razor</a>`;
  assert.equal(normalizeQspHtml(standard), standard);
});
