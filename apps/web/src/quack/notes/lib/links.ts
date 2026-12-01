// Adapted from Alek Notes, src/lib/links.ts
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// Alek Notes writes Italian sentences here ("Post di @x su X"); generated HTML cannot be
// translated at render time, so social links keep only the handle.
const SOCIAL: readonly RegExp[] = [
  /^(?:x|twitter)\.com\/([^/]+)\/status\//,
  /^threads\.(?:net|com)\/@?([^/]+)\/post\//,
  /^(?:x\.com|twitter\.com|instagram\.com|threads\.net)\/@?([^/]+)$/,
];

/** A readable title without network calls: the last useful path segment, or the handle. */
export function humanTitleFromUrl(url: string): string {
  const host = hostOf(url);
  if (!host) return url;
  const path = new URL(url).pathname.replace(/\/+$/, "");
  for (const re of SOCIAL) {
    const match = re.exec(`${host}${path}`);
    if (match) return `@${match[1]}`;
  }
  const segment = path
    .split("/")
    .filter(Boolean)
    .toReversed()
    .find((part) => /[a-z]{3,}/i.test(part));
  if (!segment) return host;
  const words = decodeURIComponent(segment)
    .replace(/\.(html?|php|aspx?)$/i, "")
    .replace(/^\d+[-_]/, "")
    .replace(/[-_+]+/g, " ")
    .trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : host;
}
