import Button from "../shared/button";
import { t, type Language } from "../../lib/i18n";

interface DiscussionPanelProps {
  language: Language;
  loading: boolean;
  onEnd: () => void;
}

/** Only the host sees this. */
export default function DiscussionPanel({ language, loading, onEnd }: DiscussionPanelProps) {
  return (
    <div className="mx-auto mt-6 w-full max-w-md">
      <Button fullWidth onClick={onEnd} disabled={loading}>
        {t(language, loading ? "wait" : "endDiscussion")}
      </Button>
    </div>
  );
}
