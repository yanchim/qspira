/** Match game paths against a selected resource root on either platform. */
export function resourcePath(path: string, directory = ""): string {
  if (!path) return "";
  const relative = path.replaceAll("\\", "/");
  const parts = directory && !relative.startsWith("/") ? directory.split("/") : [];
  for (const part of relative.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      // A game cannot address files above the selected resource directory.
      if (!parts.length) return "";
      parts.pop();
    } else parts.push(part);
  }
  return parts.join("/").toLowerCase();
}
