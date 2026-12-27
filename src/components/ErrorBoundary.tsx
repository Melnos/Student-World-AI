import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

type Props = {
  children: ReactNode;
  scope?: "root" | "page";
  resetKey?: string;
  onReset?: () => void;
};

type State = {
  hasError: boolean;
};

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("UI boundary caught error:", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isRoot = this.props.scope === "root";
    return (
      <section className={`error-fallback ${isRoot ? "is-root" : ""}`} role="alert">
        <div className="error-fallback-card">
          <span className="error-fallback-icon material-symbols-outlined" aria-hidden="true">
            shield_with_heart
          </span>
          <h2>Un affichage a rencontré un imprévu</h2>
          <p>
            Pas d’inquiétude : tes données sont en sécurité. Recharge cette vue pour reprendre ton travail.
          </p>
          <div className="error-fallback-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                this.setState({ hasError: false });
                this.props.onReset?.();
              }}
            >
              Recharger la vue
            </button>
            {isRoot && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => window.location.reload()}
              >
                Actualiser l’application
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }
}
