import { useState } from "react";
import { LOGO_DATA } from "./logo-data";

/**
 * Logo with a fallback chain: bundled SVG -> logo API by domain -> generated initials.
 * Failed domains are remembered on this device so a broken logo is never re-requested.
 */
const FAILED_KEY = "ledgerly.logo.failed";
const failed = new Set<string>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(FAILED_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  })(),
);
function markFailed(domain: string) {
  failed.add(domain);
  try {
    localStorage.setItem(FAILED_KEY, JSON.stringify([...failed].slice(-200)));
  } catch {
    /* storage full or blocked: the fallback still works, it just retries next visit */
  }
}

const logoApi = (domain: string) => `https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${encodeURIComponent(domain)}&size=128`;

function hueOf(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Black or white glyph, whichever reads on the brand color. */
function glyphOn(hex: string) {
  const n = parseInt(hex, 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.65 ? "#111111" : "#ffffff";
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "?") + (words.length > 1 ? words[1]![0]! : "")).toUpperCase();
}

export function ServiceLogo({ name, logoKey, domain, size = 40 }: { name: string; logoKey?: string | null; domain?: string | null; size?: number }) {
  const [, rerender] = useState(0);
  const bundled = logoKey ? LOGO_DATA[logoKey] : undefined;
  const style = { "--size": `${size}px` } as React.CSSProperties;

  if (bundled) {
    return (
      <span className="svc-logo" style={{ ...style, background: `#${bundled.h}` }} aria-hidden>
        <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill={glyphOn(bundled.h)}><path d={bundled.p} /></svg>
      </span>
    );
  }

  if (domain && !failed.has(domain)) {
    return (
      <span className="svc-logo svc-logo-img" style={style} aria-hidden>
        <img
          src={logoApi(domain)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            // The API can answer with a tiny generic icon; treat that as "no logo".
            if (e.currentTarget.naturalWidth < 32) {
              markFailed(domain);
              rerender((n) => n + 1);
            }
          }}
          onError={() => {
            markFailed(domain);
            rerender((n) => n + 1);
          }}
        />
      </span>
    );
  }

  return (
    <span className="svc-logo" style={{ ...style, background: `hsl(${hueOf(name)} 48% 36%)`, color: "#fff" }} aria-hidden>
      {initials(name)}
    </span>
  );
}
