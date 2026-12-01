import React, { useState } from 'react';
import { Check, Copy, Smartphone, Users, Wifi, X } from 'lucide-react';
import { PartyState } from '../types/karaoke';

interface PartyModalProps {
  open: boolean;
  partyState: PartyState | null;
  onClose: () => void;
}

export const PartyModal: React.FC<PartyModalProps> = ({ open, partyState, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!open || !partyState) return null;

  const copyUrl = async () => {
    await navigator.clipboard.writeText(partyState.remoteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#11111a]/95 p-6 text-center shadow-2xl backdrop-blur-2xl">
        <button
          onClick={onClose}
          className="absolute right-4 top-4 rounded-xl p-1.5 text-white/55 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fa2d6d] to-[#7c3aed]">
          <Smartphone className="h-6 w-6 text-white" />
        </div>

        <h3 className="text-xl font-extrabold text-white">Modo Fiesta — Control Remoto</h3>
        <p className="mt-1.5 text-xs text-white/65">
          Escanea este código QR desde cualquier celular conectado al mismo Wi-Fi para buscar canciones, agregar a la cola y ver las letras en vivo.
        </p>

        <div className="mx-auto my-5 inline-block rounded-3xl bg-white p-3.5 shadow-xl">
          {partyState.qrDataUrl ? (
            <img src={partyState.qrDataUrl} alt="QR Modo Fiesta" className="h-56 w-56 rounded-xl" />
          ) : (
            <div className="flex h-56 w-56 items-center justify-center text-sm text-black">
              Generando QR...
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/12 bg-white/5 px-3.5 py-2.5 text-left">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/45">
              <Wifi className="h-3 w-3 text-emerald-400" />
              Dirección en red local
            </div>
            <div className="truncate font-mono text-sm font-bold text-white">
              {partyState.remoteUrl}
            </div>
          </div>
          <button
            onClick={copyUrl}
            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-white/60">
          <Users className="h-4 w-4 text-[#fa2d6d]" />
          <span>
            {partyState.connectedClients === 0
              ? 'Esperando celulares conectados...'
              : `${partyState.connectedClients} dispositivo(s) conectado(s) ahora`}
          </span>
        </div>
      </div>
    </div>
  );
};
