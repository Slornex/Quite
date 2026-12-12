import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { defaultSettings, saveConversations, saveSettings } from '../../services/storage';

interface ClearDataDialogProps {
  onClose: () => void;
}

/** Danger-zone confirmation: wipes all local app data, then reloads. */
export const ClearDataDialog: React.FC<ClearDataDialogProps> = ({ onClose }) => {
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setError(null);
    let wiped = false;
    try {
      localStorage.clear();
      const [convsOk, settingsOk] = await Promise.all([
        saveConversations([]),
        saveSettings(defaultSettings),
      ]);
      wiped = convsOk && settingsOk;
      if (!wiped) {
        setError('Failed to wipe stored data — nothing was reloaded. Check disk permissions and try again.');
      }
    } finally {
      if (wiped) window.location.reload();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-th-panel border border-red-900/50 w-[400px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 mb-2 text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <h3 className="text-sm font-semibold text-th-text">Clear All App Data?</h3>
        </div>
        <p className="text-xs text-th-muted leading-relaxed mb-4">
          This will permanently erase all your chats, providers, API keys, system roles, and custom shortcuts. This action cannot be undone.
        </p>
        {error && <p className="text-[11px] text-red-400 mb-3">{error}</p>}
        <label className="block text-xs text-th-text-2 mb-1.5">
          Type <span className="font-mono font-semibold text-red-400">yes</span> to confirm:
        </label>
        <input
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder="yes"
          autoFocus
          className="w-full bg-th-code border border-th-border rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-red-500 mb-5 font-mono"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded-lg text-th-text-2 hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirmText.trim().toLowerCase() !== 'yes'}
            onClick={handleConfirm}
            className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};
