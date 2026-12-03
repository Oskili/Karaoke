import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, Copy, Smartphone, Users, Wifi, X } from 'lucide-react';
import { PartyState } from '../types/karaoke';

interface PartyModalProps {
  open: boolean;
  partyState: PartyState | null;
  onClose: () => void;
}

export const PartyModal: React.FC<PartyModalProps> = ({ open, partyState, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!partyState) return null;

  const copyUrl = async () => {
    await navigator.clipboard.writeText(partyState.remoteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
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
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/[0.1] bg-[#0a0a0c]/95 p-6 text-center text-white shadow-2xl backdrop-blur-2xl focus:outline-none">
          <Dialog.Close asChild>
            <button
              aria-label="Cerrar"
              className="absolute right-4 top-4 p-1.5 text-white/45 transition hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </Dialog.Close>

          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-white/80">
            <Smartphone className="h-4 w-4" />
          </div>

          <Dialog.Title className="font-serif text-3xl italic tracking-tight text-white">
            Modo Fiesta
          </Dialog.Title>
          <Dialog.Description className="mt-1.5 text-xs leading-relaxed text-white/50">
            Escanea este código QR desde cualquier celular en el mismo Wi-Fi para pedir canciones y ver las letras en vivo.
          </Dialog.Description>

          <div className="mx-auto my-5 inline-block rounded-xl bg-white p-3 shadow-xl">
            {partyState.qrDataUrl ? (
              <img src={partyState.qrDataUrl} alt="QR Modo Fiesta" className="h-52 w-52 rounded-md" />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs font-medium text-black">
                Generando QR...
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-y border-white/[0.08] py-3 text-left">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/40">
                <Wifi className="h-3 w-3 text-emerald-400" />
                Dirección en red local
              </div>
              <div className="mt-0.5 truncate font-mono text-xs font-semibold text-white">
                {partyState.remoteUrl}
              </div>
            </div>
            <button
              onClick={copyUrl}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-white"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-xs text-white/50">
            <Users className="h-3.5 w-3.5 text-white/70" />
            <span>
              {partyState.connectedClients === 0
                ? 'Esperando celulares conectados...'
                : `${partyState.connectedClients} dispositivo(s) conectado(s) ahora`}
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
