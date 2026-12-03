import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 420, damping: 38 }}
          className="fixed inset-y-0 right-0 z-40 flex w-80 flex-col border-l border-white/[0.08] bg-[#08080a]/95 shadow-2xl backdrop-blur-2xl sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] px-6 pb-4 pt-10">
            <div className="flex items-baseline gap-2.5">
              <h3 className="font-serif text-2xl italic text-white">Cola Fiesta</h3>
              <span className="font-mono text-xs text-white/45">({queue.length})</span>
            </div>
            <button
              onClick={onClose}
              aria-label="Cerrar cola"
              className="p-1.5 text-white/45 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-2">
            {queue.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-white/45">
                <ListMusic className="mb-3 h-8 w-8 opacity-35" />
                <p className="font-serif text-xl italic text-white/75">La cola está vacía</p>
                <p className="mt-1 text-xs">
                  Agrega canciones desde Buscar o invita a tus amigos escaneando el código QR.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {queue.map((item, idx) => (
                  <div key={item.queueId} className="group flex items-center gap-3 py-3">
                    <div className="flex flex-col items-center gap-0.5 text-white/35">
                      <button
                        disabled={idx === 0}
                        onClick={() => onMove(idx, -1)}
                        className="p-0.5 transition hover:text-white disabled:opacity-20"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-[10px] tabular-nums">{idx + 1}</span>
                      <button
                        disabled={idx === queue.length - 1}
                        onClick={() => onMove(idx, 1)}
                        className="p-0.5 transition hover:text-white disabled:opacity-20"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>

                    {item.thumbnail && (
                      <img
                        src={item.thumbnail}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-md object-cover"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-white">{item.title}</div>
                      <div className="truncate text-[11px] text-white/45">{item.artist}</div>
                      <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-white/55">
                        <User className="h-2.5 w-2.5" />
                        {item.singerName}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => onPlayNow(item)}
                        title="Reproducir ahora"
                        className="p-1.5 text-white/60 transition hover:text-white"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                      <button
                        onClick={() => onRemove(item.queueId)}
                        title="Quitar"
                        className="p-1.5 text-white/35 transition hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
