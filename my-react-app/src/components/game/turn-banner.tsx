import { MessageCircleQuestion, Reply } from "lucide-react";

interface TurnBannerProps {
  tone: "ask" | "asked";
  title: string;
  text: string;
}

/** Shown only to the player who has to do something now. */
export default function TurnBanner({ tone, title, text }: TurnBannerProps) {
  const Icon = tone === "ask" ? MessageCircleQuestion : Reply;
  return (
    <div role="status" className={`turn-banner is-${tone}`}>
      <Icon size={30} aria-hidden="true" />
      <div>
        <p className="text-lg font-black sm:text-xl">{title}</p>
        <p className="text-sm sm:text-base">{text}</p>
      </div>
    </div>
  );
}
