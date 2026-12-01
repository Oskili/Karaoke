import React from 'react';
import { ArrowDown, ArrowUp, ListMusic, Play, Trash2, User, X } from 'lucide-react';
import { QueueItem } from '../types/karaoke';

interface QueueDrawerProps {
  open: boolean;
  queue: QueueItem[];
  onClose: () => void;
  onPlayNow: (item: QueueItem) => void;
  onRemove: (queueId: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  open,
  queue,
  onClose,
  onPlayNow,
  onRemove,
  onMove,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-80 sm:w-96 flex-col border-l border-white/12 bg-[#0c0c14]/92 backdrop-blur-2xl shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 pt-10">
        <div className="flex items-center gap-2.5">
          <ListMusic className="h-5 w-5 text-[#fa2d6d]" />
          <h3 className="text-base font-extrabold text-white">Cola Fiesta ({queue.length})</h3>
        </div>
        <button
          onClick={onClose}
          className="rounded-xl p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {queue.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-white/50">
            <ListMusic className="mb-3 h-9 w-9 opacity-40" />
            <p className="text-sm font-semibold text-white/75">La cola está vacía</p>
            <p className="mt-1 text-xs">
              Agrega canciones desde Buscar o invita a tus amigos escaneando el código QR.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {queue.map((item, idx) => (
              <div
                key={item.queueId}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5"
              >
                <div className="flex flex-col items-center gap-0.5 text-white/40">
                  <button
                    disabled={idx === 0}
                    onClick={() => onMove(idx, -1)}
                    className="rounded p-0.5 hover:bg-white/10 hover:text-white disabled:opacity-25"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[10px]">{idx + 1}</span>
                  <button
                    disabled={idx === queue.length - 1}
                    onClick={() => onMove(idx, 1)}
                    className="rounded p-0.5 hover:bg-white/10 hover:text-white disabled:opacity-25"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {item.thumbnail && (
                  <img
                    src={item.thumbnail}
                    alt=""
                    className="h-11 w-11 rounded-lg object-cover shrink-0"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-white">{item.title}</div>
                  <div className="truncate text-[11px] text-white/55">{item.artist}</div>
                  <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-pink-500/20 px-2 py-0.5 text-[10px] font-semibold text-pink-200">
                    <User className="h-2.5 w-2.5" />
                    {item.singerName}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => onPlayNow(item)}
                    title="Reproducir ahora"
                    className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </button>
                  <button
                    onClick={() => onRemove(item.queueId)}
                    title="Quitar"
                    className="rounded-lg p-1.5 text-white/45 hover:bg-red-500/20 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
