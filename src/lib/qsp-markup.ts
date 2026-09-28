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

/** Preserve the executable payload, including quotes, spaces, and newlines. */
export function readQspExec(href: string | null | undefined): string | undefined {
  return /^exec:(.*)$/is.exec(href ?? "")?.[1];
}
