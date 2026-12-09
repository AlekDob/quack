// Ported from Alek Notes (src/lib/preview.ts, api/_preview.ts): the thumbnail of a link memory is the
// image the page declares for previews (og:image), else its site icon. The server fetches the page
// once, when the memory is saved, and keeps it as `image:` in the note.
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

const TIMEOUT_MS = 4000;
const MAX_HTML = 500_000;
const META_KEYS = ["og:image", "og:image:url", "twitter:image", "twitter:image:src"];
const ICON_RELS = ["apple-touch-icon", "icon", "shortcut icon"];
const ATTR_RE = /([a-z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** Attributes of every <meta> or <link> tag in the page head, keys in lower case. */
function headTags(html: string, name: "meta" | "link") {
  const head = html.slice(0, 300_000);
  return [...head.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map(([tag]) =>
    Object.fromEntries(
      [...tag.matchAll(ATTR_RE)].map((m) => [m[1]!.toLowerCase(), m[3] ?? m[4] ?? m[5] ?? ""]),
    ),
  ) as ReadonlyArray<Record<string, string | undefined>>;
}

function absolute(src: string | undefined, base: string): string | null {
  if (!src) return null;
  try {
    const url = new URL(src.replace(/&amp;/g, "&"), base);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** Absolute http(s) URL of the page's preview image, else of its icon, or null. */
export function findPreviewImage(html: string, pageUrl: string): string | null {
  const meta = headTags(html, "meta");
  const og = META_KEYS.map(
    (key) => meta.find((m) => (m.property ?? m.name)?.toLowerCase() === key)?.content,
  ).find(Boolean);
  const links = headTags(html, "link");
  const icon = ICON_RELS.map((rel) => links.find((l) => l.rel?.toLowerCase() === rel)?.href).find(
    Boolean,
  );
  return absolute(og ?? icon, pageUrl);
}

/** Only public web pages: the server fetches them, so no localhost or private addresses. */
export function isPublicUrl(raw: string): boolean {
  try {
    const { protocol, hostname } = new URL(raw);
    if (!/^https?:$/.test(protocol)) return false;
    return !/^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(
      hostname,
    );
  } catch {
    return false;
  }
}

const pageRequest = (url: string) =>
  HttpClientRequest.get(url).pipe(
    HttpClientRequest.setHeaders({
      "user-agent": "Mozilla/5.0 (compatible; QuackBrain/1.0)",
      accept: "text/html",
    }),
  );

// shortcut: checks the hostname, not where DNS points it; resolve and check the IP if that matters.
const fetchPreview = Effect.fn("LinkPreview.fetch")(function* (url: string) {
  const http = yield* HttpClient.HttpClient;
  let current = url;
  // Redirects by hand, so every hop is checked against private addresses.
  for (let hop = 0; hop < 4; hop++) {
    if (!isPublicUrl(current)) return null;
    const res = yield* http.execute(pageRequest(current));
    const next = res.headers["location"];
    if (res.status >= 300 && res.status < 400 && next) {
      current = new URL(next, current).href;
      continue;
    }
    const html = /html/i.test(res.headers["content-type"] ?? "");
    if (res.status >= 300 || !html) return null;
    return findPreviewImage((yield* res.text).slice(0, MAX_HTML), current);
  }
  return null;
});

/** The preview image of a public page, or null; never fails. Tests swap it to stay offline. */
export class LinkPreview extends Context.Reference<{
  readonly image: (url: string) => Effect.Effect<string | null>;
}>("quack/LinkPreview", {
  defaultValue: () => ({
    image: (url) =>
      fetchPreview(url).pipe(
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
        Effect.provide(FetchHttpClient.layer),
        Effect.timeout(TIMEOUT_MS),
        Effect.orElseSucceed(() => null),
      ),
  }),
}) {}
