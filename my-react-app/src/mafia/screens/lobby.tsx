import { useMemo, useState } from "react";
import { Settings2, X } from "lucide-react";
import SharePanel from "../../components/lobby/share-panel";
import useDistinctLooks from "../../hooks/use-distinct-looks";
import type { Language } from "../../lib/i18n";
import type { Player } from "../../types/player";
import { CHARACTERS } from "../../types/session";
import { roleArt, TOWN, townArt } from "../art/cast";
import Portrait from "../art/portrait";
import { balancedRoles, MIN_MAFIA_PLAYERS, ROLES, settingsProblem, totalRoles } from "../rules";
import type { MafiaActions } from "../store";
import type { Say } from "../text";
import type { MafiaSettings, MafiaState, Role } from "../types";
import { CardGrid, Heading, PlayerCard } from "./parts";
import SettingsForm from "./settings-form";

interface LobbyProps {
  say: Say;
  language: Language;
  roomCode: string;
  state: MafiaState;
  seats: Player[];
  myId: string;
  busy: boolean;
  speakingIds: readonly string[];
  actions: MafiaActions;
  onToggleReady: () => void;
  onStart: () => void;
  onRemove: (playerId: string) => void;
  onSetCharacter: (characterId: string) => void;
}

const COUNT_OF = { mafia: "mafia_count", doctor: "doctor_count", investigator: "investigator_count", citizen: "citizen_count" } as const;

export default function Lobby({
  say, language, roomCode, state, seats, myId, busy, speakingIds, actions, onToggleReady, onStart, onRemove, onSetCharacter,
}: LobbyProps) {
  const { settings, hostId } = state;
  // The room's own list hears about looks and readiness first.
  const players = state.players.map((player) => {
    const seat = seats.find((entry) => entry.id === player.id);
    return seat ? { ...player, characterId: seat.characterId, ready: seat.isReady } : player;
  });
  const isHost = hostId === myId;
  const me = players.find((player) => player.id === myId);
  const total = totalRoles(settings);
  const missing = total - players.length;
  const notReady = players.filter((player) => !player.ready).map((player) => player.name);
  const ownSeat = useMemo(() => [myId], [myId]);
  useDistinctLooks(seats, ownSeat, onSetCharacter);

  const status =
    missing > 0 ? say("waitingPlayers", { count: missing })
      : notReady.length > 0 ? say("waitingReady", { names: notReady.join(language === "ar" ? "، " : ", ") })
        : isHost ? null : say("waitingHost");

  return (
    <>
      <div className="m-page is-wide m-lobby">
        <div>
          <Heading kicker={say("players", { count: `${players.length}/${total}` })} title={say("lobbyTitle")}>{say("lobbyHint")}</Heading>
          <CardGrid count={total}>
            {players.map((player, index) => (
              <div key={player.id} className="m-seat">
                <PlayerCard
                  player={player} say={say} order={index} isMe={player.id === myId} isHost={player.id === hostId}
                  speaking={speakingIds.includes(player.id)}
                  note={<span className={player.ready ? "m-good" : ""}>{say(player.ready ? "ready" : "notReady")}</span>}
                  badge={player.id === myId ? say("you") : undefined}
                />
                {isHost && player.id !== myId && (
                  <button type="button" className="m-remove" aria-label={say("remove", { name: player.name })} onClick={() => onRemove(player.id)}><X size={14} /></button>
                )}
              </div>
            ))}
            {Array.from({ length: Math.max(0, missing) }, (_, index) => (
              <div key={`empty-${index}`} className="m-card is-empty"><span className="m-card-art">?</span><span className="m-card-name">{say("emptySeat")}</span></div>
            ))}
          </CardGrid>

          <section className="m-panel">
            <h2>{say("yourCharacter")}{me && <small>{TOWN[me.characterId]?.job[language === "ar" ? 1 : 0]}</small>}</h2>
            <div className="m-strip">
              {CHARACTERS.map(({ id }) => {
                const taken = players.some((player) => player.characterId === id && player.id !== myId);
                return (
                  <button
                    key={id} type="button" aria-pressed={me?.characterId === id} aria-label={TOWN[id].job[language === "ar" ? 1 : 0]}
                    className={taken ? "is-taken" : ""} disabled={taken} onClick={() => onSetCharacter(id)}
                  >
                    <Portrait art={townArt(id)} />
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <aside>
          <SharePanel roomCode={roomCode} language={language} />
          <CardsInPlay say={say} settings={settings} seated={players.length} isHost={isHost} busy={busy} onSave={actions.saveSettings} />
        </aside>
      </div>

      <div className="m-dock">
        {status && <p role="status">{status}</p>}
        {isHost && missing !== 0 && players.length >= MIN_MAFIA_PLAYERS && (
          <button type="button" className="m-btn is-quiet" disabled={busy} onClick={() => void actions.saveSettings({ ...settings, ...balancedRoles(players.length, settings) })}>
            {say("fitCards", { count: players.length })}
          </button>
        )}
        <button type="button" className={`m-btn ${me?.ready ? "is-quiet" : ""}`} onClick={onToggleReady}>{say(me?.ready ? "notReadyAnymore" : "imReady")}</button>
        {isHost && (
          <button type="button" className="m-btn is-blood" disabled={busy || missing !== 0 || notReady.length > 0} onClick={onStart}>{say(busy ? "starting" : "start")}</button>
        )}
      </div>
    </>
  );
}

interface CardsProps { say: Say; settings: MafiaSettings; seated: number; isHost: boolean; busy: boolean; onSave: (settings: MafiaSettings) => Promise<boolean> }

/** What everybody may know before the start: which cards exist, and the rules. Never who gets them. */
function CardsInPlay({ say, settings, seated, isHost, busy, onSave }: CardsProps) {
  const [draft, setDraft] = useState<MafiaSettings | null>(null);
  if (draft) {
    return (
      <section className="m-panel">
        <SettingsForm say={say} value={draft} seated={seated} onChange={setDraft} />
        <div className="m-actions">
          <button type="button" className="m-btn is-quiet" onClick={() => setDraft(null)}>{say("cancel")}</button>
          <button type="button" className="m-btn" disabled={busy || settingsProblem(draft, seated) !== null} onClick={() => void onSave(draft).then((ok) => ok && setDraft(null))}>{say("save")}</button>
        </div>
      </section>
    );
  }
  const yesNo = (value: boolean) => say(value ? "yes" : "no");
  return (
    <section className="m-panel">
      <h2>
        {say("cardsInPlay")}
        {isHost && <button type="button" className="m-link" onClick={() => setDraft(settings)}><Settings2 size={16} />{say("change")}</button>}
      </h2>
      <ul className="m-deck">
        {ROLES.filter((role) => settings[COUNT_OF[role]] > 0).map((role: Role) => (
          <li key={role} className={`is-${role}`}>
            <Portrait art={roleArt(role, role === "citizen" ? "compass" : "mask")} />
            <strong>{settings[COUNT_OF[role]]}</strong>
            <span>{say(`roles_${role}`)}</span>
          </li>
        ))}
      </ul>
      <dl className="m-facts">
        <div><dt>{say("discussion")}</dt><dd>{say("seconds", { count: settings.discussion_seconds })}</dd></div>
        <div><dt>{say("voting")}</dt><dd>{say("seconds", { count: settings.voting_seconds })}</dd></div>
        <div><dt>{say("night")}</dt><dd>{say("seconds", { count: settings.night_seconds })}</dd></div>
        <div><dt>{say("revote")}</dt><dd>{say("seconds", { count: settings.revote_seconds })}</dd></div>
        <div><dt>{say("revealRole")}</dt><dd>{yesNo(settings.reveal_role)}</dd></div>
        {settings.doctor_count > 0 && <>
          <div><dt>{say("doctorSelf")}</dt><dd>{yesNo(settings.doctor_self)}</dd></div>
          <div><dt>{say("doctorRepeat")}</dt><dd>{yesNo(settings.doctor_repeat)}</dd></div>
        </>}
        <div><dt>{say("tieRule")}</dt><dd>{say(settings.tie_rule === "random" ? "tieRandom" : "tieNobody")}</dd></div>
      </dl>
    </section>
  );
}
