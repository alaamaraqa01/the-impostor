import Button from "../shared/button";
import type { VotingStatus } from "../../types/game";
import type { Player } from "../../types/player";
import { t, type Language } from "../../lib/i18n";

interface VotingPanelProps {
  language: Language;
  players: Player[];
  votingStatus: VotingStatus | null;
  myVote: string | null;
  selectedVote: string | null;
  submitting: boolean;
  onSubmit: () => void;
}

export default function VotingPanel({
  language,
  players,
  votingStatus,
  myVote,
  selectedVote,
  submitting,
  onSubmit,
}: VotingPanelProps) {
  const voted = votingStatus?.voted_count ?? 0;
  const total = votingStatus?.total_players ?? players.length;
  const suspect = players.find((player) => player.id === selectedVote);
  const unchanged = myVote !== null && myVote === selectedVote;

  return (
    <section className="panel phase-enter mx-auto mt-6 w-full max-w-2xl p-6">
      <div className="flex items-center justify-between gap-3 text-sm text-[var(--muted)]">
        <span>{t(language, "votesIn")}</span>
        <strong className="text-lg text-[var(--gold-soft)]" dir="ltr">
          {voted} / {total}
        </strong>
      </div>
      <div className="meter mt-2" aria-hidden="true">
        <span style={{ width: `${total ? (voted / total) * 100 : 0}%` }} />
      </div>

      <p className="mt-5 text-center text-lg text-[var(--text)]" aria-live="polite">
        {suspect ? (
          <>
            {t(language, "yourSuspect")}: <strong>{suspect.name}</strong>
          </>
        ) : (
          t(language, "voteFirst")
        )}
      </p>

      <Button
        fullWidth
        className="mt-4"
        onClick={onSubmit}
        disabled={!suspect || unchanged || submitting}
      >
        {submitting ? t(language, "saving") : t(language, myVote ? "voteUpdate" : "voteConfirm")}
      </Button>

      <p className={`mt-3 text-center text-sm ${myVote ? "text-[var(--speak)]" : "text-[var(--muted)]"}`}>
        {t(language, myVote ? "voteRecorded" : "votePrivate")}
      </p>
    </section>
  );
}
