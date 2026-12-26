import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F9FA] dark:bg-[#202124] p-6">
          <div className="max-w-md w-full rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] p-8 text-center shadow-sm">
            <h1 className="text-xl font-semibold text-[#202124] dark:text-[#E8EAED]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#5F6368] dark:text-[#9AA0A6]">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 text-sm font-medium rounded-lg bg-[#1A73E8] text-white hover:bg-[#1765CC] transition-colors cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
