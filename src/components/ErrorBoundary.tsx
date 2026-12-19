import React from 'react';
import { AlertTriangle, Home, LayoutDashboard, RefreshCw } from 'lucide-react';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionTitle?: string;
  resetKeys?: unknown[];
  onReset?: () => void;
  onBackToHome?: () => void;
  compact?: boolean;
  silent?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function haveResetKeysChanged(prevKeys?: unknown[], nextKeys?: unknown[]): boolean {
  if (!prevKeys && !nextKeys) return false;
  if (!prevKeys || !nextKeys) return true;
  if (prevKeys.length !== nextKeys.length) return true;
  for (let i = 0; i < prevKeys.length; i += 1) {
    if (!Object.is(prevKeys[i], nextKeys[i])) return true;
  }
  return false;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error
        ? error.message || 'An unexpected interface error occurred.'
        : typeof error === 'string' && error.trim()
        ? error
        : 'An unexpected interface error occurred.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    const label = this.props.sectionTitle || 'Admin Portal';
    console.error(`[ErrorBoundary:${label}] Caught render error:`, error, info?.componentStack || '');

    const msg = error instanceof Error ? error.message : String(error || '');
    const isStaleChunkError =
      /Failed to fetch dynamically imported module/i.test(msg) ||
      /Importing a module script failed/i.test(msg) ||
      /error loading dynamically imported module/i.test(msg) ||
      /ChunkLoadError/i.test(msg) ||
      /Loading chunk \d+ failed/i.test(msg);

    if (isStaleChunkError && !import.meta.env.DEV && typeof window !== 'undefined') {
      try {
        const key = 'oneclick_chunk_reload_ts_v1';
        const now = Date.now();
        const lastTs = Number(window.sessionStorage.getItem(key) || '0');
        if (!lastTs || now - lastTs >= 30_000) {
          window.sessionStorage.setItem(key, String(now));
          window.location.reload();
        }
      } catch {
        // Never force reload loop when storage is blocked
      }
    }
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && haveResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  handleResetSection = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    if (this.props.onReset) {
      try {
        this.props.onReset();
      } catch {
        // Ignore secondary callback errors inside recovery action
      }
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.silent) {
      return null;
    }

    const title = this.props.sectionTitle || 'Operator / ISP Admin Portal';
    const compact = Boolean(this.props.compact);

    return (
      <div
        className={
          compact
            ? 'w-full rounded-2xl border border-[#F96302]/40 bg-[#0B1736]/95 p-6 text-white shadow-2xl backdrop-blur-xl'
            : 'flex min-h-screen w-full items-center justify-center bg-[#060D1F] px-4 py-10 text-white'
        }
      >
        <div className="mx-auto w-full max-w-lg rounded-2xl border border-white/15 bg-[#0F1C3F]/90 p-6 shadow-2xl backdrop-blur-xl">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#F96302]/40 bg-[#F96302]/15 text-[#FF8533]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF8533]">
                Recovery Mode Active
              </p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-white">
                {title} hit a temporary display error
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                Your session and database records are safe. Retry loading this view or return to the dashboard.
              </p>
            </div>
          </div>

          {this.state.errorMessage ? (
            <div className="mt-4 rounded-xl border border-white/10 bg-[#060D1F]/90 px-3.5 py-2.5 text-xs text-slate-300">
              <span className="font-semibold text-[#FF8533]">Details: </span>
              <span className="break-words">{this.state.errorMessage}</span>
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F96302] px-4 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-[#e55a02]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Panel
            </button>

            {this.props.onReset ? (
              <button
                type="button"
                onClick={this.handleResetSection}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15"
              >
                <LayoutDashboard className="h-3.5 w-3.5 text-[#FF8533]" />
                Return to Overview
              </button>
            ) : null}

            {this.props.onBackToHome ? (
              <button
                type="button"
                onClick={this.props.onBackToHome}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#060D1F]/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              >
                <Home className="h-3.5 w-3.5" />
                Back to Website Home
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
