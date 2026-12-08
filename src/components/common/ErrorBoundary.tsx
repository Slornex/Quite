import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Last-resort crash guard: without it a render error unmounts the whole tree
 * and leaves a blank window. Shows a minimal themed fallback with a reload.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Quite crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-4 bg-th-main text-th-text p-8 text-center">
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="text-sm text-th-muted max-w-md break-words">
          {this.state.error.message || 'An unexpected error occurred.'}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-lg bg-th-cta text-th-cta-text text-sm font-medium hover:bg-th-cta-hover transition-colors cursor-pointer"
        >
          Reload Quite
        </button>
      </div>
    );
  }
}
