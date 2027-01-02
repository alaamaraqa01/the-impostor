import "./mafia.css";
import type { Language } from "../lib/i18n";
import LineUp from "./screens/line-up";
import { speaker } from "./text";

/** The way into Mafia from the first page. */
export default function MafiaHomeCard({ language, disabled, onPlay }: { language: Language; disabled: boolean; onPlay: () => void }) {
  const say = speaker(language);
  return (
    <section className="m-home">
      <LineUp />
      <div>
        <p className="m-kicker">{say("isNew")}</p>
        <h2>{say("name")}</h2>
        <p>{say("tagline")}</p>
        <button type="button" className="m-btn" disabled={disabled} onClick={onPlay}>{say("play")}</button>
      </div>
    </section>
  );
}
