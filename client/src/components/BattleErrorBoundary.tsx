import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useMultiplayerStore } from '../store/multiplayerStore';

interface BattleErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface BattleErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class BattleErrorBoundary extends Component<
  BattleErrorBoundaryProps,
  BattleErrorBoundaryState
> {
  constructor(props: BattleErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): BattleErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error?.message || 'Erro inesperado ao renderizar a cena de batalha.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[BattleErrorBoundary] Erro capturado na batalha:', error, info);
  }

  componentDidUpdate(prevProps: BattleErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleResync = () => {
    const mp = useMultiplayerStore.getState();
    this.setState({ hasError: false, errorMessage: '' });
    if (mp.mode === 'multiplayer' && mp.roomCode) {
      void mp.manualSync();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/50 bg-slate-900/95 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/40 bg-rose-500/20 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-lg font-black text-rose-200">
              Falha ao Renderizar o Combate
            </h2>
            <p className="mt-2 rounded-lg border border-white/10 bg-slate-950/80 p-3 font-mono text-xs text-slate-300 break-words">
              {this.state.errorMessage}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleResync}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-400 transition"
              >
                <RefreshCw className="h-4 w-4" />
                ↻ Ressincronizar Sala
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default BattleErrorBoundary;

