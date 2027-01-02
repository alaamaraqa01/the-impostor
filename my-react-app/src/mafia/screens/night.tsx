import { useState } from "react";
import { Crosshair, ShieldCheck, ShieldPlus, UserSearch } from "lucide-react";
import { agreedTarget, blockedReason, isAwake, type Blocked } from "../rules";
import { mafiaText, type MafiaTextKey } from "../text";
import type { MafiaPhase, MafiaPlayer } from "../types";
import type { MatchView } from "./game-context";
import { CardGrid, Countdown, Heading, NightSky, PlayerCard } from "./parts";

const LINES: Partial<Record<MafiaPhase, MafiaTextKey>> = {
  "night-close": "everyoneCloses",
  "mafia-meet": "mafiaOpens",
  "mafia-pick": "mafiaOpens",
  "mafia-close": "mafiaCloses",
  "doctor-pick": "doctorOpens",
  "doctor-close": "doctorCloses",
  "investigator-pick": "investigatorOpens",
  "investigator-close": "investigatorCloses",
};

/** Every device shows the same line at the same moment. Only the called role sees more than the dark. */
export default function Night({ view }: { view: MatchView }) {
  const { say, language, match, me, offsetMs } = view;
  const line = LINES[match.phase] ?? "everyoneCloses";

  if (!isAwake(match, me)) {
    return (
      <div className="m-stage m-night">
        <NightSky />
        <div key={match.phase} className="m-night-line">
          <p className="m-kicker">{say("nightNumber", { round: match.round })}</p>
          <h1 role="status">{say(line)}</h1>
          {language === "en" && <p className="m-arabic" lang="ar" dir="rtl">{mafiaText.ar[line]}</p>}
          <Countdown startedAt={match.startedAt} endsAt={match.endsAt} offsetMs={offsetMs} large />
          <p className="m-dim">{say(me.alive ? "sleeping" : "ghostNight")}</p>
        </div>
        <Lids closing />
      </div>
    );
  }
  return (
    <div className={`m-stage m-awake is-${me.role}`}>
      <div className="m-awake-clock"><Countdown startedAt={match.startedAt} endsAt={match.endsAt} offsetMs={offsetMs} /></div>
      {match.phase === "mafia-meet" && <Meeting view={view} />}
      {match.phase === "mafia-pick" && <MafiaPick view={view} />}
      {match.phase === "doctor-pick" && <DoctorPick view={view} />}
      {match.phase === "investigator-pick" && <Investigation view={view} />}
      <Lids />
    </div>
  );
}

function Lids({ closing = false }: { closing?: boolean }) {
  return <div className={`m-lids ${closing ? "is-closing" : "is-opening"}`} aria-hidden="true"><i /><i /></div>;
}

function Meeting({ view }: { view: MatchView }) {
  const { say, state, myId } = view;
  const team = state.players.filter((player) => player.role === "mafia" && player.alive);
  return (
    <>
      <Heading kicker={say("mafiaOpens")} title={say(team.length > 1 ? "meetTitle" : "meetAlone")}>{say("meetHint")}</Heading>
      <CardGrid count={team.length}>
        {team.map((player, index) => <PlayerCard key={player.id} player={player} say={say} order={index} showRole note={player.id === myId ? say("you") : undefined} />)}
      </CardGrid>
    </>
  );
}

const WHY: Record<Blocked, MafiaTextKey | null> = { dead: null, self: "blockedSelf", team: "blockedTeam", lastNight: "blockedLastNight", notTied: null };

/** The choice shows at once, and stays if the server accepts it. */
function useChoice({ me, actions }: MatchView) {
  const [pending, setPending] = useState<string | null>(null);
  const choose = async (id: string) => {
    setPending(id);
    await actions.nightAction(id);
    setPending(null);
  };
  return { chosen: pending ?? me.target, choose };
}

interface TargetsProps {
  view: MatchView;
  chosen: string | null;
  disabled?: boolean;
  badge?: (player: MafiaPlayer) => React.ReactNode;
  onChoose: (id: string) => void;
}

function Targets({ view, chosen, disabled, badge, onChoose }: TargetsProps) {
  const { say, state, match, me, myId, busy } = view;
  const living = state.players.filter((player) => player.alive);
  return (
    <CardGrid count={living.length}>
      {living.map((player, index) => {
        const reason = blockedReason(match, me, state.settings, myId, player);
        const why = reason && WHY[reason];
        return (
          <PlayerCard
            key={player.id} player={player} say={say} order={index} isMe={player.id === myId} showRole={reason === "team"}
            selected={chosen === player.id} blocked={reason ? (why ? say(why) : true) : null} badge={badge?.(player)}
            disabled={disabled || busy} onSelect={() => onChoose(player.id)}
          />
        );
      })}
    </CardGrid>
  );
}

function MafiaPick({ view }: { view: MatchView }) {
  const { say, state, myId, nameOf } = view;
  const { chosen, choose } = useChoice(view);
  const team = state.players.filter((player) => player.role === "mafia" && player.alive);
  const agreed = agreedTarget(state.players);
  return (
    <>
      <Heading kicker={say("mafiaOpens")} title={say("pickVictim")}>{team.length > 1 ? say("pickVictimHint") : null}</Heading>
      <p role="status" className={`m-verdict ${agreed ? "is-set" : ""}`}>
        <Crosshair size={18} aria-hidden="true" />{agreed ? say("agreed", { name: nameOf(agreed) }) : say("notAgreed")}
      </p>
      {team.length > 1 && (
        <ul className="m-partners">
          {team.filter((player) => player.id !== myId).map((player) => (
            <li key={player.id}>{player.pick ? say("partnerChose", { name: player.name, target: nameOf(player.pick) }) : say("partnerThinks", { name: player.name })}</li>
          ))}
        </ul>
      )}
      <Targets
        view={view} chosen={chosen} onChoose={(id) => void choose(id)}
        badge={(player) => {
          const partners = team.filter((mate) => mate.id !== myId && mate.pick === player.id).length;
          return partners > 0 ? <><Crosshair size={13} aria-hidden="true" />{partners}</> : undefined;
        }}
      />
    </>
  );
}

function DoctorPick({ view }: { view: MatchView }) {
  const { say, nameOf } = view;
  const { chosen, choose } = useChoice(view);
  return (
    <>
      <Heading kicker={say("doctorOpens")} title={say("pickProtect")}>{say("pickProtectHint")}</Heading>
      <p role="status" className={`m-verdict ${chosen ? "is-set" : ""}`}>
        {chosen ? <ShieldCheck size={18} aria-hidden="true" /> : <ShieldPlus size={18} aria-hidden="true" />}
        {chosen ? say("protecting", { name: nameOf(chosen) }) : say("chooseSomeone")}
      </p>
      <Targets view={view} chosen={chosen} onChoose={(id) => void choose(id)} />
    </>
  );
}

function Investigation({ view }: { view: MatchView }) {
  const { say, me, match, busy, actions, nameOf, playerOf } = view;
  const [choice, setChoice] = useState<string | null>(null);
  const tonight = me.findings.find((finding) => finding.round === match.round);
  const earlier = me.findings.filter((finding) => finding.round !== match.round);
  const subject = playerOf(tonight?.userId);

  return (
    <>
      <Heading kicker={say("investigatorOpens")} title={tonight ? say(tonight.isMafia ? "isMafia" : "isNotMafia", { name: nameOf(tonight.userId) }) : say("pickInvestigate")}>
        {tonight ? null : say("pickInvestigateHint")}
      </Heading>
      {tonight && subject ? (
        <div className={`m-finding ${tonight.isMafia ? "is-guilty" : "is-clear"}`}>
          <PlayerCard player={subject} say={say} />
          <i aria-hidden="true" />
        </div>
      ) : (
        <>
          <Targets view={view} chosen={choice} onChoose={setChoice} />
          <div className="m-dock">
            <button type="button" className="m-btn" disabled={!choice || busy} onClick={() => choice && void actions.nightAction(choice)}>
              <UserSearch size={18} aria-hidden="true" />{choice ? say("investigate", { name: nameOf(choice) }) : say("chooseSomeone")}
            </button>
          </div>
        </>
      )}
      {earlier.length > 0 && (
        <section className="m-known">
          <h2>{say("findings")}</h2>
          <ul>{earlier.map((finding) => <li key={finding.round} className={finding.isMafia ? "is-guilty" : ""}>{say(finding.isMafia ? "isMafia" : "isNotMafia", { name: nameOf(finding.userId) })}</li>)}</ul>
        </section>
      )}
    </>
  );
}
