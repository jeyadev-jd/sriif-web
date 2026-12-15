// Links users can type: only http(s) URLs or paths on this site are ever rendered as clickable hrefs.
export function safeUrl(v: unknown, max = 500): string {
  const t = String(v ?? "").slice(0, max).trim();
  if (/^https?:\/\/[^\s<>"']+$/i.test(t)) return t;
  if (/^\/(?!\/)[^\s<>"']*$/.test(t)) return t;
  return "";
}
/** For href attributes: undefined when the link is not safe, so nothing clickable is rendered. */
export const safeHref = (v: unknown) => safeUrl(v) || undefined;
