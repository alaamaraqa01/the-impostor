import { characterLook, type CharacterLook, type HairStyle } from "../../types/session";

export type Pose = "idle" | "asking" | "asked";

interface PersonProps {
  characterId?: string | null;
  pose?: Pose;
  /** Only the head and shoulders, for small round pictures. */
  portrait?: boolean;
  className?: string;
}

/** A person sitting on a chair. Decorative: the name next to it says who it is. */
export default function Person({ characterId, pose = "idle", portrait = false, className = "" }: PersonProps) {
  const look = characterLook(characterId);
  const raised = pose === "asking";
  // A shade darker than the shirt, so the arms stand out from the body.
  const sleeve = `color-mix(in srgb, ${look.shirt} 80%, #0b1020)`;

  return (
    <svg
      viewBox={portrait ? "28 6 64 64" : "0 0 120 180"}
      className={`person ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {!portrait && <Chair />}
      {!portrait && <Legs look={look} />}
      <BackHair look={look} />

      <g className="person-body">
        <path d="M40 82 Q41 74 52 71 H68 Q79 74 80 82 L76 124 Q60 130 44 124 Z" fill={look.shirt} />
        <path d="M46 96 Q47 112 46 122 M74 96 Q73 112 74 122" fill="none" stroke="#0002" strokeWidth="2.5" />
        <path d="M52 71 Q60 81 68 71" fill="none" stroke="#0003" strokeWidth="2.5" />
        <rect x="54" y="56" width="12" height="17" rx="5" fill={look.skin} />
        <path d="M54 63 Q60 68 66 63 V60 H54 Z" fill="#0002" />

        <path d="M43 80 Q30 97 38 112 L45 118" className="person-sleeve" stroke={sleeve} />
        <Hand x={49} y={121} skin={look.skin} />
        {raised ? (
          <g className="person-raised-arm">
            <path d="M75 80 Q98 88 95 62" className="person-sleeve" stroke={sleeve} />
            <Hand x={95} y={53} skin={look.skin} />
            <path d="M95 50 V39" stroke={look.skin} strokeWidth="4.6" strokeLinecap="round" />
          </g>
        ) : (
          <>
            <path d="M77 80 Q90 97 82 112 L75 118" className="person-sleeve" stroke={sleeve} />
            <Hand x={71} y={121} skin={look.skin} />
          </>
        )}

        <Head look={look} pose={pose} />
      </g>
    </svg>
  );
}

function Chair() {
  return (
    <g className="person-chair">
      <path d="M36 128 L31 171 M84 128 L89 171" fill="none" strokeWidth="5" strokeLinecap="round" />
      <rect x="29" y="64" width="62" height="64" rx="13" />
      <rect x="27" y="120" width="66" height="12" rx="6" />
    </g>
  );
}

function Legs({ look }: { look: CharacterLook }) {
  return (
    <g>
      <path
        d="M52 121 Q43 124 43 137 V160 M68 121 Q77 124 77 137 V160"
        fill="none"
        stroke={look.trousers}
        strokeWidth="15"
        strokeLinecap="round"
      />
      <path d="M50 163 V171 H29 Q29 163 38 162 Z M70 163 V171 H91 Q91 163 82 162 Z" fill={look.shoes} />
      <path d="M29 171 H50 M70 171 H91" stroke="#0006" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

function Hand({ x, y, skin }: { x: number; y: number; skin: string }) {
  const thumb = x < 60 ? 5 : -5;
  return (
    <g fill={skin}>
      <circle cx={x} cy={y} r="6.2" />
      <circle cx={x + thumb} cy={y - 3} r="2.6" />
      <path d={`M${x - 2} ${y + 1} v4 M${x + 1.5} ${y + 1} v4`} stroke="#0003" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
}

function BackHair({ look }: { look: CharacterLook }) {
  if (look.hairStyle === "long") {
    return <path d="M38 38 Q38 14 60 14 Q82 14 82 38 L85 78 Q74 86 60 82 Q46 86 35 78 Z" fill={look.hair} />;
  }
  if (look.hairStyle === "ponytail") {
    return <path d="M74 24 Q97 26 91 52 Q89 66 82 72 Q84 48 73 36 Z" fill={look.hair} />;
  }
  if (look.hairStyle === "hijab") {
    return <path d="M36 40 Q36 12 60 12 Q84 12 84 40 L86 76 Q60 94 34 76 Z" fill={look.hair} />;
  }
  if (look.hairStyle === "bob") {
    return <path d="M38 38 Q38 13 60 13 Q82 13 82 38 L85 60 Q78 67 71 60 H49 Q42 67 35 60 Z" fill={look.hair} />;
  }
  if (look.hairStyle === "bun") return <circle cx="60" cy="12" r="8" fill={look.hair} />;
  if (look.hairStyle === "afro") return <circle cx="60" cy="33" r="27" fill={look.hair} />;
  if (look.hairStyle === "keffiyeh") {
    return <path d="M37 36 Q36 11 60 11 Q84 11 83 36 L92 84 Q82 92 74 82 V46 H46 V82 Q38 92 28 84 Z" fill={look.hair} />;
  }
  return null;
}

/** Their "hair" colour is the colour of the cloth. */
const HEADWEAR: readonly HairStyle[] = ["cap", "beanie", "hijab", "keffiyeh"];

function Head({ look, pose }: { look: CharacterLook; pose: Pose }) {
  const covered = look.hairStyle === "hijab";
  const facialHair = HEADWEAR.includes(look.hairStyle) ? "#4a2f20" : look.hair;
  return (
    <g className="person-head">
      {!covered && (
        <g fill={look.skin}>
          <circle cx="41" cy="42" r="4.4" />
          <circle cx="79" cy="42" r="4.4" />
        </g>
      )}
      <path d="M41 36 Q41 18 60 18 Q79 18 79 36 V44 Q79 63 60 63 Q41 63 41 44 Z" fill={look.skin} />

      {look.beard && (
        <path
          d="M41 43 Q43 51 50 50 Q60 46 70 50 Q77 51 79 43 V47 Q78 66 60 66 Q42 66 41 47 Z"
          fill={facialHair}
        />
      )}

      <g stroke={facialHair} strokeWidth="2.2" strokeLinecap="round" fill="none">
        {pose === "asked" ? (
          <path d="M47 31 Q51 27 55 30 M65 30 Q69 27 73 31" />
        ) : (
          <path d="M47 33 Q51 30.5 55 33 M65 33 Q69 30.5 73 33" />
        )}
      </g>

      <g className="person-eyes">
        <ellipse cx="51" cy="40" rx="4" ry="3.6" fill="#fff" />
        <ellipse cx="69" cy="40" rx="4" ry="3.6" fill="#fff" />
        <circle cx="51.4" cy="40.2" r="2.1" fill="#23170f" />
        <circle cx="68.6" cy="40.2" r="2.1" fill="#23170f" />
        <circle cx="52.1" cy="39.4" r="0.7" fill="#fff" />
        <circle cx="69.3" cy="39.4" r="0.7" fill="#fff" />
      </g>
      {look.glasses && (
        <g fill="#ffffff1f" stroke="#111827" strokeWidth="1.8">
          <rect x="44.5" y="34.5" width="13" height="11" rx="4" />
          <rect x="62.5" y="34.5" width="13" height="11" rx="4" />
          <path d="M57.5 39 H62.5" fill="none" />
        </g>
      )}

      <path d="M60 41 Q57.5 47 60.5 48" fill="none" stroke="#0004" strokeWidth="1.6" strokeLinecap="round" />
      {pose === "asked" ? (
        <ellipse cx="60" cy="55" rx="3.2" ry="3.6" fill="#7f1d1d" />
      ) : pose === "asking" ? (
        <path className="person-mouth" d="M53.5 52.5 Q60 52 66.5 52.5 Q65 60 60 60 Q55 60 53.5 52.5 Z" fill="#7f1d1d" />
      ) : (
        <path d="M53 53 Q60 59 67 53" fill="none" stroke="#7f1d1d" strokeWidth="2.2" strokeLinecap="round" />
      )}

      <Hair look={look} />
    </g>
  );
}

function Hair({ look: { hairStyle, hair } }: { look: CharacterLook }) {
  switch (hairStyle) {
    case "short":
      return <path d="M40 38 Q37 12 60 12 Q83 12 80 38 Q78 28 71 25 Q58 30 47 25 Q42 29 40 38 Z" fill={hair} />;
    case "long":
      return <path d="M39 44 Q36 13 60 13 Q84 13 81 44 Q80 28 65 22 Q50 30 43 31 Q40 36 39 44 Z" fill={hair} />;
    case "spiky":
      return (
        <path
          d="M40 38 L37 25 L44 25 L43 14 L52 17 L57 8 L63 16 L72 10 L73 19 L83 20 L80 38 Q78 28 71 26 Q58 30 48 26 Q42 29 40 38 Z"
          fill={hair}
        />
      );
    case "afro":
      return <path d="M41 38 Q39 17 60 17 Q81 17 79 38 Q75 26 60 26 Q45 26 41 38 Z" fill={hair} />;
    case "bob":
      return <path d="M40 42 Q37 13 60 13 Q83 13 80 42 Q80 31 76 29 Q60 32 44 29 Q40 31 40 42 Z" fill={hair} />;
    case "beanie":
      return (
        <g>
          <path d="M40 30 Q39 8 60 8 Q81 8 80 30 Z" fill={hair} />
          <rect x="37.5" y="23" width="45" height="9.5" rx="4" fill={hair} />
          <rect x="37.5" y="23" width="45" height="9.5" rx="4" fill="#0003" />
        </g>
      );
    case "keffiyeh":
      return (
        <g>
          <path d="M40 44 Q36 11 60 11 Q84 11 80 44 Q79 28 60 26 Q41 28 40 44 Z" fill={hair} />
          <path d="M39 26 Q60 15 81 26 M39 21.5 Q60 11 81 21.5" fill="none" stroke="#18130f" strokeWidth="2.6" />
        </g>
      );
    case "bun":
    case "ponytail":
      return <path d="M40 38 Q38 13 60 13 Q82 13 80 38 Q76 24 60 23 Q44 24 40 38 Z" fill={hair} />;
    case "curly":
      return (
        <g fill={hair}>
          {[[43, 29], [47, 20], [56, 14], [66, 14], [74, 20], [78, 29], [60, 21]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="7.5" />
          ))}
        </g>
      );
    case "cap":
      return (
        <g>
          <path d="M40 31 Q40 11 60 11 Q80 11 80 31 Z" fill={hair} />
          <path d="M38 30 H82 Q88 31 86 35 Q62 30 38 34 Z" fill={hair} />
          <path d="M38 32 Q62 28 86 34" fill="none" stroke="#0003" strokeWidth="1.5" />
        </g>
      );
    case "hijab":
      return (
        <path
          fillRule="evenodd"
          d="M37 42 Q36 11 60 11 Q84 11 83 42 Q83 66 74 74 Q60 80 46 74 Q37 66 37 42 Z M44 40 Q44 57 60 62 Q76 57 76 40 Q76 24 60 24 Q44 24 44 40 Z"
          fill={hair}
        />
      );
    case "bald":
      return <path d="M41 40 Q38 32 41 27 Q43 33 43 38 Z M79 40 Q82 32 79 27 Q77 33 77 38 Z" fill={hair} />;
  }
}
