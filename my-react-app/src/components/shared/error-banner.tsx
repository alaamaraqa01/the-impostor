import { translateMessage, type Language } from "../../lib/i18n";

interface ErrorBannerProps {
  message: string | null | undefined;
  language: Language;
}

export default function ErrorBanner({ message, language }: ErrorBannerProps) {
  if (!message) return null;

  return (
    <p role="alert" className="error-banner my-5 rounded-xl p-3 text-center text-sm">
      {translateMessage(language, message)}
    </p>
  );
}
