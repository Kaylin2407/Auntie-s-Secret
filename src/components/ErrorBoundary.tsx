import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  override render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Something went wrong while loading this view.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'Access permission error. Please sign in with an authorized account or check your Firestore rules.';
      }
      return (
        <div className="min-h-screen bg-[#FFF5D6] text-[#173B20] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#06451E]/15 p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#06451E]">
              Unable to complete request
            </h1>
            <p className="mt-2 text-sm text-[#173B20]/75 leading-relaxed">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#06451E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B20] transition-colors"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Return to Storefront</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
