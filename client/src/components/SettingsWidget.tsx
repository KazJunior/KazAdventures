import { useState } from 'react';
import { Settings, Volume2, VolumeX } from 'lucide-react';
import { sound } from '../utils/sound';

export function SettingsWidget() {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => sound.isMuted());

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div className="w-56 rounded-2xl border border-white/12 bg-slate-950/90 p-3.5 backdrop-blur-xl shadow-2xl">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            Configurações
          </div>

          <button
            type="button"
            onClick={handleToggleMute}
            className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              muted
                ? 'border-rose-500/35 bg-rose-950/40 text-rose-200'
                : 'border-emerald-400/35 bg-emerald-950/40 text-emerald-200'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
              Efeitos Sonoros
            </span>
            <span className="font-mono text-[10px] uppercase">
              {muted ? 'Mudo' : 'Ativo'}
            </span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          sound.playClick();
          setOpen((v) => !v);
        }}
        title={muted ? 'Configurações (Som mudo)' : 'Configurações de Áudio'}
        className={`relative flex h-11 w-11 items-center justify-center rounded-xl border backdrop-blur-md shadow-xl transition ${
          open
            ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
            : 'border-white/12 bg-slate-950/78 text-slate-300 hover:border-white/30 hover:text-slate-100'
        }`}
      >
        <Settings className={`h-5 w-5 transition-transform ${open ? 'rotate-45' : ''}`} />
        {muted && (
          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-slate-950">
            <VolumeX className="h-2.5 w-2.5" />
          </span>
        )}
      </button>
    </div>
  );
}

export default SettingsWidget;
