import { Component, type ErrorInfo, type ReactNode } from "react";
import { getStoredLanguage, t } from "../../lib/i18n";
import Button from "./button";

interface Props {
  children: ReactNode;
}

interface State {
  message: string | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { message: null };

  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI error:", error, info);
  }

  render() {
    if (this.state.message) {
      const language = getStoredLanguage();
      return (
        <main className="app-shell">
          <section className="panel p-8">
            <h1 className="text-2xl font-black">{t(language, "crashTitle")}</h1>
            <p className="mt-3 text-[var(--muted)]">{t(language, "crashText")}</p>
            <Button className="mt-5" onClick={() => window.location.reload()}>
              {t(language, "reload")}
            </Button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
