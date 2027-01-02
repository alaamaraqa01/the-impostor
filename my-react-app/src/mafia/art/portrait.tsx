import { memo, useId, type ReactNode } from "react";
import { Backdrop } from "./backdrop";
import type { Art } from "./cast";
import { Extras, Outfit } from "./clothes";
import { BackHair, FrontHair } from "./hair";

interface PortraitProps {
  art: Art;
  /** Describes the picture where no name stands next to it. */
  label?: string;
  className?: string;
}

const HEAD = "M68 90 C67 62 80 50 100 50 C120 50 133 62 132 90 C132 110 128 124 118 136 C111 144 106 147 100 147 C94 147 89 144 82 136 C72 124 68 110 68 90 Z";
const HEAD_SOFT = "M69 90 C68 62 81 50 100 50 C119 50 132 62 131 90 C131 109 126 123 115 136 C108 144 105 146 100 146 C95 146 92 144 85 136 C74 123 69 109 69 90 Z";

/** A painted bust, drawn in code: no image files, sharp at every size. Decorative unless it has a label. */
function Portrait({ art, label, className = "" }: PortraitProps) {
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;
  const head = art.soft ? HEAD_SOFT : HEAD;
  const shade = `color-mix(in srgb, ${art.skin} 62%, #3a1420)`;
  const line = `color-mix(in srgb, ${art.skin} 35%, #2a0f12)`;

  return (
    <svg
      viewBox="0 0 200 250"
      className={`mafia-portrait ${className}`}
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <defs>
        <linearGradient id={`${id}skin`} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0" stopColor={`color-mix(in srgb, ${art.skin} 86%, #fff3df)`} />
          <stop offset="0.55" stopColor={art.skin} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <linearGradient id={`${id}hair`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`color-mix(in srgb, ${art.hair} 78%, #fff)`} />
          <stop offset="0.4" stopColor={art.hair} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${art.hair} 62%, #000)`} />
        </linearGradient>
        <linearGradient id={`${id}cloth`} x1="0" y1="0" x2="1" y2="0.7">
          <stop offset="0" stopColor={`color-mix(in srgb, ${art.cloth} 84%, #fff)`} />
          <stop offset="0.45" stopColor={art.cloth} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${art.cloth} 52%, #05060a)`} />
        </linearGradient>
        <linearGradient id={`${id}trim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`color-mix(in srgb, ${art.trim} 80%, #fff)`} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${art.trim} 72%, #000)`} />
        </linearGradient>
        <radialGradient id={`${id}glow`} cx="0.5" cy="0.38" r="0.62">
          <stop offset="0" stopColor={art.glow} stopOpacity="0.62" />
          <stop offset="0.6" stopColor={art.glow} stopOpacity="0.16" />
          <stop offset="1" stopColor={art.glow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}blush`}>
          <stop offset="0" stopColor="#d9534a" stopOpacity={art.soft ? 0.34 : 0.18} />
          <stop offset="1" stopColor="#d9534a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.62" stopColor="#07060a" stopOpacity="0" />
          <stop offset="1" stopColor="#07060a" stopOpacity="0.82" />
        </linearGradient>
        <clipPath id={`${id}head`}><path d={head} /></clipPath>
      </defs>

      <Backdrop kind={art.backdrop} glow={art.glow} glowFill={url("glow")} />

      <g className="mafia-portrait-body">
        <BackHair art={art} fill={url("hair")} />
        <path d="M84 126 H116 V166 Q118 180 132 184 Q100 206 68 184 Q82 180 84 166 Z" fill={url("skin")} />
        <path d="M84 136 Q100 160 116 136 V150 Q101 172 84 152 Z" fill={shade} opacity="0.75" />
        <Outfit art={art} cloth={url("cloth")} trim={url("trim")} />

        {!HIDES_EARS.has(art.hairStyle) && (
          <g fill={url("skin")}>
            <path d="M69 90 Q60 86 62 99 Q64 111 71 110 Z" />
            <path d="M131 90 Q140 86 138 99 Q136 111 129 110 Z" />
            <path d="M65 95 Q67 99 67 104 M135 95 Q133 99 133 104" stroke={shade} strokeWidth="1.4" fill="none" />
          </g>
        )}
        <path d={head} fill={url("skin")} />
        <g clipPath={url("head")}>
          <path d="M134 48 Q112 78 118 104 Q121 126 98 149 L140 150 Z" fill={shade} opacity="0.42" />
          <path d="M136 60 Q126 92 126 112 Q122 130 110 146 L140 148 Z" fill={shade} opacity="0.45" />
          <ellipse cx="85" cy="66" rx="17" ry="9" fill="#fff" opacity="0.13" />
          <ellipse cx="82" cy="114" rx="13" ry="9" fill={url("blush")} />
          <ellipse cx="118" cy="114" rx="13" ry="9" fill={url("blush")} />
          <ellipse cx="86" cy="96" rx="13" ry="8" fill={shade} opacity="0.28" />
          <ellipse cx="114" cy="96" rx="13" ry="8" fill={shade} opacity="0.34" />
          {art.beard && <Beard art={art} fill={url("hair")} />}
          {art.older && (
            <g fill="none" stroke={line} strokeWidth="1" opacity="0.38" strokeLinecap="round">
              <path d="M84 74 Q100 70 116 74 M87 68 Q100 65 113 68" />
              <path d="M82 117 Q84 124 82 130 M118 117 Q116 124 118 130" />
              <path d="M76 103 L71 101 M76 106 L71 107 M124 103 L129 101 M124 106 L129 107" />
            </g>
          )}
        </g>

        <Eyes art={art} line={line} />
        <path d="M101 86 Q104 103 109 111 Q108 117 101 117" fill={shade} opacity="0.5" />
        <path d="M92 113 Q94 118 100 117.5 Q106 118 108 113" fill="none" stroke={line} strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
        <path d="M98 88 Q97 102 98 109" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity="0.2" />
        <Mouth art={art} line={line} />

        <FrontHair art={art} fill={url("hair")} trim={url("trim")} />
        {art.glasses && (
          <g fill="#dff1ff14" stroke="#14100d" strokeWidth="2">
            <rect x="73" y="90" width="23" height="18" rx="7.5" />
            <rect x="104" y="90" width="23" height="18" rx="7.5" />
            <path d="M96 97 Q100 94 104 97 M73 96 L66 93 M127 96 L134 93" fill="none" />
            <path d="M78 104 L86 93 M109 104 L117 93" stroke="#fff" strokeWidth="2.4" opacity="0.28" />
          </g>
        )}
        <Extras art={art} trim={url("trim")} line={line} />
        {/* The light behind them catches one side. */}
        <path d="M133 84 Q134 110 121 135" fill="none" stroke={art.glow} strokeWidth="2" strokeLinecap="round" opacity="0.55" />
        <path d="M137 184 Q170 192 182 232 L184 250" fill="none" stroke={art.glow} strokeWidth="2.6" strokeLinecap="round" opacity="0.6" />
      </g>
      <rect width="200" height="250" fill={url("fade")} />
    </svg>
  );
}

const HIDES_EARS = new Set<Art["hairStyle"]>(["hijab", "keffiyeh", "long", "bob", "afro", "hood", "wideHat", "turban"]);

function Eyes({ art, line }: { art: Art; line: string }) {
  const brow = art.hairStyle === "hood" || art.soft ? 2.5 : 4;
  const browColor = art.older ? "#8d857d" : `color-mix(in srgb, ${HAIR_OF_HATS.has(art.hairStyle) ? "#2c1b12" : art.hair} 78%, #160c08)`;
  const stern = art.backdrop === "mafia";
  const eye = (x: number, flip: number): ReactNode => (
    <g transform={`translate(${x} 99) scale(${flip} 1)`}>
      <path d="M-9.5 1 Q-2 -6.5 8.5 -1 Q3 5.5 -9.5 1 Z" fill="#f5ede3" />
      <circle cx="0" cy="-0.6" r="4.3" fill={art.eyes} />
      <circle cx="0" cy="-0.6" r="2" fill="#0d0706" />
      <path d="M-9.5 1 Q-2 -6.5 8.5 -1 L8 -3.4 Q-2 -9 -9.5 1 Z" fill={line} opacity="0.5" />
      <path d="M-10 1.4 Q-2 -7.4 9 -1.2" fill="none" stroke="#1b0c0a" strokeWidth={art.soft ? 2.5 : 1.9} strokeLinecap="round" />
      {art.soft && <path d="M8.4 -1.6 L12.4 -4.6 M6.4 -3.2 L9.6 -6.6" stroke="#1b0c0a" strokeWidth="1.5" strokeLinecap="round" />}
      <path d="M-7 3.4 Q0 6 6.5 2" fill="none" stroke={line} strokeWidth="1" opacity="0.5" />
      <path
        d={stern ? "M-10 -7.5 Q0 -13 12 -12.5" : art.soft ? "M-9 -10 Q1 -15.5 11 -10.5" : "M-10 -9.5 Q0 -14 11.5 -10"}
        fill="none" stroke={browColor} strokeWidth={brow} strokeLinecap="round"
      />
    </g>
  );
  return (
    <g className="mafia-portrait-eyes">
      {eye(86, -1)}
      {eye(114, 1)}
      <circle cx="84.6" cy="96.8" r="1.25" fill="#fff" />
      <circle cx="112.6" cy="96.8" r="1.25" fill="#fff" />
    </g>
  );
}

const HAIR_OF_HATS = new Set<Art["hairStyle"]>(["cap", "beanie", "hijab", "keffiyeh", "hood"]);

function Mouth({ art, line }: { art: Art; line: string }) {
  const lip = art.id === "mafia-donna" ? "#8f1028" : art.soft ? "#b4484a" : `color-mix(in srgb, ${art.skin} 58%, #8c2f2d)`;
  const smirk = art.backdrop === "mafia" ? "M87 129 Q98 130 113 125.5" : "M88 127 Q100 132 112 127";
  return (
    <g>
      <path d="M88 127.4 Q95 122.6 100 124.8 Q105 122.6 112 127 Q100 130 88 127.4 Z" fill={lip} />
      <path d="M90 128 Q100 138.5 110 127.6 Q100 131 90 128 Z" fill={lip} opacity="0.86" />
      <path d="M96 132.5 Q100 134 104 132" stroke="#fff" strokeWidth="1.4" opacity="0.28" fill="none" strokeLinecap="round" />
      <path d={smirk} fill="none" stroke={line} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

function Beard({ art, fill }: { art: Art; fill: string }) {
  const color = HAIR_OF_HATS.has(art.hairStyle) ? "#3a2417" : fill;
  if (art.id === "mafia-don") {
    return <path d="M66 100 Q72 122 86 120 Q100 114 114 120 Q128 122 134 100 V150 H66 Z" fill="#1c1413" opacity="0.34" />;
  }
  return (
    <g fill={color}>
      <path d="M64 92 Q71 112 84 119 Q100 112 116 119 Q129 112 136 92 V152 H64 Z M87 126 Q100 139 113 126 Q100 121 87 126 Z" fillRule="evenodd" />
      <path d="M80 122 Q92 114 100 119 Q108 114 120 122 Q108 124 100 122 Q92 124 80 122 Z" />
    </g>
  );
}

export default memo(Portrait);
