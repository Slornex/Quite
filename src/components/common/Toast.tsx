import React from 'react';
import { CheckCircle, X } from 'lucide-react';

export interface ToastData {
  id: string;
  type: 'success' | 'info' | 'warn' | 'error';
  text: string;
}

const COLORS: Record<ToastData['type'], string> = {
  success: 'bg-emerald-900/90 border-emerald-500/40 text-emerald-100',
  info: 'bg-blue-900/90 border-blue-500/40 text-blue-100',
  warn: 'bg-amber-900/90 border-amber-500/40 text-amber-100',
  error: 'bg-rose-900/90 border-rose-500/40 text-rose-100',
};

export const Toast: React.FC<{ toast: ToastData; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => (
  <div
    className={`fixed bottom-4 left-4 z-50 px-4 py-3 rounded-lg border text-sm font-medium shadow-lg backdrop-blur-sm animate-in fade-in slide-in-from-bottom-2 duration-300 ${COLORS[toast.type]}`}
  >
    <div className="flex items-center gap-2">
      <CheckCircle className="w-4 h-4 shrink-0" />
      <span>{toast.text}</span>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="ml-auto shrink-0 opacity-70 hover:opacity-100"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  </div>
);
