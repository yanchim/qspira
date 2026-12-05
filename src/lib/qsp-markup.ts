/** Normalize line endings without removing game-authored whitespace. */
export function normalizeQspText(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export function normalizeQspHtml(html: string): string {
  // Some games escape quotes as \" inside HTML attributes, which HTML does not recognize.
  return html.replace(/\bhref="(?:\\.|[^"\\])*"/gi, (attribute) =>
    attribute.replace(/\\"/g, "&quot;"),
  );
}

type ParsedMarkup = { body: HTMLElement; images: string[] };
const recentMarkup = new Map<string, ParsedMarkup>();

/** Resource discovery and rendering share a small cache of read-only DOM trees. */
export function parseQspMarkup(html: string): ParsedMarkup {
  const cached = recentMarkup.get(html);
  if (cached) {
    recentMarkup.delete(html);
    recentMarkup.set(html, cached);
    return cached;
  }
  const { body } = new DOMParser().parseFromString(normalizeQspHtml(html), "text/html");
  const images = Array.from(body.querySelectorAll("img[src]"), (node) => node.getAttribute("src")!);
  const parsed = { body, images };
  if (recentMarkup.size === 8) {
    const oldest = recentMarkup.keys().next();
    if (!oldest.done) recentMarkup.delete(oldest.value);
  }
  recentMarkup.set(html, parsed);
  return parsed;
}

/** Preserve the executable payload, including quotes, spaces, and newlines. */
export function readQspExec(href: string | null | undefined): string | undefined {
  return /^exec:(.*)$/is.exec(href ?? "")?.[1];
}
