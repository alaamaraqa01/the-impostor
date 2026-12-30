import Person from "./person";

interface AvatarProps {
  name: string;
  characterId?: string | null;
  speaking?: boolean;
  muted?: boolean;
  size?: "sm" | "md";
}

export default function Avatar({
  name,
  characterId,
  speaking = false,
  muted = false,
  size = "md",
}: AvatarProps) {
  return (
    <div
      className={`avatar-chip ${speaking ? "is-speaking" : ""} ${
        muted ? "is-muted" : ""
      } ${size === "sm" ? "h-10 w-10" : ""}`}
      title={name}
      aria-label={`${name}${speaking ? ", speaking" : ""}${muted ? ", muted" : ""}`}
    >
      <Person characterId={characterId} portrait />
    </div>
  );
}
