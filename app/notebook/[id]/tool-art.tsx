/**
 * Physical-object illustrations for the tool tray.
 * All art is drawn tip-up in a 40 x 124 box. Gradients give each barrel a
 * cylindrical shading; pen / pencil / highlighter recolour from `color`.
 */

export type ArtTool = "pen" | "pencil" | "highlighter" | "eraser" | "lasso";

/** Mix a #rrggbb colour toward black (amt < 0) or white (amt > 0). */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const target = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const mix = (c: number) => Math.round((target - c) * p + c);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

function Barrel({ id, color }: { id: string; color: string }) {
  return (
    <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stopColor={shade(color, -0.4)} />
      <stop offset="0.28" stopColor={shade(color, 0.32)} />
      <stop offset="0.55" stopColor={color} />
      <stop offset="1" stopColor={shade(color, -0.5)} />
    </linearGradient>
  );
}

function Metal({ id }: { id: string }) {
  return (
    <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stopColor="#6b7280" />
      <stop offset="0.3" stopColor="#f9fafb" />
      <stop offset="0.6" stopColor="#cbd5e1" />
      <stop offset="1" stopColor="#475569" />
    </linearGradient>
  );
}

function Pen({ color }: { color: string }) {
  return (
    <>
      <defs>
        <Barrel id="art-pen-barrel" color={color} />
        <Metal id="art-pen-metal" />
      </defs>
      <path d="M20 3 L25.5 30 H14.5 Z" fill="url(#art-pen-metal)" />
      <circle cx="20" cy="4.6" r="2.1" fill={color} />
      <rect x="14" y="30" width="12" height="6" rx="1.2" fill="url(#art-pen-metal)" />
      <rect x="12" y="36" width="16" height="72" rx="5" fill="url(#art-pen-barrel)" />
      {[40, 45, 50].map((y) => (
        <rect key={y} x="12" y={y} width="16" height="1.8" fill="#000" opacity="0.22" />
      ))}
      <rect x="27" y="58" width="2.8" height="36" rx="1.4" fill="url(#art-pen-metal)" />
      <rect x="13" y="106" width="14" height="7" rx="3" fill="url(#art-pen-metal)" />
      <rect x="15" y="38" width="2.4" height="66" rx="1.2" fill="#fff" opacity="0.35" />
    </>
  );
}

function Pencil({ color }: { color: string }) {
  return (
    <>
      <defs>
        <linearGradient id="art-pencil-wood" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#c28a4e" />
          <stop offset="0.4" stopColor="#f6dcae" />
          <stop offset="1" stopColor="#b9803f" />
        </linearGradient>
        <Metal id="art-pencil-metal" />
        <linearGradient id="art-pencil-rubber" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#be185d" />
          <stop offset="0.35" stopColor="#f9a8d4" />
          <stop offset="1" stopColor="#be185d" />
        </linearGradient>
      </defs>
      <path d="M16.6 17 L20 4 L23.4 17 Z" fill={color} />
      <path d="M16.6 17 H23.4 L28 36 H12 Z" fill="url(#art-pencil-wood)" />
      <rect x="12" y="36" width="5" height="62" fill={shade(color, -0.3)} />
      <rect x="17" y="36" width="6" height="62" fill={color} />
      <rect x="23" y="36" width="5" height="62" fill={shade(color, -0.5)} />
      <rect x="12" y="44" width="16" height="2.4" fill="#fff" opacity="0.4" />
      <rect x="11.5" y="98" width="17" height="10" fill="url(#art-pencil-metal)" />
      {[100.5, 103.5, 106.5].map((y) => (
        <rect key={y} x="11.5" y={y} width="17" height="0.9" fill="#000" opacity="0.25" />
      ))}
      <rect x="12" y="108" width="16" height="10" rx="3.2" fill="url(#art-pencil-rubber)" />
    </>
  );
}

function Highlighter({ color }: { color: string }) {
  return (
    <>
      <defs>
        <Barrel id="art-hl-barrel" color={color} />
        <linearGradient id="art-hl-neck" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#6b7280" />
          <stop offset="0.3" stopColor="#f3f4f6" />
          <stop offset="1" stopColor="#6b7280" />
        </linearGradient>
      </defs>
      <path d="M15 3 L27 6.5 V23 H13 Z" fill={color} opacity="0.92" />
      <path d="M15 3 L27 6.5 V9 L15 5.6 Z" fill="#fff" opacity="0.4" />
      <path d="M13 23 H27 L30 40 H10 Z" fill="url(#art-hl-neck)" />
      <rect x="9" y="40" width="22" height="66" rx="5" fill="url(#art-hl-barrel)" />
      <rect x="12.5" y="58" width="15" height="26" rx="2" fill="#fff" opacity="0.88" />
      <rect x="14.5" y="63" width="11" height="2" rx="1" fill={shade(color, -0.3)} />
      <rect x="14.5" y="68" width="8" height="1.6" rx="0.8" fill="#000" opacity="0.25" />
      <rect x="10" y="104" width="20" height="9" rx="3.5" fill={shade(color, -0.35)} />
      <rect x="12" y="42" width="2.4" height="60" rx="1.2" fill="#fff" opacity="0.35" />
    </>
  );
}

function Eraser() {
  return (
    <>
      <defs>
        <linearGradient id="art-er-rubber" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#db2777" />
          <stop offset="0.32" stopColor="#fbcfe8" />
          <stop offset="0.6" stopColor="#f472b6" />
          <stop offset="1" stopColor="#9d174d" />
        </linearGradient>
        <linearGradient id="art-er-sleeve" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#1e3a8a" />
          <stop offset="0.3" stopColor="#60a5fa" />
          <stop offset="0.6" stopColor="#2563eb" />
          <stop offset="1" stopColor="#172554" />
        </linearGradient>
      </defs>
      <rect x="7" y="10" width="26" height="54" rx="6" fill="url(#art-er-rubber)" />
      <path d="M9 14 Q20 8 31 14" stroke="#fff" strokeWidth="1.6" fill="none" opacity="0.5" strokeLinecap="round" />
      <rect x="7" y="46" width="26" height="64" rx="4" fill="url(#art-er-sleeve)" />
      <rect x="7" y="62" width="26" height="6" fill="#fff" opacity="0.9" />
      <rect x="7" y="70" width="26" height="1.6" fill="#fff" opacity="0.5" />
      <rect x="10.5" y="48" width="2.4" height="60" rx="1.2" fill="#fff" opacity="0.3" />
    </>
  );
}

function Lasso() {
  return (
    <>
      <defs>
        <linearGradient id="art-lasso-rope" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#f0cf94" />
          <stop offset="1" stopColor="#b98443" />
        </linearGradient>
        <linearGradient id="art-lasso-wood" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#7c4a1d" />
          <stop offset="0.35" stopColor="#d49a5b" />
          <stop offset="1" stopColor="#5e3514" />
        </linearGradient>
      </defs>
      <path d="M20 46 C2 46 0 6 20 6 C40 6 38 46 20 46" fill="none" stroke="url(#art-lasso-rope)" strokeWidth="5" strokeLinecap="round" />
      <path d="M20 46 C2 46 0 6 20 6 C40 6 38 46 20 46" fill="none" stroke="#7a4b1c" strokeWidth="5" strokeLinecap="round" strokeDasharray="1.4 3.6" opacity="0.55" />
      <path d="M20 46 C21 62 15 68 20 82" fill="none" stroke="url(#art-lasso-rope)" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M20 46 C21 62 15 68 20 82" fill="none" stroke="#7a4b1c" strokeWidth="4.5" strokeLinecap="round" strokeDasharray="1.4 3.4" opacity="0.55" />
      <circle cx="20" cy="46" r="4.2" fill="url(#art-lasso-rope)" stroke="#7a4b1c" strokeWidth="0.8" />
      <rect x="13.5" y="80" width="13" height="36" rx="6.5" fill="url(#art-lasso-wood)" />
      <rect x="13.5" y="92" width="13" height="3" fill="#3f2410" opacity="0.5" />
      <rect x="16" y="82" width="2.2" height="32" rx="1.1" fill="#fff" opacity="0.25" />
    </>
  );
}

export function ToolArt({ tool, color, className }: { tool: ArtTool; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 124" className={className} aria-hidden focusable="false" style={{ overflow: "visible" }}>
      {tool === "pen" && <Pen color={color} />}
      {tool === "pencil" && <Pencil color={color} />}
      {tool === "highlighter" && <Highlighter color={color} />}
      {tool === "eraser" && <Eraser />}
      {tool === "lasso" && <Lasso />}
    </svg>
  );
}
