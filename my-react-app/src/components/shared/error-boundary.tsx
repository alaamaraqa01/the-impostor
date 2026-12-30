import { Component, type ErrorInfo, type ReactNode } from "react";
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
      return (
        <main className="app-shell">
          <section className="panel p-8">
            <h1 className="text-2xl font-black">Something went wrong</h1>
            <p className="mt-3 text-[var(--muted)]">
              Your seat is saved. Reload the page to return to the table.
            </p>
            <Button className="mt-5" onClick={() => window.location.reload()}>
              Reload
            </Button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
