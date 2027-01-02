import type { Backdrop as Kind } from "./cast";

const BASE: Record<Kind, string> = { town: "#171a24", mafia: "#12070b", doctor: "#0b1f33", investigator: "#170c2b" };

/** What stands behind a person: the town at dusk, an office with blinds, a clinic, a night of stars. */
export function Backdrop({ kind, glow, glowFill }: { kind: Kind; glow: string; glowFill: string }) {
  return (
    <g>
      <rect width="200" height="250" fill={BASE[kind]} />
      <rect width="200" height="250" fill={glowFill} />
      {kind === "town" && (
        <g>
          <path d="M0 250 V92 L16 78 L32 92 V70 H52 V104 L66 94 L78 104 V122 H92 L104 110 L116 122 V130 H140 V112 H156 V84 L170 66 L184 84 H200 V250 Z" fill="#0c0e15" opacity="0.72" />
          <g fill={glow} opacity="0.75">
            <path d="M10 102 h7 v10 h-7 z M38 80 h6 v9 h-6 z M38 98 h6 v9 h-6 z M166 92 h7 v10 h-7 z M184 100 h7 v10 h-7 z M147 124 h6 v9 h-6 z" />
          </g>
        </g>
      )}
      {kind === "mafia" && (
        <g>
          <g fill={glow} opacity="0.3" transform="rotate(-9 100 90)">
            {[-4, 14, 32, 50, 68, 86, 104, 122].map((y) => <rect key={y} x="-20" y={y} width="250" height="8" />)}
          </g>
          <path d="M150 250 Q190 190 160 150 Q140 116 172 76 Q188 52 176 18" fill="none" stroke="#fff" strokeWidth="12" opacity="0.045" strokeLinecap="round" />
          <path d="M28 250 Q4 200 34 160 Q54 128 26 92" fill="none" stroke="#fff" strokeWidth="16" opacity="0.04" strokeLinecap="round" />
        </g>
      )}
      {kind === "doctor" && (
        <g>
          <path d="M22 20 H178 V150 H22 Z" fill="#bfe4ff" opacity="0.1" />
          <path d="M100 20 V150 M22 84 H178" stroke="#d9f0ff" strokeWidth="4" opacity="0.14" />
          <path d="M158 30 h12 v12 h12 v12 h-12 v12 h-12 v-12 h-12 v-12 h12 z" fill="#eaf7ff" opacity="0.4" />
          <path d="M0 190 H26 L34 168 L46 212 L56 190 H84" fill="none" stroke={glow} strokeWidth="2.6" opacity="0.55" />
        </g>
      )}
      {kind === "investigator" && (
        <g>
          <circle cx="100" cy="86" r="66" fill="none" stroke={glow} strokeWidth="1.4" opacity="0.65" />
          <circle cx="100" cy="86" r="73" fill="none" stroke={glow} strokeWidth="4" strokeDasharray="1.5 9" opacity="0.6" />
          <path d="M168 26 a17 17 0 1 0 15 25 a14 14 0 1 1 -15 -25 z" fill={glow} opacity="0.85" />
          <g fill={glow}>
            {[[24, 34], [40, 62], [18, 96], [172, 92], [186, 128], [62, 16], [14, 140]].map(([x, y]) => (
              <path key={`${x}-${y}`} d={`M${x} ${y - 5} l1.5 3.5 l3.5 1.5 l-3.5 1.5 l-1.5 3.5 l-1.5 -3.5 l-3.5 -1.5 l3.5 -1.5 z`} opacity="0.8" />
            ))}
          </g>
        </g>
      )}
    </g>
  );
}
