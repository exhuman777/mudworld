const KEY = "mudworld.token";

/**
 * Dashboard token. The server prints a link like http://localhost:3100/#token=...
 * Opening it stores the token in this browser and removes it from the address bar.
 * Without a stored token the dashboard asks for one once.
 */
export function getToken(): string {
  if (typeof window === "undefined") return "";
  const match = window.location.hash.match(/token=([^&]+)/);
  if (match) {
    localStorage.setItem(KEY, decodeURIComponent(match[1]));
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  let token = localStorage.getItem(KEY) ?? "";
  if (!token) {
    token = (window.prompt("MUDWORLD token (the server prints it at startup)") ?? "").trim();
    if (token) localStorage.setItem(KEY, token);
  }
  return token;
}

/** Drop a token the server rejected, so the next page load asks again. */
export function forgetToken(): void {
  if (typeof window !== "undefined") localStorage.removeItem(KEY);
}
