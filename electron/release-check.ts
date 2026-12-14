const latestRelease = "https://api.github.com/repos/yanchim/qspira/releases/latest";
const stableVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

// The release workflow requires tags of the form v<package.json version>.
export async function checkForUpdate(
  current: string,
  request: (url: string, options: RequestInit) => Promise<Response>,
): Promise<string | null> {
  if (!stableVersion.test(current)) return null;
  try {
    const response = await request(latestRelease, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "Qspira" },
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const { tag_name: tag, draft, prerelease } = await response.json();
    if (draft !== false || prerelease !== false || typeof tag !== "string" || !tag.startsWith("v"))
      return null;
    const version = tag.slice(1);
    return stableVersion.test(version) &&
      version.localeCompare(current, "en", { numeric: true }) > 0
      ? tag
      : null;
  } catch {
    // An offline player should not see errors from a background check.
    return null;
  }
}
