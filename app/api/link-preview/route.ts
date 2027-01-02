import { NextRequest, NextResponse } from "next/server";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { currentUser } from "@/lib/current-user";

const MAX_BYTES = 512 * 1024;
const MAX_REDIRECTS = 3;

/** True for loopback, private, link-local and other non-public addresses. */
function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

async function assertPublicUrl(u: URL) {
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("bad protocol");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.length === 0 || addrs.some((a) => isPrivateIp(a.address))) throw new Error("blocked host");
}

/** fetch() that re-validates every redirect hop so a public URL can't bounce to an internal one. */
async function safeFetch(url: string): Promise<Response> {
  let current = new URL(url);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AI-Notebook-Bot/1.0)", Accept: "text/html,image/*,*/*;q=0.5" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current);
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.length;
  }
  void reader.cancel().catch(() => {});
  return Buffer.concat(chunks).toString("utf8");
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg)(\?|#|$)/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const url = req.nextUrl.searchParams.get("url");
  if (!url) return NextResponse.json({ message: "url param required" }, { status: 400 });

  let parsed: URL;
  try {
    parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("bad protocol");
  } catch {
    return NextResponse.json({ message: "Invalid URL" }, { status: 400 });
  }

  const host = parsed.hostname.replace(/^www\./, "");
  const favicon = `https://www.google.com/s2/favicons?domain=${parsed.hostname}&sz=32`;

  // ── Known video hosts (no server-side fetch needed) ──
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be") {
    let v: string | null = null;
    if (host === "youtu.be") v = parsed.pathname.slice(1);
    else if (parsed.pathname === "/watch") v = parsed.searchParams.get("v");
    else {
      const m = parsed.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/);
      v = m?.[1] ?? null;
    }
    if (v && /^[\w-]{6,20}$/.test(v)) {
      return NextResponse.json({
        type: "video", url, title: "YouTube video", siteName: "YouTube", favicon,
        embedUrl: `https://www.youtube.com/embed/${v}`,
        thumbnail: `https://img.youtube.com/vi/${v}/hqdefault.jpg`,
      });
    }
  }
  if (host === "vimeo.com") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    if (id && /^\d+$/.test(id)) {
      return NextResponse.json({
        type: "video", url, title: "Vimeo video", siteName: "Vimeo", favicon,
        embedUrl: `https://player.vimeo.com/video/${id}`, thumbnail: null,
      });
    }
  }

  // ── Direct media links (decided by extension, no fetch needed) ──
  if (IMAGE_EXT.test(parsed.pathname)) {
    return NextResponse.json({ type: "image", url, title: parsed.pathname.split("/").pop(), image: url, siteName: parsed.hostname, favicon });
  }
  if (VIDEO_EXT.test(parsed.pathname)) {
    return NextResponse.json({ type: "video-file", url, title: parsed.pathname.split("/").pop(), videoUrl: url, siteName: parsed.hostname, favicon });
  }

  // ── Generic page: scrape Open Graph tags ──
  const fallback = { type: "link", url, title: parsed.hostname, description: null, image: null, siteName: parsed.hostname, favicon };
  try {
    const res = await safeFetch(url);
    if (!res.ok) return NextResponse.json(fallback);

    const ct = res.headers.get("content-type") ?? "";
    if (ct.startsWith("image/")) {
      void res.body?.cancel().catch(() => {});
      return NextResponse.json({ ...fallback, type: "image", image: url });
    }
    if (ct.startsWith("video/")) {
      void res.body?.cancel().catch(() => {});
      return NextResponse.json({ ...fallback, type: "video-file", videoUrl: url });
    }

    const html = await readCapped(res);
    const tag = (attr: "property" | "name", prop: string) => {
      const a = html.match(new RegExp(`<meta[^>]+${attr}=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"));
      const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*${attr}=["']${prop}["']`, "i"));
      const v = a?.[1] ?? b?.[1];
      return v ? decode(v) : null;
    };
    const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
    const rawImage = tag("property", "og:image") ?? tag("name", "twitter:image");
    let image: string | null = null;
    if (rawImage) {
      try { image = new URL(rawImage, res.url || url).href; } catch { image = null; }
    }

    return NextResponse.json({
      type: "link",
      url,
      title: tag("property", "og:title") ?? (titleMatch ? decode(titleMatch[1].trim()) : parsed.hostname),
      description: tag("property", "og:description") ?? tag("name", "description"),
      image,
      siteName: tag("property", "og:site_name") ?? parsed.hostname,
      favicon,
    });
  } catch {
    return NextResponse.json(fallback);
  }
}
