import { roleArt } from "../art/cast";
import Portrait from "../art/portrait";
import type { Say } from "../text";
import type { MafiaPlayer } from "../types";
import type { MatchView } from "./game-context";
import { CardGrid, PlayerCard } from "./parts";

const fate = (say: Say, player: MafiaPlayer) => {
  if (player.alive) return say("survived");
  if (player.diedBy === "left") return say("outLeft");
  return say(player.diedBy === "vote" ? "outVote" : "outNight", { round: player.diedRound ?? 0 });
};

export default function Victory({ view }: { view: MatchView }) {
  const { say, state, match, me, myId, isHost, busy, actions } = view;
  const mafiaWon = match.winner === "mafia";
  const winners = state.players.filter((player) => (player.role === "mafia") === mafiaWon);
  const iWon = (me.role === "mafia") === mafiaWon;

  return (
    <div className={`m-stage m-victory ${mafiaWon ? "is-mafia" : "is-town"}`}>
      <div className="m-rays" aria-hidden="true" />
      <div className="m-embers" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 9) * 0.55}s` }} />)}</div>
      <p className="m-kicker">{say(iWon ? "youWon" : "youLost")}</p>
      <h1 role="status">{say(mafiaWon ? "mafiaWins" : "citizensWin")}</h1>
      <p className="m-lead">{say(mafiaWon ? "mafiaWinsHint" : "citizensWinHint")}</p>
      <div className="m-winners" aria-hidden="true">
        {winners.slice(0, 7).map((player) => player.role && <Portrait key={player.id} art={roleArt(player.role, player.characterId)} />)}
      </div>
      <p className="m-score"><span>{say("rounds")}: {match.round}</span><span>{say("score", state.wins)}</span></p>

      <section className="m-who">
        <h2>{say("allRoles")}</h2>
        <CardGrid count={state.players.length}>
          {state.players.map((player, index) => (
            <div key={player.id} className="m-result">
              <PlayerCard player={player} say={say} order={index} showRole badge={player.id === myId ? say("you") : undefined} />
              <p>{fate(say, player)}</p>
              {player.stats && (
                <dl>
                  <div><dt>{say("statVotes")}</dt><dd>{player.stats.votes}</dd></div>
                  {player.role !== "mafia" && <div><dt>{say("statHits")}</dt><dd>{player.stats.hits}</dd></div>}
                  {player.role === "doctor" && <div><dt>{say("statSaves")}</dt><dd>{player.stats.successes}</dd></div>}
                  {player.role === "investigator" && <div><dt>{say("statFound")}</dt><dd>{player.stats.successes}</dd></div>}
                </dl>
              )}
            </div>
          ))}
        </CardGrid>
      </section>

      <div className="m-dock">
        {isHost ? (
          <>
            <button type="button" className="m-btn is-quiet" disabled={busy} onClick={() => void actions.backToLobby()}>{say("toLobby")}</button>
            <button type="button" className="m-btn" disabled={busy} onClick={() => void actions.start()}>{say("again")}</button>
          </>
        ) : <p>{say("waitingHostNext")}</p>}
      </div>
    </div>
  );
}
