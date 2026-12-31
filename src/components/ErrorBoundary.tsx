import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Lightweight React error boundary protecting routes and tool panels from full-app crashes.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[ToolSpear ErrorBoundary]', error, info.componentStack);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <section className="panel-card" role="alert" aria-live="assertive" style={{ margin: '24px 0' }}>
          <h1 style={{ fontSize: '1.35rem', marginBottom: '8px' }}>
            Something went wrong while loading this tool
          </h1>
          <p className="field-hint" style={{ marginBottom: '12px' }}>
            Your files remain inside your browser and were not uploaded. You can reset this view or return to the workspace directory.
          </p>
          {this.state.errorMessage && (
            <p className="field-sub" style={{ marginBottom: '14px' }}>
              Details: {this.state.errorMessage}
            </p>
          )}
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={this.handleReset}>
              Try Again
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => window.location.reload()}
            >
              Reload Page
            </button>
            <Link to="/" className="btn btn-secondary" onClick={this.handleReset}>
              Back to All Workspaces
            </Link>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
