import type { Art } from "./cast";

const BODY = "M14 250 C16 206 38 192 72 180 Q100 206 128 180 C162 192 184 206 186 250 Z";
const FOLDS = <path d="M44 250 Q48 226 42 208 M156 250 Q152 226 158 208" fill="none" stroke="#000" strokeWidth="3" opacity="0.22" />;
const SHADOW = { fill: "#000", opacity: 0.22 } as const;

interface OutfitProps { art: Art; cloth: string; trim: string }

export function Outfit({ art, cloth, trim }: OutfitProps) {
  const body = <path d={BODY} fill={cloth} />;
  const shirt = (color: string) => <path d="M70 180 Q100 206 130 180 L126 250 H74 Z" fill={color} />;
  const collar = (color: string) => <path d="M74 176 L100 200 L86 214 L66 184 Z M126 176 L100 200 L114 214 L134 184 Z" fill={color} />;
  const lapels = (color: string) => (
    <g>
      <path d="M70 178 L98 250 H62 L44 206 L60 204 Z M130 178 L102 250 H138 L156 206 L140 204 Z" fill={color} />
      <path d="M70 178 L98 250 M130 178 L102 250 M60 204 L44 206 M140 204 L156 206" fill="none" stroke="#000" strokeWidth="1.6" opacity="0.4" />
    </g>
  );

  switch (art.outfit) {
    case "trench":
      return <g>{body}{FOLDS}{shirt("#e6ddcb")}<path d="M96 198 L104 198 L108 250 H92 Z" fill={trim} />{collar("#f0e8d8")}{lapels(cloth)}<path d="M50 222 h10 M140 222 h10" stroke="#3b2a18" strokeWidth="4" strokeLinecap="round" /></g>;
    case "apron":
      return (
        <g>{body}{FOLDS}{collar(cloth)}<path d="M62 250 Q66 216 74 214 H126 Q134 216 138 250 Z" fill={trim} />
          <path d="M76 214 L66 184 M124 214 L134 184" stroke={trim} strokeWidth="7" /><path d="M70 226 H130" stroke="#000" strokeWidth="1.5" opacity="0.18" strokeDasharray="3 3" /></g>
      );
    case "workApron":
      return (
        <g>{body}{FOLDS}<path d="M74 178 Q100 210 126 178 L120 212 H80 Z" fill={cloth} /><path d="M60 250 L68 212 Q100 206 132 212 L140 250 Z" fill={trim} />
          <path d="M70 212 L58 184 M130 212 L142 184" stroke={trim} strokeWidth="8" /><circle cx="72" cy="216" r="3" fill="#e8cf97" /><circle cx="128" cy="216" r="3" fill="#e8cf97" /></g>
      );
    case "cardigan":
      return (
        <g>{body}{FOLDS}<path d="M74 180 Q100 204 126 180 L104 250 H96 Z" fill={trim} /><path d="M70 178 Q84 220 97 250 M130 178 Q116 220 103 250" fill="none" stroke="#000" strokeWidth="5" opacity="0.18" />
          <circle cx="92" cy="246" r="2.6" fill={trim} /></g>
      );
    case "bowtie":
      return <g>{body}{FOLDS}{shirt(art.trim)}{collar("#fffaf0")}{lapels("#12151d")}<path d="M100 204 L82 195 V215 Z M100 204 L118 195 V215 Z" fill="#8c2335" /><circle cx="100" cy="205" r="4.4" fill="#5d1322" /></g>;
    case "overalls":
      return (
        <g><path d={BODY} fill={trim} />{FOLDS}{collar(trim)}<path d="M58 250 L64 216 H136 L142 250 Z" fill={cloth} /><path d="M68 218 L54 188 M132 218 L146 188" stroke={cloth} strokeWidth="10" />
          <circle cx="68" cy="220" r="4" fill="#e6c46a" /><circle cx="132" cy="220" r="4" fill="#e6c46a" /><path d="M84 230 H116 V250 H84 Z" {...SHADOW} /></g>
      );
    case "waistcoat":
      return (
        <g><path d={BODY} fill="#e5dccb" />{FOLDS}<path d="M62 186 L74 180 L100 232 L126 180 L138 186 L146 250 H54 Z" fill={cloth} />{collar("#f6efe2")}
          <path d="M100 200 L92 210 L97 246 L100 250 L103 246 L108 210 Z" fill={trim} /><path d="M74 180 L100 232 L126 180" fill="none" stroke="#000" strokeWidth="2" opacity="0.35" /></g>
      );
    case "gown":
      return (
        <g><path d="M14 250 C16 206 38 192 72 180 Q100 206 128 180 C162 192 184 206 186 250 Z" fill={`color-mix(in srgb, ${art.skin} 90%, #5a2020)`} />
          <path d="M34 250 Q40 214 62 210 Q84 208 100 226 Q116 208 138 210 Q160 214 166 250 Z" fill={cloth} /><path d="M62 210 Q84 208 100 226 Q116 208 138 210" fill="none" stroke={trim} strokeWidth="3" /><path d="M62 212 L56 190 M138 212 L144 190" stroke={cloth} strokeWidth="6" /></g>
      );
    case "stripes":
      return (
        <g><path d={BODY} fill={trim} /><g stroke={art.cloth} strokeWidth="6" fill="none"><path d="M30 214 Q100 234 170 214 M22 230 Q100 250 178 230 M58 198 Q100 218 142 198" /></g>
          <path d="M14 250 C16 206 38 192 66 182 L78 250 Z M186 250 C184 206 162 192 134 182 L122 250 Z" fill={cloth} /><path d="M66 182 L78 250 M134 182 L122 250" stroke="#000" strokeWidth="2" opacity="0.35" /></g>
      );
    case "raincoat":
      return (
        <g>{body}{FOLDS}<path d="M58 190 Q62 168 84 170 Q100 190 116 170 Q138 168 142 190 Q100 226 58 190 Z" fill={cloth} /><path d="M58 190 Q100 226 142 190" fill="none" stroke="#000" strokeWidth="2.4" opacity="0.35" />
          <path d="M100 210 V250" stroke="#000" strokeWidth="2" opacity="0.35" /><path d="M92 224 h16 M92 240 h16" stroke={art.trim} strokeWidth="5" strokeLinecap="round" /></g>
      );
    case "robe":
      return <g>{body}{FOLDS}<path d="M78 182 L100 238 L122 182 Q100 204 78 182 Z" fill="#f0e6d2" /><path d="M76 180 L100 240 L124 180" fill="none" stroke={trim} strokeWidth="6" /></g>;
    case "uniform":
      return (
        <g>{body}{FOLDS}{collar(cloth)}<path d="M96 200 H104 L107 250 H93 Z" fill="#14201a" /><path d="M36 250 L128 184" stroke="#6a4526" strokeWidth="9" /><path d="M36 250 L128 184" stroke="#000" strokeWidth="1" opacity="0.4" />
          <path d="M30 206 L56 194 M170 206 L144 194" stroke={trim} strokeWidth="5" strokeLinecap="round" /></g>
      );
    case "smock":
      return <g>{body}{FOLDS}<path d="M70 180 Q100 210 130 180 L126 194 Q100 222 74 194 Z" fill={trim} /><path d="M84 208 Q86 230 82 250 M100 214 V250 M116 208 Q114 230 118 250" fill="none" stroke="#000" strokeWidth="2" opacity="0.2" /></g>;
    case "rollneck":
      return <g>{body}{FOLDS}<path d="M78 166 Q100 178 122 166 L128 188 Q100 206 72 188 Z" fill={cloth} /><path d="M80 176 Q100 188 120 176 M76 184 Q100 198 124 184" stroke="#000" strokeWidth="1.6" opacity="0.28" fill="none" /></g>;
    case "don":
      return (
        <g>{body}{shirt("#3a0b16")}<path d="M100 198 L90 209 L95 242 L100 250 L105 242 L110 209 Z" fill={trim} /><path d="M92 214 L108 222 M92 226 L107 234" stroke="#e0b75a" strokeWidth="2" />{collar("#4a0f1d")}{lapels("#0d0b10")}
          <path d="M14 250 C16 206 38 192 66 182 L44 206 L58 250 Z M186 250 C184 206 162 192 134 182 L156 206 L142 250 Z" fill="#fff" opacity="0.05" />
          <path d="M148 218 l7 -9 l6 6 l6 -6 l1 14 l-18 3 z" fill="#a51c35" /><path d="M52 216 q8 5 18 2" stroke="#e0b75a" strokeWidth="1.8" fill="none" /><circle cx="52" cy="216" r="2.2" fill="#e0b75a" /></g>
      );
    case "donna":
      return (
        <g><path d={BODY} fill={`color-mix(in srgb, ${art.skin} 92%, #4a1018)`} /><path d="M60 250 Q70 222 100 236 Q130 222 140 250 Z" fill={trim} />
          <path d="M10 250 Q10 200 52 184 Q74 176 78 190 Q66 210 74 250 Z M190 250 Q190 200 148 184 Q126 176 122 190 Q134 210 126 250 Z" fill="#171017" />
          <g stroke="#3b2c3b" strokeWidth="2.2" strokeLinecap="round">{[[26, 222], [36, 206], [50, 196], [64, 190], [44, 224], [58, 212], [60, 234], [30, 240], [174, 222], [164, 206], [150, 196], [136, 190], [156, 224], [142, 212], [140, 234], [170, 240]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y} l-3 9 M${x + 4} ${y} l1 9`} />)}</g>
          <path d="M80 186 Q100 214 120 186" fill="none" stroke="#e0b75a" strokeWidth="1.8" /><path d="M100 202 l5 7 l-5 9 l-5 -9 z" fill="#b3112e" stroke="#e0b75a" strokeWidth="1.4" /></g>
      );
    case "labcoat":
      return (
        <g>{body}{FOLDS}{shirt(art.trim)}{!art.soft && <path d="M100 198 L92 208 L96 250 H104 L108 208 Z" fill="#173a61" />}{collar(`color-mix(in srgb, ${art.trim} 70%, #fff)`)}{lapels("#dfe9f1")}
          <path d="M142 224 h22 v20 h-22 z" fill="#d3e0ea" /><path d="M150 216 v12 M156 214 v14" stroke="#2b6cab" strokeWidth="2.6" strokeLinecap="round" /></g>
      );
    case "sage":
    case "seer":
      return (
        <g>{body}{FOLDS}<path d="M74 180 L100 244 L126 180 Q100 206 74 180 Z" fill={art.outfit === "sage" ? "#efe6d3" : "#2a1446"} /><path d="M68 178 L100 250 L132 178" fill="none" stroke={trim} strokeWidth="8" />
          <path d="M72 186 L100 248 L128 186" fill="none" stroke="#6a4310" strokeWidth="1.4" strokeDasharray="4 4" opacity="0.7" /><path d="M24 226 Q50 214 62 250 M176 226 Q150 214 138 250" fill="none" stroke={trim} strokeWidth="2" opacity="0.6" /></g>
      );
  }
}

const GOLD = "#e7bf62";

/** The small thing that makes each person someone in particular. */
export function Extras({ art, trim, line }: { art: Art; trim: string; line: string }) {
  return (
    <g>
      {art.extras.map((extra) => {
        switch (extra) {
          case "press": return <g key={extra}><path d="M46 250 Q52 210 74 186" stroke="#2b1d13" strokeWidth="4" fill="none" /><rect x="132" y="214" width="34" height="22" rx="3" fill="#f3ead7" transform="rotate(7 149 225)" /><path d="M139 222 h20 M139 229 h13" stroke="#8c2335" strokeWidth="3" transform="rotate(7 149 225)" /></g>;
          case "flower": return <g key={extra} transform="translate(130 66)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-8" rx="5.4" ry="8" fill="#f4a3a0" transform={`rotate(${a})`} />)}<circle r="4.6" fill={GOLD} /><path d="M8 8 q12 2 14 12 q-12 1 -14 -12" fill="#6fa05f" /></g>;
          case "pencil": return <g key={extra} transform="rotate(-24 134 88)"><rect x="126" y="85" width="26" height="5" rx="1.5" fill="#e2a53a" /><path d="M126 85 l-7 2.5 l7 2.5 z" fill="#f2dcb7" /></g>;
          case "book": return <g key={extra} transform="rotate(-10 146 236)"><rect x="128" y="212" width="38" height="46" rx="3" fill="#7a2434" /><rect x="162" y="214" width="4" height="42" fill="#efe3cb" /><path d="M136 224 h18" stroke={GOLD} strokeWidth="3" /></g>;
          case "wrench": return <path key={extra} d="M98 250 V232 q-7 -4 -5 -12 l5 4 h5 l5 -4 q2 8 -5 12 V250 z" fill="#b8c4cf" stroke="#3b4650" strokeWidth="1" />;
          case "watch": return <g key={extra}><path d="M78 232 Q92 246 104 232" stroke={GOLD} strokeWidth="2" fill="none" /><circle cx="76" cy="234" r="7" fill="#f6ecd2" stroke={GOLD} strokeWidth="2.6" /><path d="M76 230 v4 l3 2" stroke="#3a2a18" strokeWidth="1.3" fill="none" /></g>;
          case "earrings": return <g key={extra} fill={GOLD}><circle cx="67" cy="114" r="2.4" /><path d="M67 116 l3.4 8 l-3.4 5 l-3.4 -5 z" /><circle cx="133" cy="114" r="2.4" /><path d="M133 116 l3.4 8 l-3.4 5 l-3.4 -5 z" /></g>;
          case "tape": return <g key={extra} fill="none"><path d="M74 180 Q66 214 72 250 M126 180 Q136 214 128 250" stroke="#f1cf57" strokeWidth="8" /><path d="M74 180 Q66 214 72 250 M126 180 Q136 214 128 250" stroke="#3b2a12" strokeWidth="8" strokeDasharray="1.2 6" opacity="0.7" /></g>;
          case "pipe": return <g key={extra}><path d="M106 130 Q118 134 126 140" stroke="#3b2113" strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M121 130 h13 v10 q-6 8 -13 2 z" fill="#5f3219" /><path d="M128 126 q8 -12 0 -24" stroke="#fff" strokeWidth="5" opacity="0.12" fill="none" strokeLinecap="round" /></g>;
          case "quill": return <g key={extra} transform="rotate(18 148 214)"><path d="M148 250 Q138 212 152 176 Q166 206 150 250 Z" fill="#f2e9d8" /><path d="M149 250 Q148 212 152 182" stroke="#9b8b6d" strokeWidth="1.4" fill="none" /></g>;
          case "wheat": return <g key={extra} transform="translate(130 222) rotate(16)" fill={GOLD}><path d="M0 28 V-4" stroke="#c08f3a" strokeWidth="2" />{[0, 7, 14].map((y) => <path key={y} d={`M0 ${y} q-8 -2 -7 -9 q7 1 7 9 q0 -8 7 -9 q1 7 -7 9`} />)}</g>;
          case "scarf": return <path key={extra} d="M72 176 Q100 200 128 176 L130 190 Q100 214 70 190 Z" fill={trim} />;
          case "badge": return <path key={extra} d="M150 212 l9 4 v9 q-2 8 -9 11 q-7 -3 -9 -11 v-9 z" fill={GOLD} stroke="#6b4b16" strokeWidth="1.4" />;
          case "choker": return <g key={extra}><path d="M83 158 Q100 170 117 158" stroke="#14090c" strokeWidth="6" fill="none" /><circle cx="100" cy="168" r="4" fill="#c21f3c" stroke={GOLD} strokeWidth="1.4" /></g>;
          case "paint": return <g key={extra}><path d="M119 118 q7 -2 8 4 q-5 3 -8 -4" fill="#4fb3d9" /><circle cx="62" cy="222" r="5" fill="#e06a4f" /><circle cx="76" cy="234" r="3.6" fill="#f0c64e" /><circle cx="140" cy="216" r="4.4" fill="#57b894" /><path d="M127 70 L154 52" stroke="#caa06a" strokeWidth="4" strokeLinecap="round" /><path d="M152 46 q10 0 8 10 q-9 2 -8 -10" fill="#e06a4f" /></g>;
          case "fur": return <g key={extra}><path d="M14 250 Q14 204 56 186 Q72 200 70 250 Z M186 250 Q186 204 144 186 Q128 200 130 250 Z" fill={trim} /><g stroke="#e0c6a0" strokeWidth="2" strokeLinecap="round" opacity="0.5">{[[30, 220], [44, 206], [56, 200], [40, 234], [56, 222], [170, 220], [156, 206], [144, 200], [160, 234], [144, 222]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y} l-3 9`} />)}</g></g>;
          case "brooch": return <g key={extra}><ellipse cx="100" cy="196" rx="8" ry="9.5" fill="#dfe8f6" stroke={GOLD} strokeWidth="2.6" /><path d="M97 199 q0 -8 4 -8 q4 3 1 8 z" fill="#8193b8" /></g>;
          case "loupe": return <g key={extra}><path d="M70 92 Q72 62 100 56" stroke="#2a1d14" strokeWidth="2.4" fill="none" /><circle cx="114" cy="99" r="12.5" fill="#bfe6ff2e" stroke={GOLD} strokeWidth="3" /></g>;
          case "anchorPin": return <g key={extra} stroke={GOLD} strokeWidth="2.6" fill="none" strokeLinecap="round"><path d="M52 210 v18 M46 215 h12 M43 222 q2 8 9 8 q7 0 9 -8" /><circle cx="52" cy="207" r="2.6" /></g>;
          case "note": return <g key={extra} fill={GOLD} opacity="0.9"><ellipse cx="150" cy="226" rx="5" ry="3.8" /><path d="M153 226 V206 l10 4 v5 l-7 -3 v14 z" /></g>;
          case "stethoscope": return <g key={extra} fill="none"><path d="M78 176 Q66 214 92 226 Q102 230 104 242" stroke="#1c2b3a" strokeWidth="5" /><path d="M122 176 Q134 206 116 222 Q104 230 104 242" stroke="#1c2b3a" strokeWidth="5" /><path d="M78 178 Q68 212 90 222" stroke="#7fb6e6" strokeWidth="1.4" opacity="0.7" /><circle cx="104" cy="242" r="7.5" fill="#cfd9e2" stroke="#6b7c8b" strokeWidth="2" /></g>;
          case "headMirror": return <g key={extra}><path d="M68 72 Q100 58 132 72" stroke="#20303f" strokeWidth="5" fill="none" /><circle cx="100" cy="60" r="12" fill="#e8f4fc" stroke="#7e93a5" strokeWidth="3" /><circle cx="100" cy="60" r="3" fill="#22384a" /><path d="M93 56 Q97 51 103 51" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" /></g>;
          case "amulet": return <g key={extra}><path d="M78 182 L100 222 L122 182" stroke={GOLD} strokeWidth="2" fill="none" /><g className="mafia-amulet"><circle cx="100" cy="226" r="17" fill={GOLD} opacity="0.24" /><path d="M84 226 Q100 210 116 226 Q100 242 84 226 Z" fill="#2c1150" stroke={GOLD} strokeWidth="2.6" /><circle cx="100" cy="226" r="6" fill={GOLD} /><circle cx="100" cy="226" r="2.6" fill="#1c0834" /></g></g>;
          case "veil": return <g key={extra} stroke="#0c0509" strokeWidth="0.9" opacity="0.5" fill="none"><path d="M64 78 L96 112 M76 72 L116 112 M92 70 L134 110 M108 70 L136 96 M136 74 L104 112 M124 70 L84 112 M108 70 L66 110 M92 70 L64 96" /><path d="M64 110 Q100 120 136 110" strokeWidth="1.6" stroke={line} /></g>;
        }
      })}
    </g>
  );
}
