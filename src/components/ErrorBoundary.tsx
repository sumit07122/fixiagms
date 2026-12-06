import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react';
import { captureClientException } from '../lib/observability';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: string;
  resetKey?: string;
  compact?: boolean;
  onNavigateSafe?: () => void;
  safeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatErrorMessage(error: Error): string {
  try {
    const parsed = JSON.parse(error.message) as {
      error?: string;
      operationType?: string;
      path?: string;
    };
    if (parsed && parsed.error && parsed.operationType) {
      return `Unable to complete action (${parsed.operationType}): ${parsed.error}`;
    }
  } catch {
    // Plain error message
  }
  return error.message || 'An unexpected application error occurred.';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatErrorMessage(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    captureClientException(error, {
      scope: this.props.scope ?? 'app_root',
      componentStack: info.componentStack ?? '',
    });
    console.error(`Unhandled UI Error (${this.props.scope ?? 'app_root'}):`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      const containerClass = this.props.compact
        ? 'min-h-[55vh] flex items-center justify-center p-4 sm:p-6'
        : 'min-h-screen flex items-center justify-center bg-[#F5F7FA] dark:bg-[#0B0F14] p-6';

      return (
        <div
          className={containerClass}
          data-testid="route-error-boundary"
          data-error-scope={this.props.scope ?? 'app_root'}
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DCE4EC] dark:border-[#24303E] bg-white/95 dark:bg-[#11171F]/95 backdrop-blur-md shadow-xl p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="h-11 w-11 rounded-2xl bg-red-500/12 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.14em] text-red-600 dark:text-red-400">
                  {this.props.scope ? `${this.props.scope} Recovery` : 'Workspace Recovery'}
                </p>
                <h1 className="text-lg font-bold text-[#0B0F14] dark:text-[#F5F7FA] mt-0.5">
                  This view ran into a problem
                </h1>
                <p className="text-xs text-[#5A6778] dark:text-[#8B97A8] mt-1">
                  Your saved gym data is safe. Retry this screen or return to a working section.
                </p>
              </div>
            </div>

            <div className="text-xs text-[#2B3746] dark:text-[#CBD5E1] bg-[#F5F7FA] dark:bg-[#0B0F14] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-3.5 font-mono break-words">
              {this.state.message}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-testid="error-boundary-retry-btn"
                onClick={this.handleReset}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6FF3D] hover:bg-[#b8f22f] text-[#0B0F14] px-4 py-2.5 text-sm font-bold transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try Again
              </button>

              {this.props.onNavigateSafe ? (
                <button
                  type="button"
                  data-testid="error-boundary-safe-btn"
                  onClick={() => {
                    this.handleReset();
                    this.props.onNavigateSafe?.();
                  }}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE4EC] dark:border-[#2A3644] bg-white dark:bg-[#161E29] hover:bg-[#F5F7FA] dark:hover:bg-[#1E2936] text-[#0B0F14] dark:text-[#F5F7FA] px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Home className="h-4 w-4" aria-hidden="true" />
                  {this.props.safeLabel ?? 'Go Home'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE4EC] dark:border-[#2A3644] bg-white dark:bg-[#161E29] hover:bg-[#F5F7FA] dark:hover:bg-[#1E2936] text-[#0B0F14] dark:text-[#F5F7FA] px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reload App
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function DevOnlyCrashProbe({ scope }: { scope: string }) {
  const { search } = useLocation();
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(search);
    if (params.get('__test_crash') === '1') {
      throw new Error(`Simulated route crash inside ${scope} for recovery verification.`);
    }
  }
  return null;
}

export function RouteErrorBoundary({
  children,
  scope,
  safeRoute = '/',
  safeLabel = 'Return Home',
  compact = false,
}: {
  children: ReactNode;
  scope: string;
  safeRoute?: string;
  safeLabel?: string;
  compact?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <ErrorBoundary
      scope={scope}
      resetKey={`${location.pathname}${location.search}`}
      compact={compact}
      safeLabel={safeLabel}
      onNavigateSafe={() => navigate(safeRoute, { replace: true })}
    >
      {import.meta.env.DEV && <DevOnlyCrashProbe scope={scope} />}
      {children}
    </ErrorBoundary>
  );
}
