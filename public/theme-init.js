{
  let theme = "system";
  try {
    theme = localStorage.getItem("qspira-theme") || "system";
  } catch {
    // Storage can be unavailable in a restricted webview.
  }
  const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.classList.toggle(
    "dark",
    theme === "dark" || (theme !== "light" && prefersDark),
  );
}
