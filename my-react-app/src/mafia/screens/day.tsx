import { useState } from "react";
import { Check, Eye } from "lucide-react";
import { blockedReason, isVote } from "../rules";
import type { MafiaTextKey } from "../text";
import type { MafiaPhase } from "../types";
import type { MatchView } from "./game-context";
import { CardGrid, Countdown, Heading, PlayerCard } from "./parts";

const TEXT: Partial<Record<MafiaPhase, [title: MafiaTextKey, hint: MafiaTextKey]>> = {
  discussion: ["discussTitle", "discussHint"],
  "revote-talk": ["revoteTalkTitle", "revoteTalkHint"],
  voting: ["voteTitle", "voteHint"],
  revoting: ["revoteTitle", "voteHint"],
};

/** Talking and voting: the same faces, and during a vote they can be chosen. */
export default function Day({ view }: { view: MatchView }) {
  const { say, state, match, me, myId, offsetMs, busy, speakingIds, actions, nameOf } = view;
  const [choice, setChoice] = useState<string | null>(null);
  const [title, hint] = TEXT[match.phase] ?? ["discussTitle", "discussHint"];
  const voting = isVote(match.phase);
  const canVote = voting && me.alive && !me.vote;
  const living = state.players.filter((player) => player.alive);
  const out = state.players.filter((player) => !player.alive);
  const tied = match.phase === "revote-talk" || match.phase === "revoting" ? (match.candidates ?? []) : null;
  // If the chosen player left the room, the choice is void.
  const chosen = living.some((player) => player.id === choice) ? choice : null;

  return (
    <div className={`m-stage m-day ${voting ? "is-voting" : ""}`}>
      <Heading kicker={say("dayNumber", { round: match.round })} title={say(title)}>{say(hint)}</Heading>
      <Countdown startedAt={match.startedAt} endsAt={match.endsAt} offsetMs={offsetMs} large />
      {!me.alive && <p className="m-spectator"><Eye size={18} aria-hidden="true" />{say("spectator")}</p>}

      <CardGrid count={living.length}>
        {living.map((player, index) => (
          <PlayerCard
            key={player.id} player={player} say={say} order={index} isMe={player.id === myId} isHost={player.id === state.hostId}
            speaking={speakingIds.includes(player.id)}
            selected={voting && (me.vote ?? chosen) === player.id}
            blocked={canVote ? blockedReason(match, me, state.settings, myId, player) !== null : tied !== null && !tied.includes(player.id)}
            badge={voting && player.voted ? <><Check size={13} strokeWidth={3} aria-hidden="true" />{say("voted")}</> : undefined}
            onSelect={canVote ? () => setChoice(player.id) : undefined}
            disabled={busy}
          />
        ))}
      </CardGrid>

      {out.length > 0 && (
        <section className="m-graves">
          <h2>{say("out")}</h2>
          <CardGrid count={20}>{out.map((player) => <PlayerCard key={player.id} player={player} say={say} showRole isMe={player.id === myId} />)}</CardGrid>
        </section>
      )}

      {voting && (
        <div className="m-dock">
          <p role="status">{say("votedCount", { done: living.filter((player) => player.voted).length, total: living.length })}</p>
          {canVote && (
            <button type="button" className="m-btn is-blood" disabled={!chosen || busy} onClick={() => chosen && void actions.vote(chosen)}>
              {chosen ? say("confirmVote", { name: nameOf(chosen) }) : say("chooseSomeone")}
            </button>
          )}
          {me.alive && me.vote && <p className="m-good">{say("voteSaved", { name: nameOf(me.vote) })}</p>}
        </div>
      )}
    </div>
  );
}
