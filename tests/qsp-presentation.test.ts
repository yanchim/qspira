import assert from "node:assert/strict";
import test from "node:test";

import { Window } from "happy-dom";

import { qspPresentation } from "../src/components/qsp-markup/qsp-presentation.ts";
import { qspStyle } from "../src/components/qsp-markup/qsp-style.ts";
import { readQspPalette } from "../src/lib/qsp-palette.ts";

test("calendar windows preserve their gradient and orientation, and controls retain their hints", () => {
  const window = new Window();
  const node = window.document.createElement("div");
  node.title = "Arrival window";
  node.style.flexDirection = "column";
  node.style.backgroundImage =
    "repeating-linear-gradient(45deg, rgba(100,120,150,.9) 0px, rgba(100,120,150,.7) 10px)";
  const element = node as unknown as Element;
  assert.equal(qspPresentation(element).title, "Arrival window");
  assert.match(qspStyle(element).backgroundImage ?? "", /^repeating-linear-gradient/);
  assert.equal(qspStyle(element).flexDirection, "column");
  node.style.backgroundImage = 'url("external.jpg")';
  assert.equal(qspStyle(element).backgroundImage, undefined);
});

test("bold text and headings inherit authored warning and link colors", () => {
  const window = new Window();
  const document = new window.DOMParser().parseFromString(
    '<a href="exec:go"><b>Variable tracker</b><strong>Go Back</strong></a><font color="red"><b>Warning</b><h2>Warning title</h2></font>',
    "text/html",
  );
  for (const node of document.querySelectorAll("b, strong, h2")) {
    const props = qspPresentation(node as unknown as Element);
    // Typography must leave the cascade free to inherit the parent's color.
    assert.doesNotMatch(String(props.className), /text-foreground/);
    assert.equal((props.style as { color?: string }).color, undefined);
  }
  assert.equal(qspStyle(document.querySelector("font") as unknown as Element).color, "red");
});

test("identical QSP foreground and link colors keep different roles inside and outside links", () => {
  const window = new Window();
  const document = new window.DOMParser().parseFromString(
    '<span style="color: black">Body</span><a href="exec:go" style="color: black"><font color="black">Link</font></a><a href="exec:go" style="color: red">Danger</a>',
    "text/html",
  );
  const palette = readQspPalette({
    readVariable: () => 0,
    readVariableByKey: () => "",
  } as Parameters<typeof readQspPalette>[0]);
  assert.equal(
    qspStyle(document.querySelector("span") as unknown as Element, palette).color,
    "var(--foreground)",
  );
  for (const node of document.querySelectorAll('a[style="color: black"], font'))
    assert.equal(qspStyle(node as unknown as Element, palette).color, "var(--link)");
  assert.equal(
    qspStyle(document.querySelector('a[style="color: red"]') as unknown as Element, palette).color,
    "red",
  );
});

test("explicit labels keep their color on fixed surfaces and follow the palette on themed cells", () => {
  const window = new Window();
  const document = new window.DOMParser().parseFromString(
    '<a href="exec:toggle" style="background:#333333;color:white">Static</a>' +
      '<table bgcolor="#333333"><tr><td><font color="white">Fixed</font></td>' +
      '<td bgcolor="#ffffff"><font color="black">Themed</font></td></tr></table>',
    "text/html",
  );
  const palette = {
    backgrounds: { "#ffffff": "var(--background)" },
    foregrounds: { "#ffffff": "var(--foreground)", "#000000": "var(--foreground)" },
    linkColor: "#ffffff",
  };
  const style = qspStyle(document.querySelector("a") as unknown as Element, palette);
  assert.equal(style.color, "white");
  assert.equal(style.backgroundColor, "#333333");
  const [fixed, themed] = document.querySelectorAll("font");
  assert.equal(qspStyle(fixed as unknown as Element, palette).color, "white");
  assert.equal(qspStyle(themed as unknown as Element, palette).color, "var(--foreground)");
});
