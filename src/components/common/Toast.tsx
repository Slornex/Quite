import React from 'react';
import { AlertCircle, CheckCircle, Info, X } from 'lucide-react';

export interface ToastData {
  id: string;
  type: 'success' | 'info' | 'warn' | 'error';
  text: string;
}

const ICONS: Record<ToastData['type'], React.ReactNode> = {
  success: <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />,
  info: <Info className="w-4 h-4 text-sky-500 shrink-0" />,
  warn: <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />,
  error: <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />,
};

const ACCENTS: Record<ToastData['type'], string> = {
  success: 'before:bg-emerald-500',
  info: 'before:bg-sky-500',
  warn: 'before:bg-amber-500',
  error: 'before:bg-rose-500',
};

export const Toast: React.FC<{
  toast: ToastData;
  onDismiss: (id: string) => void;
  /** Stagger delay (ms) so stacked toasts cascade in smoothly. */
  delay?: number;
}> = ({ toast, onDismiss, delay = 0 }) => (
  <div
    style={delay ? { animationDelay: `${delay}ms` } : undefined}
    className={`toast-enter fixed bottom-4 left-4 z-50 min-w-[240px] max-w-sm pl-4 pr-3 py-2.5 rounded-xl border border-th-border bg-th-elevated/95 backdrop-blur-md shadow-xl shadow-black/20 text-sm text-th-text relative overflow-hidden before:absolute before:left-0 before:top-0 before:bottom-0 before:w-[3px] ${ACCENTS[toast.type]}`}
  >
    <div className="flex items-center gap-2.5">
      {ICONS[toast.type]}
      <span className="flex-1 leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 p-1 -m-1 rounded-md text-th-muted hover:text-th-text hover:bg-th-surface transition-colors cursor-pointer"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
);
