import type { EditableSettings } from "../shared/settings-fields";
import { t, type Language } from "../../lib/i18n";

interface SetupReviewProps {
  language: Language;
  settings: EditableSettings;
  modeLabel: string;
  playersLabel: string;
}

export default function SetupReview({ language, settings, modeLabel, playersLabel }: SetupReviewProps) {
  const isPassPlay = settings.gameMode === "pass_play";
  const rows: [label: string, value: string][] = [
    [t(language, "summaryMode"), modeLabel],
    [t(language, "summaryCapacity"), String(settings.maxPlayers)],
    [t(language, "summaryImpostors"), String(settings.impostorCount)],
    [t(language, "summaryGames"), String(settings.gamesCount)],
  ];
  if (!isPassPlay) {
    rows.push(
      [t(language, "discussionTimer"), `${settings.discussionSeconds}s`],
      [t(language, "votingTimer"), `${settings.votingSeconds}s`]
    );
  }
  rows.push([t(language, "summaryPlayers"), playersLabel]);

  return (
    <section className="panel phase-enter mt-8 space-y-3 p-6">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-4 border-b border-white/5 py-3 last:border-b-0"
        >
          <span className="text-sm text-[var(--muted)]">{label}</span>
          <span className="font-bold text-[var(--text)]">{value}</span>
        </div>
      ))}
      <p className="pt-2 text-sm text-[var(--muted)]">
        {t(language, isPassPlay ? "passPlayReviewHint" : "onlineReviewHint")}
      </p>
    </section>
  );
}
