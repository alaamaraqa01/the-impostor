import { useState } from "react";
import { roleArt } from "../art/cast";
import Portrait from "../art/portrait";
import { roleName } from "../text";
import type { MatchView } from "./game-context";
import { Countdown, Heading, RoleDetails } from "./parts";

/** The sealed card. It opens only when tapped, and closes again once the player knows their role. */
export default function RoleReveal({ view }: { view: MatchView }) {
  const { say, me, state, myId, match, offsetMs, busy, actions } = view;
  const [open, setOpen] = useState(false);
  const mine = state.players.find((player) => player.id === myId);
  const living = state.players.filter((player) => player.alive);
  const shown = open && !me.confirmed;

  return (
    <div className={`m-stage m-reveal ${shown ? `is-open is-${me.role}` : ""}`}>
      <div className="m-rays" aria-hidden="true" />
      <Heading title={shown ? roleName(say, me.role) : say("sealed")}>{shown ? null : say(me.confirmed ? "roleHidden" : "tapToOpen")}</Heading>

      <button type="button" className="m-flip" disabled={me.confirmed} aria-label={say("sealed")} onClick={() => setOpen(true)}>
        <span className="m-flip-inner">
          <span className="m-flip-back"><i>M</i></span>
          <span className="m-flip-front">{shown && mine && <Portrait art={roleArt(me.role, mine.characterId)} label={roleName(say, me.role)} />}</span>
        </span>
      </button>

      {shown && (
        <div className="m-reveal-text">
          <RoleDetails role={me.role} say={say} />
          <button type="button" className="m-btn" disabled={busy} onClick={() => void actions.confirmRole()}>{say("understood")}</button>
        </div>
      )}
      <div className="m-reveal-foot">
        <Countdown startedAt={match.startedAt} endsAt={match.endsAt} offsetMs={offsetMs} />
        <p role="status">{say("waitingConfirm", { done: living.filter((player) => player.ready).length, total: living.length })}</p>
      </div>
    </div>
  );
}
