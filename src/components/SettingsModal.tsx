import React, { useEffect, useState } from 'react';
import {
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
  const [appVersion, setAppVersion] = useState('1.1.1');
  const [ytDlpInfo, setYtDlpInfo] = useState<YtDlpInfo | null>(null);
  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);
  const [feedUrl, setFeedUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    window.aurasing.getAppVersion().then(setAppVersion);
    window.aurasing.getYtDlpInfo().then(setYtDlpInfo);
    window.aurasing.getUpdateFeedUrl().then(setFeedUrl);
  }, [open]);

  if (!open) return null;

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-lg rounded-3xl border border-white/15 bg-[#101018]/95 p-6 shadow-2xl backdrop-blur-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <h3 className="text-xl font-extrabold text-white">Actualizaciones sin Reinstalar</h3>
        <p className="mt-1 text-xs text-white/60">
          Mantén al día el motor de YouTube y AuraSing conservando todas tus canciones, letras y cuentas.
        </p>

        {/* 1. yt-dlp Updater */}
        <div className="mt-5 rounded-2xl border border-white/12 bg-white/[0.05] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-white">Motor de YouTube (yt-dlp)</div>
              <div className="mt-0.5 text-xs text-white/60">
                Versión actual:{' '}
                <strong className="font-mono text-white">
                  {ytDlpInfo?.version || 'Cargando...'}
                </strong>{' '}
                {ytDlpInfo && (
                  <span className="ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px]">
                    {ytDlpInfo.isUserCopy ? 'Actualizable en AppData' : 'Integrado'}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={handleUpdateYtDlp}
              disabled={updatingYtDlp}
              className="flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] px-3.5 py-2 text-xs font-bold text-white transition hover:scale-[1.02] disabled:opacity-60"
            >
              {updatingYtDlp ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Actualizar motor
            </button>
          </div>

          {updatingYtDlp && ytDlpProgress && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between text-[11px] text-white/70">
                <span>{ytDlpProgress.stage}</span>
                <span>{ytDlpProgress.pct}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#fa2d6d] to-[#7c3aed] transition-all"
                  style={{ width: `${ytDlpProgress.pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 2. App Auto-Updater */}
        <div className="mt-3.5 rounded-2xl border border-white/12 bg-white/[0.05] p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-bold text-white">Aplicación AuraSing</div>
              <div className="text-xs text-white/60">
                Versión instalada: <strong className="font-mono text-white">v{appVersion}</strong>
              </div>
            </div>

            {updateStatus.status === 'available' ? (
              <button
                onClick={() => window.aurasing.downloadAppUpdate()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-emerald-400"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar v{updateStatus.version}
              </button>
            ) : updateStatus.status === 'downloaded' ? (
              <button
                onClick={() => window.aurasing.installAppUpdate()}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-black hover:bg-emerald-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar e instalar
              </button>
            ) : (
              <button
                onClick={handleCheckAppUpdate}
                disabled={updateStatus.status === 'checking' || updateStatus.status === 'downloading'}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-60"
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
            <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-black/35 px-3 py-2 text-xs text-white/80">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#fa2d6d]" />
              <span>{updateStatus.message}</span>
            </div>
          )}

          {updateStatus.status === 'downloading' && typeof updateStatus.progress === 'number' && (
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${updateStatus.progress}%` }}
              />
            </div>
          )}

          <div className="mt-3 border-t border-white/10 pt-3">
            <label className="mb-1 block text-[11px] font-medium text-white/60">
              Origen de actualizaciones (GitHub <code>usuario/repo</code> o URL de servidor)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={feedUrl}
                onChange={(e) => setFeedUrl(e.target.value)}
                placeholder="ej. miusuario/aurasing-karaoke"
                className="flex-1 rounded-xl border border-white/15 bg-black/45 px-3 py-1.5 text-xs text-white outline-none"
              />
              <button
                onClick={async () => {
                  await window.aurasing.setUpdateFeedUrl(feedUrl);
                  onToast('Origen de actualizaciones guardado');
                }}
                className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <Save className="h-3.5 w-3.5" />
                Guardar
              </button>
            </div>
          </div>
        </div>

        {/* 3. Data Persistence Notice */}
        <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3.5 text-xs text-emerald-100">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Tus canciones descargadas, pistas separadas con IA, letras editadas y cuentas vinculadas se guardan en <strong>AppData</strong> y nunca se pierden al actualizar.
          </span>
        </div>
      </div>
    </div>
  );
};
