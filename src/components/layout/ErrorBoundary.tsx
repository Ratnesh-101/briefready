import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertCircle } from "../icons";

export type ErrorBoundaryProps = {
  children: ReactNode;
  onReset?: () => void;
};

export type ErrorBoundaryState = {
  hasError: boolean;
};

/**
 * React error boundary around the results workspace so unexpected render
 * failures show a safe recovery card while keeping the user's request text
 * and localStorage state intact.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _errorInfo: ErrorInfo): void {
    // Error boundary isolates render failures without mutating or logging user text.
  }

  handleReset = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section
          className="card error-boundary-card"
          role="alert"
          aria-label="Results error"
        >
          <p className="error-boundary-message">
            <AlertCircle size={18} className="error-boundary-icon" />
            <span>Something broke while showing results. Your text is safe.</span>
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={this.handleReset}
          >
            Reload results
          </button>
        </section>
      );
    }

    return this.props.children;
  }
}
