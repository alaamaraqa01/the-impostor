import { Scale, ShieldCheck, Sunrise } from "lucide-react";
import { roleArt, townArt } from "../art/cast";
import Portrait from "../art/portrait";
import { mafiaText, roleName } from "../text";
import type { MatchView } from "./game-context";
import { CardGrid, PlayerCard } from "./parts";

/** What the whole town learns after a night or a vote. */
export default function Outcome({ view }: { view: MatchView }) {
  const { say, language, state, match, playerOf } = view;
  const event = match.event;
  if (!event) return null;
  const victim = playerOf(event.userId);
  const night = match.phase === "night-result";
  const kicker = night ? say("wakeUp") : say("dayNumber", { round: match.round });

  if (victim) {
    const line = event.type === "night-kill" ? "killedLine" : event.type === "vote-left" ? "leftLine" : "votedOut";
    return (
      <div className={`m-stage m-outcome is-loss ${night ? "is-night" : ""}`}>
        <p className="m-kicker">{kicker}</p>
        <div className="m-farewell">
          <Portrait art={townArt(victim.characterId)} className="is-before" />
          <Portrait art={event.role ? roleArt(event.role, victim.characterId) : townArt(victim.characterId)} className="is-after" />
          <i className="m-smoke" aria-hidden="true" /><i className="m-smoke" aria-hidden="true" /><i className="m-smoke" aria-hidden="true" />
        </div>
        <h1 role="status">{say(line, { name: victim.name })}</h1>
        <p className={`m-was ${event.role ? `is-${event.role}` : ""}`}>{event.role ? say("wasRole", { role: roleName(say, event.role) }) : say("roleSecret")}</p>
        {event.random && <p className="m-dim">{say("byFate")}</p>}
        <Tally view={view} />
      </div>
    );
  }

  const tied = event.type === "tie";
  const [line, hint] = (
    { "first-night": ["wakeUp", "firstNight"], "night-saved": ["savedLine", "savedHint"], tie: ["tieLine", "tieNext"], "vote-nobody": ["nobodyLine", null] } as const
  )[event.type as "first-night" | "night-saved" | "tie" | "vote-nobody"];
  const Icon = event.type === "first-night" ? Sunrise : event.type === "night-saved" ? ShieldCheck : Scale;
  return (
    <div className={`m-stage m-outcome ${event.type === "night-saved" ? "is-saved" : ""}`}>
      <p className="m-kicker">{kicker}</p>
      <div className="m-emblem"><Icon size={74} strokeWidth={1.2} aria-hidden="true" /></div>
      <h1 role="status">{say(line)}</h1>
      {event.type === "night-saved" && language === "en" && <p className="m-arabic" lang="ar" dir="rtl">{mafiaText.ar.savedLine}</p>}
      {hint && <p className="m-lead">{say(hint)}</p>}
      {tied && (
        <CardGrid count={2}>
          {state.players.filter((player) => match.candidates?.includes(player.id)).map((player, index) => <PlayerCard key={player.id} player={player} say={say} order={index} />)}
        </CardGrid>
      )}
      <Tally view={view} />
    </div>
  );
}

/** How many votes each player got. Who gave them stays secret. */
function Tally({ view: { say, match, nameOf } }: { view: MatchView }) {
  const { tally, automatic = 0 } = match.event ?? {};
  if (!tally?.length) return null;
  return (
    <div className="m-tally">
      <ul>
        {tally.map(({ userId, votes }) => (
          <li key={userId}>
            <span dir="auto">{nameOf(userId)}</span>
            <i style={{ inlineSize: `${(votes / tally[0].votes) * 100}%` }} aria-hidden="true" />
            <strong>{votes === 1 ? say("oneVote") : say("votes", { count: votes })}</strong>
          </li>
        ))}
      </ul>
      {automatic > 0 && <p className="m-dim">{say("automatic", { count: automatic })}</p>}
    </div>
  );
}
