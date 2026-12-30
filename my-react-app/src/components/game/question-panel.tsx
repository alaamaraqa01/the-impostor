import Button from "../shared/button";
import { t, tf, type Language } from "../../lib/i18n";

interface QuestionPanelProps {
  language: Language;
  /** Null once everybody has asked. */
  asker: string | null;
  /** Null while the asker still has to choose someone at the table. */
  target: string | null;
  rule?: string;
  busy: boolean;
  onFinished: () => void;
  onVote: () => void;
  /** Whether the table may go to the vote before everybody has asked. */
  canSkip?: boolean;
}

/** One question at a time, for a table that shares one device. */
export default function QuestionPanel({
  language,
  asker,
  target,
  rule,
  busy,
  onFinished,
  onVote,
  canSkip = false,
}: QuestionPanelProps) {
  if (!asker) {
    return (
      <section className="panel mx-auto mt-6 w-full max-w-xl p-6 text-center">
        <h2 className="text-xl font-bold text-[var(--text)]">{t(language, "allAsked")}</h2>
        <p className="mt-2 text-[var(--muted)]">{t(language, "allAskedHint")}</p>
        <Button fullWidth className="mt-5" onClick={onVote} disabled={busy}>
          {t(language, busy ? "wait" : "startVote")}
        </Button>
      </section>
    );
  }

  return (
    <section className="panel mx-auto mt-6 w-full max-w-xl p-6 text-center">
      <h2 className="text-2xl font-black text-[var(--text)]" aria-live="polite">
        {target ? (
          <>
            <span className="text-[var(--ask-soft)]">{asker}</span> {t(language, "asks")}{" "}
            <span className="text-[var(--asked-soft)]">{target}</span>
          </>
        ) : (
          tf(language, "whoWillAsk", { name: asker })
        )}
      </h2>
      {rule && <p className="mt-2 text-sm text-[var(--muted)]">{rule}</p>}
      {target && (
        <Button fullWidth className="mt-5" onClick={onFinished} disabled={busy}>
          {busy ? t(language, "wait") : tf(language, "finishedAsking", { name: asker })}
        </Button>
      )}
      {canSkip && (
        <Button variant="outline" fullWidth className="mt-3" onClick={onVote} disabled={busy}>
          {t(language, "endDiscussion")}
        </Button>
      )}
    </section>
  );
}
