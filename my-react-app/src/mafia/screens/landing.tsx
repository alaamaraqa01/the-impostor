import "../mafia.css";
import type { Language } from "../../lib/i18n";
import { speaker } from "../text";
import LineUp from "./line-up";

/** What Mafia is, above the form for the name and the room. */
export default function Landing({ language }: { language: Language }) {
  const say = speaker(language);
  return (
    <div className="m-landing">
      <LineUp />
      <div className="m-landing-text">
        <h1>{say("name")}</h1>
        <p className="m-tagline">{say("tagline")}</p>
        <p>{say("intro")}</p>
      </div>
    </div>
  );
}
