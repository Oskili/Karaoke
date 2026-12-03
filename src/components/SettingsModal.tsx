import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { ProgressEvent, UpdateStatusEvent, YtDlpInfo } from '../types/karaoke';

interface SettingsModalProps {
  open: boolean;
  updateStatus: UpdateStatusEvent;
  ytDlpProgress: ProgressEvent | null;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  updateStatus,
  ytDlpProgress,
  onClose,
  onToast,
}) => {
  const [appVersion, setAppVersion] = useState('1.2.0');
  const [ytDlpInfo, setYtDlpInfo] = useState<YtDlpInfo | null>(null);
  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);
  const [feedUrl, setFeedUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    window.aurasing.getAppVersion().then(setAppVersion);
    window.aurasing.getYtDlpInfo().then(setYtDlpInfo);
    window.aurasing.getUpdateFeedUrl().then(setFeedUrl);
  }, [open]);

  const handleUpdateYtDlp = async () => {
    setUpdatingYtDlp(true);
    try {
      const info = await window.aurasing.updateYtDlp();
      setYtDlpInfo(info);
      onToast(`Motor de YouTube actualizado a ${info.version}`);
    } catch (err) {
      onToast((err as Error).message || 'No se pudo actualizar yt-dlp');
    } finally {
      setUpdatingYtDlp(false);
    }
  };

  const handleCheckAppUpdate = async () => {
    await window.aurasing.setUpdateFeedUrl(feedUrl);
    await window.aurasing.checkAppUpdate(feedUrl);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/[0.1] bg-[#0a0a0c]/95 p-6 text-white shadow-2xl backdrop-blur-2xl focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div>
              <Dialog.Title className="font-serif text-3xl italic tracking-tight text-white">
                Actualizaciones
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-white/50">
                Mantén al día el motor de YouTube y AuraSing conservando todas tus canciones y cuentas.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                aria-label="Cerrar"
                className="p-1.5 text-white/45 transition hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="divide-y divide-white/[0.08]">
            {/* 1. yt-dlp Updater */}
            <div className="py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Motor de YouTube (yt-dlp)</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-white/50">
                    <span>
                      Versión:{' '}
                      <strong className="font-mono text-white/90">
                        {ytDlpInfo?.version || 'Cargando...'}
                      </strong>
                    </span>
                    {ytDlpInfo && (
                      <span className="text-[11px] text-white/40">
                        · {ytDlpInfo.isUserCopy ? 'Actualizable en AppData' : 'Integrado'}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={handleUpdateYtDlp}
                  disabled={updatingYtDlp}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105 disabled:opacity-50"
                >
                  {updatingYtDlp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Actualizar
                </button>
              </div>

              {updatingYtDlp && ytDlpProgress && (
                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono text-[11px] text-white/60">
                    <span>{ytDlpProgress.stage}</span>
                    <span>{ytDlpProgress.pct}%</span>
                  </div>
                  <div className="h-[2px] overflow-hidden bg-white/10">
                    <div
                      className="h-full bg-white transition-all"
                      style={{ width: `${ytDlpProgress.pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 2. App Auto-Updater */}
            <div className="py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-white">Aplicación AuraSing</div>
                  <div className="mt-0.5 text-xs text-white/50">
                    Instalada: <strong className="font-mono text-white/90">v{appVersion}</strong>
                  </div>
                </div>

                {updateStatus.status === 'available' ? (
                  <button
                    onClick={() => window.aurasing.downloadAppUpdate()}
                    className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar v{updateStatus.version}
                  </button>
                ) : updateStatus.status === 'downloaded' ? (
                  <button
                    onClick={() => window.aurasing.installAppUpdate()}
                    className="flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reiniciar e instalar
                  </button>
                ) : (
                  <button
                    onClick={handleCheckAppUpdate}
                    disabled={
                      updateStatus.status === 'checking' || updateStatus.status === 'downloading'
                    }
                    className="flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-1.5 text-xs font-semibold text-white transition hover:border-white disabled:opacity-50"
                  >
                    {updateStatus.status === 'checking' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Buscar actualización
                  </button>
                )}
              </div>

              {updateStatus.message && (
                <div
                  className={`mt-3 flex items-start gap-2 border-l-2 pl-3 text-xs ${
                    updateStatus.status === 'error'
                      ? 'border-rose-400 text-rose-200'
                      : 'border-white/40 text-white/75'
                  }`}
                >
                  {updateStatus.status === 'error' ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white/80" />
                  )}
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {updateStatus.message}
                  </span>
                </div>
              )}

              {updateStatus.status === 'downloading' && typeof updateStatus.progress === 'number' && (
                <div className="mt-3 h-[2px] overflow-hidden bg-white/10">
                  <div
                    className="h-full bg-white transition-all"
                    style={{ width: `${updateStatus.progress}%` }}
                  />
                </div>
              )}

              <div className="mt-4">
                <label className="mb-1 block text-[11px] font-medium text-white/45">
                  Origen de actualizaciones (GitHub{' '}
                  <code className="font-mono text-white/70">usuario/repo</code> o URL)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={feedUrl}
                    onChange={(e) => setFeedUrl(e.target.value)}
                    placeholder="ej. miusuario/aurasing-karaoke"
                    className="min-w-0 flex-1 border-b border-white/15 bg-transparent py-1.5 font-mono text-xs text-white placeholder-white/30 outline-none focus:border-white"
                  />
                  <button
                    onClick={async () => {
                      await window.aurasing.setUpdateFeedUrl(feedUrl);
                      onToast('Origen de actualizaciones guardado');
                    }}
                    className="flex shrink-0 items-center gap-1 text-xs font-semibold text-white/70 transition hover:text-white"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Quiet Footnote */}
          <div className="flex items-start gap-2 border-t border-white/[0.08] pt-4 text-[11px] leading-relaxed text-white/40">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white/45" />
            <span>
              Tus canciones descargadas, pistas separadas con IA, letras editadas y cuentas vinculadas se guardan en <strong className="font-medium text-white/65">AppData</strong> y nunca se pierden al actualizar.
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
