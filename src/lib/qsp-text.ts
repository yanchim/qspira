export function plainText(html: string): string {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  for (const br of body.querySelectorAll("br")) br.replaceWith("\n");
  return body.textContent ?? "";
}
