import assert from "node:assert/strict";
import test from "node:test";

import { externalUrl } from "../src/shared/external-url.ts";

test("preserves Girl Life web links and their query strings", () => {
  for (const url of [
    "https://sites.google.com/view/girllifewiki/home",
    "https://tfgames.site/phpbb3/viewtopic.php?f=70&t=11793",
  ])
    assert.equal(externalUrl(url), url);
  assert.equal(externalUrl("HTTPS://EXAMPLE.COM"), "https://example.com/");
});

test("does not send commands, local files, or custom protocols to the shell", () => {
  for (const url of [
    "exec:gt 'mirror'",
    "javascript:alert(1)",
    "data:text/html,test",
    "file:///etc/passwd",
    "qsp-resource://file/test",
    "mailto:test@example.com",
    "//example.com",
    "https://user:secret@example.com",
    null,
    1,
    {},
  ])
    assert.equal(externalUrl(url), undefined);
});
