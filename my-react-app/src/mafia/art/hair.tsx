import type { Art } from "./cast";

/** What hangs behind the neck and shoulders. */
export function BackHair({ art, fill }: { art: Art; fill: string }) {
  switch (art.hairStyle) {
    case "long":
      return <path d="M62 92 Q56 40 100 38 Q144 40 138 92 Q140 140 154 184 Q128 204 100 196 Q72 204 46 184 Q60 140 62 92 Z" fill={fill} />;
    case "bob":
      return <path d="M60 94 Q56 40 100 38 Q144 40 140 94 L145 136 Q134 150 118 140 H82 Q66 150 55 136 Z" fill={fill} />;
    case "ponytail":
      return <path d="M122 50 Q168 48 162 108 Q160 150 174 178 Q146 184 140 148 Q138 104 118 76 Z" fill={fill} />;
    case "bun":
      return <><circle cx="100" cy="32" r="17" fill={fill} /><path d="M90 26 Q100 18 110 27 M88 36 Q100 28 112 37" stroke="#fff" strokeWidth="1.4" opacity="0.2" fill="none" /></>;
    case "afro":
      return <path d="M100 18 Q150 16 152 72 Q156 112 132 118 H68 Q44 112 48 72 Q50 16 100 18 Z" fill={fill} />;
    case "curly":
      return <path d="M62 104 Q48 92 58 78 Q50 60 68 54 Q74 34 100 38 Q128 34 134 54 Q150 60 142 78 Q152 92 138 104 Z" fill={fill} />;
    case "hijab":
      return <path d="M58 96 Q52 34 100 32 Q148 34 142 96 Q146 150 166 196 Q100 222 34 196 Q54 150 58 96 Z" fill={fill} />;
    case "keffiyeh":
      return <path d="M58 92 Q52 34 100 32 Q148 34 142 92 Q146 150 172 206 Q150 218 132 202 L126 130 H74 L68 202 Q50 218 28 206 Q54 150 58 92 Z" fill={fill} />;
    case "hood":
      return <path d="M50 110 Q40 24 100 20 Q160 24 150 110 Q154 160 180 202 H20 Q46 160 50 110 Z" fill={fill} />;
    case "wideHat":
      return <path d="M64 92 Q62 46 100 44 Q138 46 136 92 Q142 126 130 152 Q138 120 126 104 H74 Q62 120 70 152 Q58 126 64 92 Z" fill={fill} />;
    default:
      return null;
  }
}

const SHINE = { fill: "none", stroke: "#fff", strokeWidth: 2, strokeLinecap: "round", opacity: 0.2 } as const;

export function FrontHair({ art, fill, trim }: { art: Art; fill: string; trim: string }) {
  switch (art.hairStyle) {
    case "short":
      return (
        <g>
          <path d="M67 94 Q58 52 84 42 Q114 30 130 50 Q140 62 133 94 Q131 78 125 70 Q108 74 92 64 Q78 70 73 76 Q69 84 67 94 Z" fill={fill} />
          <path d="M78 52 Q96 40 118 48 M74 62 Q84 50 98 50" {...SHINE} />
        </g>
      );
    case "spiky":
      return (
        <g>
          <path d="M67 92 L60 66 L70 66 L66 46 L80 52 L86 32 L98 44 L112 28 L116 45 L134 40 L130 57 L142 64 L133 92 Q130 76 122 70 L112 76 L102 67 L90 77 L82 69 Q70 78 67 92 Z" fill={fill} />
          <path d="M80 60 L88 44 M100 58 L110 40 M116 60 L126 48" {...SHINE} />
        </g>
      );
    case "long":
    case "wideHat":
      return (
        <g>
          <path d="M64 108 Q54 40 100 38 Q146 40 136 108 Q134 80 116 62 Q96 84 74 84 Q66 92 64 108 Z" fill={fill} />
          <path d="M70 66 Q84 46 106 46 M128 66 Q136 84 134 100" {...SHINE} />
          {art.hairStyle === "wideHat" && <WideHat trim={trim} />}
        </g>
      );
    case "bob":
      return (
        <g>
          <path d="M62 110 Q52 40 100 38 Q148 40 138 110 Q138 86 132 78 Q100 84 68 78 Q62 88 62 110 Z" fill={fill} />
          <path d="M70 60 Q96 44 130 60 M68 70 Q82 60 100 58" {...SHINE} />
        </g>
      );
    case "bun":
    case "ponytail":
      return (
        <g>
          <path d="M67 94 Q56 42 100 40 Q144 42 133 94 Q132 70 102 56 Q70 68 67 94 Z" fill={fill} />
          <path d="M74 66 Q84 48 100 46 M108 46 Q124 52 130 68" {...SHINE} />
        </g>
      );
    case "afro":
      return <path d="M68 92 Q64 54 100 54 Q136 54 132 92 Q128 68 100 68 Q72 68 68 92 Z" fill={fill} />;
    case "curly":
      return (
        <g fill={fill}>
          {[[68, 78], [72, 62], [84, 52], [100, 48], [116, 52], [128, 62], [132, 78], [90, 64], [110, 64]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="11" />)}
          <path d="M70 62 Q76 50 86 48 M96 46 Q106 42 116 48" {...SHINE} />
        </g>
      );
    case "bald":
      return <path d="M67 98 Q61 82 67 72 Q72 82 71 96 Z M133 98 Q139 82 133 72 Q128 82 129 96 Z" fill={fill} />;
    case "cap":
      return (
        <g>
          <path d="M64 78 Q60 34 100 32 Q140 34 136 78 Q100 64 64 78 Z" fill={fill} />
          <path d="M58 80 Q100 58 144 80 Q148 88 140 88 Q100 72 62 88 Q54 88 58 80 Z" fill={fill} />
          <path d="M58 80 Q100 58 144 80 Q148 88 140 88 Q100 72 62 88 Q54 88 58 80 Z" fill="#000" opacity="0.32" />
          <path d="M74 52 Q84 42 98 40" {...SHINE} /><circle cx="100" cy="33" r="3" fill="#0006" />
        </g>
      );
    case "beanie":
      return (
        <g>
          <path d="M64 72 Q58 28 100 26 Q142 28 136 72 Z" fill={fill} />
          <path d="M76 66 Q76 42 84 32 M92 66 Q92 40 95 28 M108 66 Q108 40 105 28 M124 66 Q124 42 116 32" stroke="#000" strokeWidth="2" opacity="0.2" fill="none" />
          <rect x="60" y="64" width="80" height="16" rx="7" fill={fill} /><rect x="60" y="64" width="80" height="16" rx="7" fill="#000" opacity="0.22" />
        </g>
      );
    case "hijab":
      return (
        <g>
          <path fillRule="evenodd" d="M58 102 Q50 34 100 32 Q150 34 142 102 Q142 142 124 160 Q138 176 160 186 Q100 226 46 192 Q62 180 76 160 Q58 142 58 102 Z M72 94 Q71 130 92 145 Q100 150 108 145 Q129 130 128 94 Q127 62 100 62 Q73 62 72 94 Z" fill={fill} />
          <path d="M66 74 Q76 44 104 42 M64 168 Q92 190 130 166 M58 180 Q96 206 146 180" {...SHINE} />
          <path d="M120 156 Q104 178 60 186 M126 158 Q118 184 92 200" fill="none" stroke="#000" strokeWidth="2.4" opacity="0.2" />
        </g>
      );
    case "keffiyeh":
      return (
        <g>
          <path d="M64 104 Q52 34 100 32 Q148 34 136 104 Q136 74 100 66 Q64 74 64 104 Z" fill={fill} />
          <g stroke="#a3222c" strokeWidth="1.6" opacity="0.55" fill="none"><path d="M70 72 L78 62 L86 70 L94 60 L102 68 L110 60 L118 70 L126 62 L131 72" /><path d="M46 180 L54 168 L60 182 M140 182 L147 168 L156 180" /></g>
          <path d="M61 66 Q100 42 139 66 M62 57 Q100 32 138 57" fill="none" stroke="#14100e" strokeWidth="5" />
        </g>
      );
    case "fedora":
      return (
        <g>
          <path d="M67 96 Q64 78 70 70 H130 Q136 78 133 96 L127 82 H73 Z" fill="#120d0c" />
          <path d="M68 74 Q62 34 82 26 Q92 22 100 30 Q108 22 118 26 Q138 34 132 74 Z" fill="#1d1920" />
          <path d="M68 74 Q62 34 82 26 Q92 22 100 30 Q96 48 94 74 Z" fill="#fff" opacity="0.07" />
          <path d="M67 62 Q100 52 133 62 L134 76 Q100 64 66 76 Z" fill={trim} />
          <path d="M40 84 Q66 60 100 66 Q134 60 160 84 Q134 78 100 82 Q66 78 40 84 Z" fill="#242029" />
          <path d="M40 84 Q66 78 100 82 Q134 78 160 84 Q134 90 100 89 Q66 90 40 84 Z" fill="#08070a" />
          <path d="M70 86 Q100 92 130 86 L129 100 Q100 90 71 100 Z" fill="#000" opacity="0.42" />
        </g>
      );
    case "turban":
      return (
        <g>
          <path d="M60 78 Q50 30 100 26 Q150 30 140 78 Q100 62 60 78 Z" fill="#efe7d8" />
          <path d="M60 78 Q66 44 124 32 M62 64 Q84 52 136 52 M140 78 Q128 50 84 32 M136 66 Q112 50 70 46" fill="none" stroke="#a79a83" strokeWidth="3" opacity="0.75" />
          <path d="M60 78 Q100 62 140 78 Q142 86 138 88 Q100 72 62 88 Q58 86 60 78 Z" fill={trim} />
          <path d="M100 48 L108 60 L100 74 L92 60 Z" fill="#7b3fc4" stroke="#f6d98a" strokeWidth="2.4" /><path d="M100 51 L104 60 L100 64 L96 60 Z" fill="#fff" opacity="0.4" />
          <path d="M100 47 Q96 26 106 12 Q113 30 103 47 Z" fill="#8a5bd0" />
        </g>
      );
    case "hood":
      return (
        <g>
          <path d="M67 100 Q62 54 100 52 Q138 54 133 100 Q130 74 100 64 Q70 74 67 100 Z" fill="#1d0f16" />
          <path fillRule="evenodd" d="M48 120 Q36 22 100 18 Q164 22 152 120 Q150 156 130 176 Q142 120 132 84 Q124 52 100 52 Q76 52 68 84 Q58 120 70 176 Q50 156 48 120 Z" fill={fill} />
          <path d="M70 176 Q58 120 68 84 Q76 52 100 52 Q124 52 132 84 Q142 120 130 176" fill="none" stroke={trim} strokeWidth="3.4" />
          <path d="M72 74 Q100 62 128 74" fill="none" stroke={trim} strokeWidth="2.4" /><path d="M100 64 L105 72 L100 82 L95 72 Z" fill={trim} />
        </g>
      );
  }
}

function WideHat({ trim }: { trim: string }) {
  return (
    <g transform="rotate(-8 100 60)">
      <path d="M70 62 Q68 30 100 28 Q132 30 130 62 Z" fill="#1c141c" />
      <path d="M69 50 Q100 40 131 50 L131 62 Q100 52 69 62 Z" fill={trim} />
      <path d="M22 70 Q56 44 100 54 Q148 46 180 66 Q150 72 100 68 Q56 72 22 70 Z" fill="#261b26" />
      <path d="M22 70 Q56 72 100 68 Q150 72 180 66 Q146 82 100 76 Q58 82 22 70 Z" fill="#0b070b" />
      <path d="M126 50 q12 -14 20 -4 q10 2 2 12 q-2 12 -13 6 q-13 0 -9 -14 z" fill={trim} /><circle cx="137" cy="53" r="4" fill="#4d0a18" />
    </g>
  );
}
