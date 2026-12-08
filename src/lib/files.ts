// Uploaded files come back from the API as relative /uploads/... paths.
// Browsers need them resolved against the API's own origin (the app and the
// API can live on different hosts), so every module does the same thing.
// Absolute, data: and blob: URLs are left alone.
export const resolveFileUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  try {
    const base = import.meta.env.VITE_REACT_APP_BASE_URL as string | undefined;
    const origin = new URL(base ?? "/", window.location.origin).origin;
    return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
  } catch {
    return url;
  }
};
