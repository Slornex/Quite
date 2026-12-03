import React, { useCallback, useEffect, useState } from 'react';
import { AppSettings, CompressionSettings, CompressionStyle, EndpointConfig, ModelConfig, ShortcutConfig, SystemRole } from '../types';
import { X, Plus, Trash2, Key, Globe, Cpu, Sliders, Keyboard, Pencil, Save, CircleX, Info, RefreshCw, ExternalLink, AlertTriangle, Minimize2, Palette, Check } from 'lucide-react';
import { defaultShortcuts, comboFromEvent, displayCombo } from '../services/shortcuts';
import { normalizeBaseUrl } from '../services/ai';
import { defaultSettings, defaultCompressionSettings, COMPRESSION_PRESETS, saveDatabase } from '../services/storage';
import { THEMES } from '../services/themes';
import { MarkdownContent } from './MarkdownContent';

const APP_VERSION = '1.1.0';
const SLORNEX_DP_CACHE_KEY = 'quite_slornex_dp_cache';
const SLORNEX_DP_URL = 'https://github.com/slornex.png';

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const SHORTCUT_FIELDS: { key: keyof ShortcutConfig; label: string; desc: string }[] = [
  { key: 'focusInput', label: 'Focus message box', desc: 'Jump into the message input (press again to leave).' },
  { key: 'modelSelector', label: 'Open model selector', desc: 'Show the model / provider picker.' },
  { key: 'toggleSidebar', label: 'Toggle sidebar', desc: 'Show or hide the sidebar.' },
  { key: 'openSettings', label: 'Open Settings', desc: 'Open or close the Settings modal.' },
  { key: 'newChat', label: 'New chat', desc: 'Start a new conversation.' },
  {
    key: 'toggleMap',
    label: 'Conversation map',
    desc: 'Show or hide the branch map for this chat.',
  },
];

interface ProviderTemplate {
  id: string;
  name: string;
  baseUrl: string;
  models: ModelConfig[];
}

const PROVIDER_TEMPLATES: ProviderTemplate[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-5', nickname: 'GPT-5' },
      { id: 'gpt-5-mini', nickname: 'GPT-5 Mini' },
      { id: 'gpt-5-nano', nickname: 'GPT-5 Nano' },
      { id: 'o4-mini', nickname: 'o4 Mini' },
      { id: 'o3', nickname: 'o3' },
      { id: 'o3-mini', nickname: 'o3 Mini' },
      { id: 'gpt-4o', nickname: 'GPT-4o' },
      { id: 'gpt-4o-mini', nickname: 'GPT-4o Mini' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    models: [
      { id: 'claude-opus-4-5', nickname: 'Claude Opus 4.5' },
      { id: 'claude-sonnet-4-5', nickname: 'Claude Sonnet 4.5' },
      { id: 'claude-haiku-3-7', nickname: 'Claude Haiku 3.7' },
      { id: 'claude-3-5-sonnet-latest', nickname: 'Claude 3.5 Sonnet' },
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'openrouter/auto', nickname: 'OpenRouter Auto' },
      { id: 'anthropic/claude-opus-4.5', nickname: 'Claude Opus 4.5' },
      { id: 'anthropic/claude-sonnet-4.5', nickname: 'Claude Sonnet 4.5' },
      { id: 'openai/gpt-5', nickname: 'GPT-5' },
      { id: 'openai/gpt-5-mini', nickname: 'GPT-5 Mini' },
      { id: 'google/gemini-2.5-pro', nickname: 'Gemini 2.5 Pro' },
      { id: 'x-ai/grok-3', nickname: 'Grok 3' },
    ],
  },
  {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'llama-3.3-70b-versatile', nickname: 'Llama 3.3 70B' },
      { id: 'llama-3.1-70b-versatile', nickname: 'Llama 3.1 70B' },
      { id: 'llama-3.1-8b-instant', nickname: 'Llama 3.1 8B Instant' },
      { id: 'mixtral-8x7b-32768', nickname: 'Mixtral 8x7B' },
      { id: 'gemma2-9b-it', nickname: 'Gemma 2 9B' },
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    models: [
      { id: 'deepseek-chat', nickname: 'DeepSeek Chat' },
      { id: 'deepseek-coder', nickname: 'DeepSeek Coder' },
    ],
  },
  {
    id: 'xai',
    name: 'xAI',
    baseUrl: 'https://api.x.ai/v1',
    models: [
      { id: 'grok-3', nickname: 'Grok 3' },
      { id: 'grok-2', nickname: 'Grok 2' },
      { id: 'grok-2-mini', nickname: 'Grok 2 Mini' },
    ],
  },
  {
    id: 'google',
    name: 'Google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    models: [
      { id: 'gemini-2.5-pro', nickname: 'Gemini 2.5 Pro' },
      { id: 'gemini-2.5-flash', nickname: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.0-flash', nickname: 'Gemini 2.0 Flash' },
    ],
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    models: [
      { id: 'llama3.3', nickname: 'Llama 3.3' },
      { id: 'llama3.2', nickname: 'Llama 3.2' },
      { id: 'qwen2.5', nickname: 'Qwen 2.5' },
      { id: 'mistral-nemo', nickname: 'Mistral Nemo' },
    ],
  },
];

const ShortcutRecorder: React.FC<{
  title: string;
  initialValue: string;
  onCancel: () => void;
  onConfirm: (combo: string) => void;
}> = ({ title, initialValue, onCancel, onConfirm }) => {
  const [combo, setCombo] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && combo) {
        onConfirm(combo);
        return;
      }
      const c = comboFromEvent(e);
      if (c) setCombo(c);
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [combo, onCancel, onConfirm]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="bg-[#1e1e1e] border border-[#2f2f2f] w-[360px] max-w-[90vw] rounded-2xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-white mb-1">{title}</h3>
        <p className="text-xs text-zinc-400 mb-4">
          Press the new key combination, then confirm. Esc cancels.
        </p>
        <div className="h-14 rounded-xl border border-dashed border-zinc-600 bg-[#181818] flex items-center justify-center mb-4 px-3">
          <span className="font-mono text-sm text-zinc-100 text-center truncate">
            {combo ? displayCombo(combo) : displayCombo(initialValue)}
          </span>
        </div>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#3a3a3a] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => combo && onConfirm(combo)}
            disabled={!combo}
            className="px-3 py-1.5 text-xs rounded-lg bg-white text-black hover:bg-zinc-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
};

const ConfirmDialog: React.FC<{
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ title, message, confirmLabel, onCancel, onConfirm }) => (
  <div
    className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm"
    onClick={onCancel}
  >
    <div
      className="bg-[#1e1e1e] border border-[#2f2f2f] w-[360px] max-w-[90vw] rounded-2xl p-5 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <h3 className="text-sm font-semibold text-white mb-2">{title}</h3>
      <p className="text-xs text-zinc-400 leading-relaxed mb-5">{message}</p>
      <div className="flex justify-end gap-2">
        <button
          onClick={onCancel}
          className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#3a3a3a] transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors"
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (newSettings: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
}) => {
  const [currentTab, setCurrentTab] = useState<'endpoints' | 'system' | 'shortcuts' | 'compression' | 'appearance' | 'about'>('endpoints');
  const [formData, setFormData] = useState<AppSettings>({
    ...settings,
    shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
    compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
  });
  const [activeEndpointEditId, setActiveEndpointEditId] = useState<string | null>(null);
  const [newModelId, setNewModelId] = useState('');
  const [newModelNickname, setNewModelNickname] = useState('');
  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [editModelId, setEditModelId] = useState('');
  const [editModelNickname, setEditModelNickname] = useState('');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [recording, setRecording] = useState<keyof ShortcutConfig | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [openProviderEditor, setOpenProviderEditor] = useState(false);
  const [openSystemRoleEditor, setOpenSystemRoleEditor] = useState(false);
  const [newEndpointId, setNewEndpointId] = useState<string | null>(null);
  const [newSystemRoleId, setNewSystemRoleId] = useState<string | null>(null);
  const [activeSystemRoleId, setActiveSystemRoleId] = useState<string | null>(null);
  const [editSystemRoleName, setEditSystemRoleName] = useState('');
  const [editSystemRolePrompt, setEditSystemRolePrompt] = useState('');
  /** Working copy of the provider being edited; committed only on "Save provider". */
  const [providerDraft, setProviderDraft] = useState<EndpointConfig | null>(null);
  const [discardConfirm, setDiscardConfirm] = useState(false);
  const [providerDiscardConfirm, setProviderDiscardConfirm] = useState(false);
  const [systemRoleDiscardConfirm, setSystemRoleDiscardConfirm] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'latest' | 'available' | 'error'>('idle');
  const [updateInfo, setUpdateInfo] = useState<{
    version: string;
    notes: string;
    downloadUrl: string;
  } | null>(null);
  const [clearDataModalOpen, setClearDataModalOpen] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [slornexDp, setSlornexDp] = useState<string>(() => {
    try {
      return localStorage.getItem(SLORNEX_DP_CACHE_KEY) || SLORNEX_DP_URL;
    } catch {
      return SLORNEX_DP_URL;
    }
  });

  useEffect(() => {
    if (!isOpen || currentTab !== 'about') return;
    try {
      if (localStorage.getItem(SLORNEX_DP_CACHE_KEY)) return;
    } catch {
      // ignore
    }
    fetch(SLORNEX_DP_URL)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (dataUrl) {
            setSlornexDp(dataUrl);
            try {
              localStorage.setItem(SLORNEX_DP_CACHE_KEY, dataUrl);
            } catch {
              // ignore quota errors
            }
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        // keep fallback URL
      });
  }, [isOpen, currentTab]);

  const activeSystemRole =
    formData.systemRoles.find((r) => r.id === activeSystemRoleId) ?? null;
  const isBuiltInDefaultRole = activeSystemRole?.id === 'sys-1';

  // Closing an editor discards its working copy. A brand-new provider only
  // exists in the draft, so cancelling simply leaves the list untouched.
  const cancelProviderEditor = () => {
    setProviderDiscardConfirm(false);
    setProviderDraft(null);
    setNewEndpointId(null);
    setActiveEndpointEditId(null);
    setTemplateId(null);
    setOpenProviderEditor(false);
  };

  const isProviderDirty = (() => {
    if (!providerDraft) return false;
    if (newEndpointId) {
      return Boolean(
        providerDraft.name.trim() ||
          providerDraft.baseUrl.trim() ||
          providerDraft.apiKey.trim() ||
          providerDraft.models.length > 0
      );
    }
    const orig = formData.endpoints.find((e) => e.id === providerDraft.id);
    if (!orig) return true;
    return JSON.stringify(providerDraft) !== JSON.stringify(orig);
  })();

  const requestCloseProviderEditor = () => {
    if (isProviderDirty) {
      setProviderDiscardConfirm(true);
    } else {
      cancelProviderEditor();
    }
  };

  const cancelSystemRoleEditor = () => {
    setSystemRoleDiscardConfirm(false);
    if (newSystemRoleId) {
      setFormData((fd) => ({
        ...fd,
        systemRoles: fd.systemRoles.filter((r) => r.id !== newSystemRoleId),
        defaultSystemRoleId:
          fd.defaultSystemRoleId === newSystemRoleId
            ? fd.systemRoles.find((r) => r.id !== newSystemRoleId)?.id
            : fd.defaultSystemRoleId,
      }));
      setNewSystemRoleId(null);
    }
    setActiveSystemRoleId(null);
    setOpenSystemRoleEditor(false);
  };

  const isSystemRoleDirty = (() => {
    if (!openSystemRoleEditor || !activeSystemRoleId) return false;
    if (newSystemRoleId) {
      return (
        editSystemRoleName.trim() !== 'New Role' ||
        editSystemRolePrompt.trim() !== 'You are a helpful assistant.'
      );
    }
    if (!activeSystemRole) return false;
    return (
      editSystemRoleName.trim() !== activeSystemRole.name ||
      editSystemRolePrompt.trim() !== activeSystemRole.prompt
    );
  })();

  const requestCloseSystemRoleEditor = () => {
    if (isSystemRoleDirty) {
      setSystemRoleDiscardConfirm(true);
    } else {
      cancelSystemRoleEditor();
    }
  };

  // Re-sync the form every time the modal opens so stale edits (or a half-open
  // provider editor) never leak into the next visit.
  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      ...settings,
      shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
      compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
    });
    setActiveEndpointEditId(null);
    setCurrentTab('endpoints');
    setOpenProviderEditor(false);
    setOpenSystemRoleEditor(false);
    setNewEndpointId(null);
    setNewSystemRoleId(null);
    setActiveSystemRoleId(null);
    setRecording(null);
    setConfirmReset(false);
    setTemplateId(null);
    setEditingModelId(null);
    setNewModelId('');
    setNewModelNickname('');
    setEditModelId('');
    setEditModelNickname('');
    setEditSystemRoleName('');
    setEditSystemRolePrompt('');
    setProviderDraft(null);
    setDiscardConfirm(false);
    setProviderDiscardConfirm(false);
    setSystemRoleDiscardConfirm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const updateCompression = (patch: Partial<CompressionSettings>) =>
    setFormData((prev) => ({
      ...prev,
      compression: {
        ...defaultCompressionSettings,
        ...(prev.compression || {}),
        ...patch,
      },
    }));

  // Live-preview selected theme while Settings is open.
  useEffect(() => {
    if (!isOpen) return;
    document.documentElement.setAttribute('data-theme', formData.theme || 'dark');
  }, [isOpen, formData.theme]);

  // Compare the staged form against the live settings so the footer can show
  // whether there is anything to save.
  const normalize = (value: AppSettings) =>
    JSON.stringify({
      ...value,
      shortcuts: { ...defaultShortcuts, ...(value.shortcuts || {}) },
      compression: { ...defaultCompressionSettings, ...(value.compression || {}) },
    });
  const dirty = normalize(formData) !== normalize(settings);

  // Auto-save any staged changes when closing Settings.
  const requestClose = useCallback(() => {
    if (dirty) onSave(formData);
    onClose();
  }, [dirty, formData, onSave, onClose]);

  // Esc steps back one level instead of dropping the whole modal.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (recording) {
        setRecording(null);
        return;
      }
      if (confirmReset) {
        setConfirmReset(false);
        return;
      }
      if (discardConfirm) {
        setDiscardConfirm(false);
        return;
      }
      if (providerDiscardConfirm) {
        setProviderDiscardConfirm(false);
        return;
      }
      if (openProviderEditor) {
        requestCloseProviderEditor();
        return;
      }
      if (systemRoleDiscardConfirm) {
        setSystemRoleDiscardConfirm(false);
        return;
      }
      if (openSystemRoleEditor) {
        requestCloseSystemRoleEditor();
        return;
      }
      requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isOpen,
    recording,
    confirmReset,
    discardConfirm,
    openProviderEditor,
    openSystemRoleEditor,
    requestClose,
  ]);

  if (!isOpen) return null;

  const handleAddEndpoint = () => {
    const newId = 'ep-' + Date.now();
    const newEp: EndpointConfig = {
      id: newId,
      name: 'Custom Provider',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      models: [{ id: 'gpt-4o' }, { id: 'gpt-4o-mini' }],
    };
    // Held as a draft until the user saves; nothing touches formData yet.
    setProviderDraft(newEp);
    setActiveEndpointEditId(newId);
    setNewEndpointId(newId);
    setTemplateId(null);
    setOpenProviderEditor(true);
  };

  const handleOpenEndpoint = (ep: EndpointConfig) => {
    setProviderDraft({ ...ep, models: ep.models.map((m) => ({ ...m })) });
    setActiveEndpointEditId(ep.id);
    setNewEndpointId(null);
    setTemplateId(null);
    setEditingModelId(null);
    setNewModelId('');
    setNewModelNickname('');
    setOpenProviderEditor(true);
  };

  const handleApplyTemplate = (id: string) => {
    const tmpl = PROVIDER_TEMPLATES.find((t) => t.id === id);
    if (!tmpl) return;
    setProviderDraft((draft) =>
      draft
        ? {
            ...draft,
            name: tmpl.name,
            baseUrl: tmpl.baseUrl,
            models: tmpl.models.map((m) => ({ ...m })),
          }
        : draft
    );
  };

  const handleSaveProvider = () => {
    if (!providerDraft) return;
    const draft: EndpointConfig = {
      ...providerDraft,
      name: providerDraft.name.trim(),
      baseUrl: normalizeBaseUrl(providerDraft.baseUrl),
      apiKey: providerDraft.apiKey.trim(),
    };
    setFormData((fd) => {
      const exists = fd.endpoints.some((e) => e.id === draft.id);
      return {
        ...fd,
        endpoints: exists
          ? fd.endpoints.map((e) => (e.id === draft.id ? draft : e))
          : [...fd.endpoints, draft],
        activeEndpointId: fd.activeEndpointId || draft.id,
      };
    });
    setActiveEndpointEditId(null);
    setNewEndpointId(null);
    setTemplateId(null);
    setEditingModelId(null);
    setProviderDraft(null);
    setOpenProviderEditor(false);
  };

  const handleRemoveEndpoint = (id: string) => {
    const remaining = formData.endpoints.filter((e) => e.id !== id);
    const updated = {
      ...formData,
      endpoints: remaining,
      activeEndpointId:
        formData.activeEndpointId === id ? remaining[0]?.id : formData.activeEndpointId,
    };
    setFormData(updated);
    if (activeEndpointEditId === id) {
      setActiveEndpointEditId(null);
    }
  };

  const handleEndpointChange = (field: keyof EndpointConfig, value: any) => {
    setProviderDraft((draft) => (draft ? { ...draft, [field]: value } : draft));
  };

  const handleAddSystemRole = () => {
    const newId = 'sys-' + Date.now();
    const newRole: SystemRole = {
      id: newId,
      name: 'New Role',
      prompt: 'You are a helpful assistant.',
      isDefault: false,
    };
    const updated = {
      ...formData,
      systemRoles: [...formData.systemRoles, newRole],
      defaultSystemRoleId: formData.defaultSystemRoleId || newId,
    };
    setFormData(updated);
    setActiveSystemRoleId(newId);
    setNewSystemRoleId(newId);
    setEditSystemRoleName(newRole.name);
    setEditSystemRolePrompt(newRole.prompt);
    setOpenSystemRoleEditor(true);
  };

  const handleSetDefaultRole = (id: string) => {
    const updated = {
      ...formData,
      defaultSystemRoleId: id,
      systemRoles: formData.systemRoles.map((r) => ({
        ...r,
        isDefault: r.id === id,
      })),
    };
    setFormData(updated);
  };

  const handleDeleteSystemRole = () => {
    if (!activeSystemRoleId) return;
    if (formData.systemRoles.length <= 1) return;
    const remaining = formData.systemRoles.filter((r) => r.id !== activeSystemRoleId);
    const updated = {
      ...formData,
      systemRoles: remaining,
      defaultSystemRoleId:
        formData.defaultSystemRoleId === activeSystemRoleId
          ? remaining[0]?.id
          : formData.defaultSystemRoleId,
    };
    setFormData(updated);
    setActiveSystemRoleId(null);
    setEditSystemRoleName('');
    setEditSystemRolePrompt('');
  };

  const handleSaveSystemRole = () => {
    if (!activeSystemRoleId || !editSystemRoleName.trim()) return;
    const updated = {
      ...formData,
      systemRoles: formData.systemRoles.map((r) =>
        r.id === activeSystemRoleId
          ? { ...r, name: editSystemRoleName.trim(), prompt: editSystemRolePrompt.trim() }
          : r
      ),
    };
    setFormData(updated);
  };

  const handleAddModel = () => {
    const id = newModelId.trim();
    if (!id || !providerDraft) return;
    // Model ids identify a model, so adding one twice would create duplicate
    // React keys (and duplicate entries in the model picker).
    if (providerDraft.models.some((m) => m.id === id)) return;
    const model: ModelConfig = { id };
    if (newModelNickname.trim()) {
      model.nickname = newModelNickname.trim();
    }
    setProviderDraft((draft) =>
      draft ? { ...draft, models: [...draft.models, model] } : draft
    );
    setNewModelId('');
    setNewModelNickname('');
  };

  const handleRemoveModel = (modelId: string) => {
    setProviderDraft((draft) =>
      draft
        ? { ...draft, models: draft.models.filter((m) => m.id !== modelId) }
        : draft
    );
  };

  const handleEditModel = (modelId: string) => {
    const model = providerDraft?.models.find((m) => m.id === modelId);
    if (!model) return;
    setEditingModelId(modelId);
    setEditModelId(model.id);
    setEditModelNickname(model.nickname ?? '');
  };

  const handleSaveModelEdit = () => {
    if (!editModelId.trim()) return;
    setProviderDraft((draft) =>
      draft
        ? {
            ...draft,
            models: draft.models.map((m) => {
              if (m.id === editingModelId) {
                const next: ModelConfig = { id: editModelId.trim() };
                if (editModelNickname.trim()) {
                  next.nickname = editModelNickname.trim();
                }
                return next;
              }
              return m;
            }),
          }
        : draft
    );
    setEditingModelId(null);
    setEditModelId('');
    setEditModelNickname('');
  };

  const handleCancelModelEdit = () => {
    setEditingModelId(null);
    setEditModelId('');
    setEditModelNickname('');
  };

  const canSaveProvider =
    !!providerDraft &&
    providerDraft.name.trim().length > 0 &&
    providerDraft.baseUrl.trim().length > 0;

  const handleSaveAll = () => {
    if (!dirty) {
      onClose();
      return;
    }
    onSave(formData);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={requestClose}
    >
      <div
        className="bg-[#1e1e1e] border border-[#2f2f2f] w-[750px] max-w-[90vw] h-[580px] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Sliders className="w-5 h-5 text-gray-400" />
            <h2 className="text-base font-medium text-white tracking-wide">Settings</h2>
          </div>
          <button
            onClick={requestClose}
            title="Close settings"
            className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-[#2c2c2c] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body with Tabs */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Navigation */}
          <div className="w-48 bg-[#171717] border-r border-[#262626] p-3 flex flex-col gap-1">
            <button
              onClick={() => setCurrentTab('endpoints')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                currentTab === 'endpoints'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Globe className="w-4 h-4" />
              Providers
            </button>
            <button
              onClick={() => setCurrentTab('system')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                currentTab === 'system'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Cpu className="w-4 h-4" />
              System Role
            </button>
            <button
              onClick={() => setCurrentTab('shortcuts')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                currentTab === 'shortcuts'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              Shortcuts
            </button>
            <button
              onClick={() => setCurrentTab('compression')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                currentTab === 'compression'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Minimize2 className="w-4 h-4" />
              Compression
            </button>
            <button
              onClick={() => setCurrentTab('appearance')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
                currentTab === 'appearance'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Palette className="w-4 h-4" />
              Appearance
            </button>
            <button
              onClick={() => setCurrentTab('about')}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left mt-auto ${
                currentTab === 'about'
                  ? 'bg-[#282828] text-white shadow-sm'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-[#202020]'
              }`}
            >
              <Info className="w-4 h-4" />
              About
            </button>
          </div>

          {/* Right Tab Content */}
          <div className="flex-1 p-6 overflow-y-auto">
            {currentTab === 'endpoints' && (
              <div className="flex flex-col gap-5 h-full">
                {/* Header */}
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] text-zinc-500 font-medium uppercase">
                    Providers
                  </label>
                  <button
                    onClick={handleAddEndpoint}
                    className="flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add provider
                  </button>
                </div>

                {/* Provider List */}
                <div className="flex-1 flex flex-col min-h-[400px]">
                  {formData.endpoints.length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                      <div className="w-10 h-10 rounded-xl bg-zinc-800/50 border border-zinc-700/60 flex items-center justify-center mb-3 text-zinc-400">
                        <Plus className="w-5 h-5" />
                      </div>
                      <p className="text-sm text-zinc-300 mb-1">No providers yet</p>
                      <p className="text-[11px] text-zinc-500 mb-4">
                        Click "Add provider" to configure your first AI provider.
                      </p>
                      <button
                        onClick={handleAddEndpoint}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#2e2e2e] hover:bg-[#383838] text-white rounded-lg transition-colors border border-zinc-700/60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add provider
                      </button>
                    </div>
                  )}
                  {formData.endpoints.length > 0 && (
                    <div className="space-y-2 p-2">
                      {formData.endpoints.map((ep) => (
                        <div
                          key={ep.id}
                          onClick={() => handleOpenEndpoint(ep)}
                          className={`group flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer ${
                            activeEndpointEditId === ep.id
                              ? 'bg-zinc-800/70 border-zinc-600/70 text-white shadow-sm'
                              : 'bg-[#1b1b1b] border-zinc-800 text-zinc-300 hover:bg-[#262626] hover:border-zinc-700 hover:text-white'
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
                            activeEndpointEditId === ep.id
                              ? 'bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.12)]'
                              : 'bg-zinc-700 group-hover:bg-zinc-500'
                          }`} />
                          <span className="truncate flex-1">{ep.name || 'Untitled'}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {currentTab === 'system' && (
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-1">
                      System Roles
                    </h3>
                    <p className="text-xs text-zinc-400 mb-3">
                      Store multiple system prompts and pick the default one used for new chats.
                    </p>
                  </div>
                  <button
                    onClick={handleAddSystemRole}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#2e2e2e] hover:bg-[#383838] text-gray-200 rounded-lg transition-colors border border-zinc-700/60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add role
                  </button>
                </div>

                <div className="flex-1 flex flex-col min-h-[300px]">
                  {formData.systemRoles.length === 0 && (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                      <p className="text-xs text-zinc-500 mb-2">No system roles yet.</p>
                      <button
                        onClick={handleAddSystemRole}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#2e2e2e] hover:bg-[#383838] text-white rounded-lg transition-colors border border-zinc-700/60"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add role
                      </button>
                    </div>
                  )}
                  {formData.systemRoles.length > 0 && (
                    <div className="space-y-2 p-2 overflow-y-auto">
                      {formData.systemRoles.map((role) => {
                        const isSelected = activeSystemRoleId === role.id;
                        return (
                        <div
                          key={role.id}
                          onClick={() => {
                            const found = formData.systemRoles.find((r) => r.id === role.id);
                            if (found) {
                              setEditSystemRoleName(found.name);
                              setEditSystemRolePrompt(found.prompt);
                            }
                            setActiveSystemRoleId(role.id);
                            setOpenSystemRoleEditor(true);
                          }}
                            className={`group flex items-center justify-between px-4 py-3.5 rounded-xl text-sm font-medium transition-all border cursor-pointer ${
                              isSelected
                                ? 'bg-zinc-800/70 border-zinc-600/70 text-white shadow-sm'
                                : 'bg-[#1b1b1b] border-zinc-800 text-zinc-300 hover:bg-[#262626] hover:border-zinc-700 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <span className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.12)]'
                                  : 'bg-zinc-700 group-hover:bg-zinc-500'
                              }`} />
                              <div>
                                <span className="truncate block">{role.name}</span>
                                {role.isDefault && (
                                  <span className="text-[10px] text-emerald-400 font-medium mt-0.5">
                                    Default
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetDefaultRole(role.id);
                              }}
                              className="p-1 text-xs text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors"
                              title="Set as default"
                            >
                              {role.isDefault ? '✓' : 'Set default'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {currentTab === 'shortcuts' && (
              <div className="flex flex-col gap-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white mb-1">Keyboard Shortcuts</h3>
                    <p className="text-xs text-zinc-400">
                      Click a key badge to record a new combination.
                    </p>
                  </div>
                  <button
                    onClick={() => setConfirmReset(true)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-900/60 text-red-400 hover:bg-red-950/40 transition-colors"
                  >
                    Reset all
                  </button>
                </div>

                {SHORTCUT_FIELDS.map((field) => (
                  <div
                    key={field.key}
                    className="flex items-center justify-between bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3"
                  >
                    <div>
                      <p className="text-sm text-zinc-200 font-medium">{field.label}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">{field.desc}</p>
                    </div>
                    <button
                      onClick={() => setRecording(field.key)}
                      className="px-3 py-2 rounded-lg text-xs font-mono border border-zinc-700 text-zinc-200 bg-[#242424] hover:border-zinc-500 transition-colors min-w-[7rem] text-center"
                    >
                      {displayCombo(
                        formData.shortcuts?.[field.key] ?? defaultShortcuts[field.key]
                      )}
                    </button>
                  </div>
                ))}

                <div className="p-3 bg-zinc-900/40 rounded-xl border border-zinc-800/80 flex items-start gap-3">
                  <Keyboard className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Shortcuts are saved with your settings. The focus-message shortcut toggles the
                    message box in and out; the model-selector shortcut opens the picker.
                  </p>
                </div>
              </div>
            )}

            {currentTab === 'compression' && (
              <div className="flex flex-col gap-5">
                <div>
                  <h3 className="text-sm font-semibold text-white mb-1">Context Compression</h3>
                  <p className="text-xs text-zinc-400">
                    Configure how older messages are summarized into a checkpoint when you click Compress in the app bar.
                  </p>
                </div>

                {/* Compression scope */}
                <div className="flex flex-col gap-2.5 bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Compression scope</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Choose which messages are included when you click Compress.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {(
                      [
                        {
                          mode: 'from_checkpoint' as const,
                          title: 'Whole chat from last checkpoint',
                          badge: '(Default)',
                          desc: 'Compresses all messages from the last checkpoint (or start of chat) regardless of message count.',
                        },
                        {
                          mode: 'keep_recent' as const,
                          title: 'Keep recent messages',
                          desc: 'Keep the latest N messages verbatim after the compression checkpoint.',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = (formData.compression?.mode ?? 'from_checkpoint') === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => updateCompression({ mode: opt.mode })}
                          className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-500/60 bg-emerald-500/10'
                              : 'border-zinc-800 bg-[#1e1e1e] hover:border-zinc-700'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              active ? 'border-emerald-400' : 'border-zinc-600'
                            }`}
                          >
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                          </span>
                          <div className="flex-1">
                            <p className="text-xs font-medium text-zinc-100">
                              {opt.title}
                              {'badge' in opt && opt.badge && (
                                <span className="text-[10px] text-emerald-400 font-normal ml-1">{opt.badge}</span>
                              )}
                            </p>
                            <p className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {formData.compression?.mode === 'keep_recent' && (
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 gap-4">
                      <p className="text-xs text-zinc-300">Messages to keep verbatim</p>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={formData.compression?.keepRecentMessages ?? defaultCompressionSettings.keepRecentMessages}
                        onChange={(e) => {
                          const val = Math.max(0, Math.min(50, parseInt(e.target.value, 10) || 0));
                          updateCompression({ keepRecentMessages: val });
                        }}
                        className="w-20 bg-[#242424] border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100 text-center font-mono focus:outline-none focus:border-emerald-500/60"
                      />
                    </div>
                  )}
                </div>

                {/* Auto-compress */}
                <div className="flex flex-col gap-2.5 bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm text-zinc-200 font-medium">Auto-compress</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Automatically compress when active context exceeds a token threshold.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(formData.compression?.autoCompress)}
                      onClick={() =>
                        updateCompression({ autoCompress: !formData.compression?.autoCompress })
                      }
                      className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
                        formData.compression?.autoCompress ? 'bg-emerald-500' : 'bg-zinc-700'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                          formData.compression?.autoCompress ? 'translate-x-5' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {formData.compression?.autoCompress && (
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 gap-4">
                      <p className="text-xs text-zinc-300">Token threshold (approx.)</p>
                      <input
                        type="number"
                        min={2000}
                        max={200000}
                        step={1000}
                        value={formData.compression?.autoCompressThreshold ?? defaultCompressionSettings.autoCompressThreshold}
                        onChange={(e) => {
                          const val = Math.max(2000, Math.min(200000, parseInt(e.target.value, 10) || 16000));
                          updateCompression({ autoCompressThreshold: val });
                        }}
                        className="w-28 bg-[#242424] border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-100 text-center font-mono focus:outline-none focus:border-emerald-500/60"
                      />
                    </div>
                  )}
                </div>

                {/* Summary style */}
                <div className="flex flex-col gap-2 bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Summary style</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Pick a standard compaction format or write your own custom prompt below.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(COMPRESSION_PRESETS) as Exclude<CompressionStyle, 'custom'>[]).map((key) => {
                      const preset = COMPRESSION_PRESETS[key];
                      const active = (formData.compression?.style ?? 'balanced') === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => updateCompression({ style: key, prompt: preset.prompt })}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-emerald-500/60 bg-emerald-500/10'
                              : 'border-zinc-800 bg-[#1e1e1e] hover:border-zinc-700'
                          }`}
                        >
                          <p className="text-xs font-medium text-zinc-100">{preset.label}</p>
                          <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">{preset.desc}</p>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => updateCompression({ style: 'custom' })}
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        formData.compression?.style === 'custom'
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-zinc-800 bg-[#1e1e1e] hover:border-zinc-700'
                      }`}
                    >
                      <p className="text-xs font-medium text-zinc-100">Custom</p>
                      <p className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                        Edit the prompt directly for your own compaction format.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Compression model */}
                <div className="flex flex-col gap-2 bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Compression model</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Choose a dedicated model for summarizing, or use the active conversation&apos;s model.
                    </p>
                  </div>
                  <select
                    value={
                      formData.compression?.endpointId && formData.compression?.model
                        ? `${formData.compression.endpointId}::${formData.compression.model}`
                        : ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        updateCompression({ endpointId: undefined, model: undefined });
                      } else {
                        const sep = val.indexOf('::');
                        updateCompression({
                          endpointId: val.slice(0, sep),
                          model: val.slice(sep + 2),
                        });
                      }
                    }}
                    className="w-full bg-[#242424] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500/60"
                  >
                    <option value="">Use active chat model (default)</option>
                    {formData.endpoints
                      .filter((ep) => ep.baseUrl?.trim() && (ep.models?.length ?? 0) > 0)
                      .map((ep) => (
                        <optgroup key={ep.id} label={ep.name || 'Provider'}>
                          {ep.models.map((m) => (
                            <option key={`${ep.id}::${m.id}`} value={`${ep.id}::${m.id}`}>
                              {m.nickname || m.id}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                  </select>
                </div>

                {/* Compression prompt */}
                <div className="flex flex-col gap-2 bg-[#181818] border border-zinc-800 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-zinc-200 font-medium">Compression prompt</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Instructions sent to the model when creating a compression checkpoint.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateCompression({
                          style: 'balanced',
                          prompt: defaultCompressionSettings.prompt,
                        })
                      }
                      className="px-2.5 py-1 text-[11px] rounded-lg border border-zinc-700 text-zinc-300 hover:text-white hover:bg-[#2a2a2a] transition-colors cursor-pointer"
                    >
                      Reset default
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={formData.compression?.prompt ?? defaultCompressionSettings.prompt}
                    onChange={(e) =>
                      updateCompression({ style: 'custom', prompt: e.target.value })
                    }
                    className="w-full bg-[#242424] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-200 leading-relaxed resize-y focus:outline-none focus:border-emerald-500/60"
                  />
                </div>

                <div className="p-3 bg-zinc-900/40 rounded-xl border border-zinc-800/80 flex items-start gap-3">
                  <Minimize2 className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Compressing creates a checkpoint node in your conversation tree. Full history remains accessible in the chat and map, while future replies only send the checkpoint summary and recent messages to the model.
                  </p>
                </div>
              </div>
            )}

            {currentTab === 'appearance' && (
              <div className="flex flex-col gap-5">
                <div>
                  <h3 className="text-sm font-semibold text-white mb-1">Appearance</h3>
                  <p className="text-xs text-zinc-400">
                    Choose a modern theme for your workspace. Changes preview immediately.
                  </p>
                </div>

                {(['dark', 'light'] as const).map((mode) => (
                  <div key={mode} className="flex flex-col gap-2.5">
                    <label className="text-[10px] text-zinc-500 font-medium uppercase tracking-wider">
                      {mode === 'dark' ? 'Dark Themes' : 'Light Themes'}
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {THEMES.filter((t) => t.mode === mode).map((t) => {
                        const active = (formData.theme || 'dark') === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                theme: t.id,
                              }))
                            }
                            className={`group flex flex-col gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-emerald-500/70 bg-[#242424] ring-1 ring-emerald-500/30'
                                : 'border-zinc-800 bg-[#181818] hover:border-zinc-700'
                            }`}
                          >
                            {/* Mini UI swatch preview */}
                            <div
                              className="w-full h-14 rounded-lg overflow-hidden border border-black/25 flex"
                              style={{ backgroundColor: t.preview.bg }}
                            >
                              <div
                                className="w-1/4 h-full p-1.5 flex flex-col gap-1 border-r border-black/15"
                                style={{ backgroundColor: t.preview.sidebar }}
                              >
                                <span
                                  className="w-full h-1.5 rounded-full opacity-70"
                                  style={{ backgroundColor: t.preview.accent }}
                                />
                                <span
                                  className="w-3/4 h-1 rounded-full opacity-35"
                                  style={{ backgroundColor: t.preview.surface }}
                                />
                              </div>
                              <div className="flex-1 p-2 flex flex-col justify-between">
                                <div className="flex justify-end">
                                  <span
                                    className="w-10 h-2.5 rounded-md"
                                    style={{ backgroundColor: t.preview.userBubble }}
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="w-12 h-2.5 rounded-md"
                                    style={{ backgroundColor: t.preview.surface }}
                                  />
                                  <span
                                    className="w-2 h-2 rounded-full ml-auto"
                                    style={{ backgroundColor: t.preview.accent }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-100 truncate">{t.name}</p>
                                <p className="text-[10px] text-zinc-400 truncate mt-0.5">{t.description}</p>
                              </div>
                              {active && (
                                <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {currentTab === 'about' && (
              <div className="space-y-5">
                {/* App Info Card */}
                <div className="bg-[#181818] border border-zinc-800 rounded-2xl p-5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <img
                      src="./logo.svg"
                      alt="Quite"
                      className="w-12 h-12 rounded-xl border border-zinc-700/60 bg-[#222] p-1.5 shrink-0"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-white">Quite</h3>
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700">
                          v1.1.0
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                        A quiet, local-first AI chat desktop application with branching conversations, custom system roles, and multi-provider support.
                      </p>
                      <div className="flex items-center gap-2.5 mt-3">
                        <a
                          href="https://github.com/slornex/Quite"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242424] hover:bg-[#2e2e2e] border border-zinc-700/60 text-xs text-zinc-200 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          GitHub Repository
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            if (updateStatus === 'checking') return;
                            setUpdateStatus('checking');
                            try {
                              const res = await fetch(
                                'https://api.github.com/repos/slornex/Quite/releases/latest',
                                { headers: { Accept: 'application/vnd.github+json' } }
                              );
                              if (!res.ok) throw new Error('Failed to check updates');
                              const release = await res.json();
                              const latestTag = String(release?.tag_name || '').trim();
                              if (!latestTag || compareSemver(latestTag, APP_VERSION) <= 0) {
                                setUpdateInfo(null);
                                setUpdateStatus('latest');
                                return;
                              }
                              const exeAsset = Array.isArray(release.assets)
                                ? release.assets.find((a: any) =>
                                    String(a?.name || '').toLowerCase().endsWith('.exe')
                                  )
                                : null;
                              setUpdateInfo({
                                version: latestTag,
                                notes: String(release?.body || 'No release notes provided.'),
                                downloadUrl:
                                  exeAsset?.browser_download_url ||
                                  release?.html_url ||
                                  'https://github.com/slornex/Quite/releases/latest',
                              });
                              setUpdateStatus('available');
                            } catch {
                              setUpdateStatus('error');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#242424] hover:bg-[#2e2e2e] border border-zinc-700/60 text-xs text-zinc-200 transition-colors cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />
                          {updateStatus === 'checking'
                            ? 'Checking…'
                            : updateStatus === 'latest'
                              ? `Up to date (v${APP_VERSION})`
                              : updateStatus === 'available'
                                ? `Update available (${updateInfo?.version})`
                                : updateStatus === 'error'
                                  ? 'Check failed — Retry'
                                  : 'Check for updates'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Update Available & What's New Card */}
                {updateStatus === 'available' && updateInfo && (
                  <div className="bg-emerald-950/15 border border-emerald-800/40 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-semibold text-emerald-300">
                          New Update Available ({updateInfo.version})
                        </h4>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          You are currently on v{APP_VERSION}.
                        </p>
                      </div>
                      <a
                        href={updateInfo.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition-colors shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Download Update
                      </a>
                    </div>
                    <div className="border-t border-emerald-900/40 pt-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 block mb-2">
                        What&apos;s New
                      </span>
                      <div className="max-h-48 overflow-y-auto pr-1 text-xs text-zinc-300">
                        <MarkdownContent content={updateInfo.notes} />
                      </div>
                    </div>
                  </div>
                )}

                {/* Developer Card */}
                <div className="bg-[#181818] border border-zinc-800 rounded-2xl p-5 flex items-center gap-4">
                  <img
                    src={slornexDp}
                    alt="Slornex"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="w-12 h-12 rounded-full border border-zinc-700 object-cover shrink-0 bg-zinc-800"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-white">Slornex</h4>
                      <span className="text-[10px] uppercase tracking-wider text-zinc-400 bg-zinc-800/80 px-2 py-0.5 rounded">
                        Developer
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                      Creator &amp; maintainer of Quite. Building fast, private, local-first AI tools.
                    </p>
                  </div>
                </div>

                {/* Danger Zone: Clear App Data */}
                <div className="bg-red-950/15 border border-red-900/40 rounded-2xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-semibold text-red-300">Clear App Data</h4>
                    <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                      Permanently delete all conversations, providers, API keys, system roles, and shortcuts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setClearConfirmText('');
                      setClearDataModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-lg bg-red-600/90 hover:bg-red-500 text-xs font-medium text-white transition-colors shrink-0 cursor-pointer"
                  >
                    Clear all data
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {discardConfirm && (
          <ConfirmDialog
            title="Discard unsaved changes?"
            message="Changes to providers, system roles, or shortcuts will be lost."
            confirmLabel="Discard"
            onCancel={() => setDiscardConfirm(false)}
            onConfirm={() => {
              setDiscardConfirm(false);
              onClose();
            }}
          />
        )}

        {recording && (
          <ShortcutRecorder
            title={SHORTCUT_FIELDS.find((f) => f.key === recording)?.label ?? 'Set shortcut'}
            initialValue={
              formData.shortcuts?.[recording] ?? defaultShortcuts[recording]
            }
            onCancel={() => setRecording(null)}
            onConfirm={(combo) => {
              setFormData({
                ...formData,
                shortcuts: {
                  ...defaultShortcuts,
                  ...(formData.shortcuts || {}),
                  [recording]: combo,
                },
              });
              setRecording(null);
            }}
          />
        )}

        {confirmReset && (
          <ConfirmDialog
            title="Reset all shortcuts?"
            message="This will restore the default key bindings for the message box, model selector and sidebar. This cannot be undone."
            confirmLabel="Reset"
            onCancel={() => setConfirmReset(false)}
            onConfirm={() => {
              setFormData({ ...formData, shortcuts: { ...defaultShortcuts } });
              setConfirmReset(false);
            }}
          />
        )}

        {/* Provider Editor Popup */}
        {openProviderEditor && providerDraft && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm"
            onClick={requestCloseProviderEditor}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[820px] max-w-[92vw] max-h-[88vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Sliders className="w-5 h-5 text-gray-400" />
                  <h2 className="text-base font-medium text-white tracking-wide">
                    {newEndpointId ? 'Add Provider' : 'Edit Provider'}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  {!newEndpointId && providerDraft && (
                    <button
                      onClick={() => {
                        handleRemoveEndpoint(providerDraft.id);
                        setNewEndpointId(null);
                        setActiveEndpointEditId(null);
                        setProviderDraft(null);
                        setOpenProviderEditor(false);
                      }}
                      className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-red-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete provider
                    </button>
                  )}
                  <button
                    onClick={requestCloseProviderEditor}
                    className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-[#2c2c2c] transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="px-6 py-5 overflow-y-auto flex-1">
                {providerDraft ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                    {/* Left Column: Provider Details */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Provider Details
                        </label>
                        <select
                          value={templateId ?? ''}
                          onChange={(e) => {
                            const id = e.target.value;
                            if (id) handleApplyTemplate(id);
                            setTemplateId(id);
                          }}
                          className="bg-[#242424] border border-zinc-700/60 rounded-lg px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500 cursor-pointer"
                        >
                          <option value="">Use template…</option>
                          {PROVIDER_TEMPLATES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-4 bg-[#181818] p-4 rounded-xl border border-zinc-800">
                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">
                            Provider Name
                          </label>
                          <input
                            type="text"
                            value={providerDraft.name}
                            onChange={(e) =>
                              handleEndpointChange('name', e.target.value)
                            }
                            placeholder="e.g. OpenAI / Groq / Local Ollama"
                            className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">
                            Base URL
                          </label>
                          <div className="relative flex items-center">
                            <Globe className="w-4 h-4 text-zinc-500 absolute left-3" />
                            <input
                              type="text"
                              value={providerDraft.baseUrl}
                              onChange={(e) =>
                                handleEndpointChange('baseUrl', e.target.value)
                              }
                              placeholder="https://api.openai.com/v1"
                              className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                            />
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-1.5 leading-relaxed">
                            Any OpenAI-compatible API. Plain <span className="font-mono text-zinc-400">http://</span> is fine for local servers (e.g. <span className="font-mono text-zinc-400">http://localhost:11434/v1</span>).
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">
                            API Key
                          </label>
                          <div className="relative flex items-center">
                            <Key className="w-4 h-4 text-zinc-500 absolute left-3" />
                            <input
                              type="password"
                              value={providerDraft.apiKey}
                              onChange={(e) =>
                                handleEndpointChange('apiKey', e.target.value)
                              }
                              placeholder="sk-... (or none)"
                              className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 font-mono"
                            />
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-1.5 leading-relaxed">
                            Stored locally. Leave empty or type <span className="font-mono text-zinc-400">none</span> for local endpoints.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Models Management */}
                    <div className="space-y-4 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Models ({providerDraft.models.length})
                        </label>
                        <span className="text-[11px] text-zinc-500">
                          Press Enter to add
                        </span>
                      </div>

                      <div className="bg-[#181818] p-4 rounded-xl border border-zinc-800 space-y-3">
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={newModelId}
                            onChange={(e) => setNewModelId(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddModel();
                              }
                            }}
                            placeholder="Model ID (e.g. gpt-4o)"
                            className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 font-mono"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={newModelNickname}
                              onChange={(e) => setNewModelNickname(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddModel();
                                }
                              }}
                              placeholder="Nickname (optional)"
                              className="flex-1 bg-[#242424] border border-zinc-700/60 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-zinc-500 font-mono"
                            />
                            <button
                              onClick={handleAddModel}
                              disabled={!newModelId.trim()}
                              className="px-4 py-2 bg-[#2e2e2e] hover:bg-[#3a3a3a] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-white rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              Add Model
                            </button>
                          </div>
                        </div>

                        <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                          {providerDraft.models.map((m, index) => {
                            const isEditing = editingModelId === m.id;
                            return (
                              <div
                                key={`${m.id}:${index}`}
                                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#242424] border border-zinc-700/60"
                              >
                                {isEditing ? (
                                  <div className="flex items-center gap-1.5 w-full">
                                    <input
                                      type="text"
                                      value={editModelId}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setEditModelId(val);
                                        if (val.trim()) {
                                          setProviderDraft((d) =>
                                            d
                                              ? {
                                                  ...d,
                                                  models: d.models.map((mod, idx) =>
                                                    idx === index
                                                      ? { ...mod, id: val.trim() }
                                                      : mod
                                                  ),
                                                }
                                              : d
                                          );
                                          setEditingModelId(val.trim());
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingModelId(null);
                                        }
                                      }}
                                      placeholder="Model ID"
                                      autoFocus
                                      className="flex-1 min-w-0 bg-[#1a1a1a] border border-zinc-600 rounded px-2 py-1 text-xs text-white font-mono focus:outline-none focus:border-zinc-400"
                                    />
                                    <input
                                      type="text"
                                      value={editModelNickname}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setEditModelNickname(val);
                                        setProviderDraft((d) =>
                                          d
                                            ? {
                                                ...d,
                                                models: d.models.map((mod, idx) =>
                                                  idx === index
                                                    ? { ...mod, nickname: val.trim() || undefined }
                                                    : mod
                                                ),
                                              }
                                            : d
                                        );
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === 'Escape') {
                                          e.preventDefault();
                                          setEditingModelId(null);
                                        }
                                      }}
                                      placeholder="Nickname"
                                      className="w-28 bg-[#1a1a1a] border border-zinc-600 rounded px-2 py-1 text-xs text-white font-mono focus:outline-none focus:border-zinc-400"
                                    />
                                    <button
                                      onClick={() => setEditingModelId(null)}
                                      title="Done"
                                      className="p-1.5 text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors cursor-pointer"
                                    >
                                      <Save className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="min-w-0 flex-1 pr-2">
                                      {m.nickname ? (
                                        <div className="flex flex-col">
                                          <span className="text-xs font-medium text-zinc-100 truncate">
                                            {m.nickname}
                                          </span>
                                          <span className="text-[11px] font-mono text-zinc-400 truncate">
                                            {m.id}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="text-xs font-mono text-zinc-200 truncate block">
                                          {m.id}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        onClick={() => handleEditModel(m.id)}
                                        className="p-1.5 text-zinc-400 hover:text-zinc-100 rounded hover:bg-zinc-700/50 transition-colors cursor-pointer"
                                        title="Edit model"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        onClick={() => handleRemoveModel(m.id)}
                                        className="p-1.5 text-red-400 hover:text-red-300 rounded hover:bg-red-950/30 transition-colors cursor-pointer"
                                        title="Remove model"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                          {providerDraft.models.length === 0 && (
                            <p className="px-3 py-6 text-center text-xs text-zinc-500">
                              No models added yet. Add a model ID above.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="px-6 py-4 border-t border-[#2a2a2a] bg-[#171717] flex items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-500 select-none">
                  Changes apply when you save the provider.
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={requestCloseProviderEditor}
                    className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveProvider}
                    disabled={!canSaveProvider}
                    className="px-4 py-2 text-xs font-medium bg-white text-black hover:bg-zinc-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Save provider
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Provider Unsaved Changes Popup */}
        {providerDiscardConfirm && (
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setProviderDiscardConfirm(false)}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[380px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-sm font-semibold text-white mb-2">Unsaved changes</h3>
              <p className="text-xs text-zinc-400 leading-relaxed mb-5">
                You have unsaved changes to this provider. Do you want to save them before closing?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelProviderEditor}
                  className="px-3 py-1.5 text-xs rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/30 transition-colors cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => setProviderDiscardConfirm(false)}
                  className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#3a3a3a] transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProviderDiscardConfirm(false);
                    handleSaveProvider();
                  }}
                  disabled={!canSaveProvider}
                  className="px-3 py-1.5 text-xs rounded-lg bg-white text-black hover:bg-zinc-200 transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        {/* System Role Editor Popup */}
        {openSystemRoleEditor && activeSystemRoleId && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm"
            onClick={requestCloseSystemRoleEditor}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[560px] max-w-[85vw] max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Cpu className="w-5 h-5 text-gray-400" />
                  <h2 className="text-base font-medium text-white tracking-wide">
                    {isBuiltInDefaultRole ? 'Default System Role' : 'Edit System Role'}
                  </h2>
                </div>
                <button
                  onClick={requestCloseSystemRoleEditor}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-[#2c2c2c] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-6 overflow-y-auto flex-1">
                <div className="space-y-5">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      Role Name
                    </label>
                    <input
                      type="text"
                      value={editSystemRoleName}
                      onChange={(e) => {
                        if (!isBuiltInDefaultRole) setEditSystemRoleName(e.target.value);
                      }}
                      readOnly={isBuiltInDefaultRole}
                      placeholder="e.g. Coding Assistant"
                      className={`w-full bg-[#242424] border border-zinc-700/60 rounded-lg px-3 py-2 text-sm text-white focus:outline-none ${
                        isBuiltInDefaultRole ? 'opacity-75 cursor-default' : 'focus:border-zinc-500'
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      System Prompt
                    </label>
                    <textarea
                      rows={10}
                      value={editSystemRolePrompt}
                      onChange={(e) => {
                        if (!isBuiltInDefaultRole) setEditSystemRolePrompt(e.target.value);
                      }}
                      readOnly={isBuiltInDefaultRole}
                      placeholder="You are a helpful assistant..."
                      className={`w-full bg-[#181818] border border-zinc-800 rounded-xl p-3.5 text-sm text-zinc-200 focus:outline-none resize-none leading-relaxed font-sans ${
                        isBuiltInDefaultRole ? 'opacity-85 cursor-default' : 'focus:border-zinc-600'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {!isBuiltInDefaultRole && (
                <div className="px-6 py-4 border-t border-[#2a2a2a] bg-[#171717] flex items-center justify-between gap-3">
                  <button
                    onClick={() => {
                      handleDeleteSystemRole();
                      setNewSystemRoleId(null);
                      setOpenSystemRoleEditor(false);
                    }}
                    disabled={formData.systemRoles.length <= 1}
                    title={
                      formData.systemRoles.length <= 1
                        ? 'Keep at least one role'
                        : 'Delete this role'
                    }
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/30 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete role
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={requestCloseSystemRoleEditor}
                      className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        handleSaveSystemRole();
                        setNewSystemRoleId(null);
                        setActiveSystemRoleId(null);
                        setOpenSystemRoleEditor(false);
                      }}
                      disabled={!editSystemRoleName.trim()}
                      className="px-4 py-2 text-xs font-medium bg-white text-black hover:bg-zinc-200 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      Save role
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* System Role Unsaved Changes Popup */}
        {systemRoleDiscardConfirm && (
          <div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setSystemRoleDiscardConfirm(false)}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[380px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-sm font-semibold text-white mb-2">Unsaved changes</h3>
              <p className="text-xs text-zinc-400 leading-relaxed mb-5">
                You have unsaved changes to this system role. Do you want to save them before closing?
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelSystemRoleEditor}
                  className="px-3 py-1.5 text-xs rounded-lg text-red-400 hover:text-red-300 hover:bg-red-950/30 transition-colors cursor-pointer"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => setSystemRoleDiscardConfirm(false)}
                  className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#3a3a3a] transition-colors cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSystemRoleDiscardConfirm(false);
                    handleSaveSystemRole();
                    setNewSystemRoleId(null);
                    setActiveSystemRoleId(null);
                    setOpenSystemRoleEditor(false);
                  }}
                  disabled={!editSystemRoleName.trim()}
                  className="px-3 py-1.5 text-xs rounded-lg bg-white text-black hover:bg-zinc-200 transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Clear All App Data Confirmation Popup */}
        {clearDataModalOpen && (
          <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setClearDataModalOpen(false)}
          >
            <div
              className="bg-[#1e1e1e] border border-red-900/50 w-[400px] max-w-[90vw] rounded-2xl p-5 shadow-2xl text-left"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 mb-2 text-red-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-semibold text-white">Clear All App Data?</h3>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed mb-4">
                This will permanently erase all your chats, providers, API keys, system roles, and custom shortcuts. This action cannot be undone.
              </p>
              <label className="block text-xs text-zinc-300 mb-1.5">
                Type <span className="font-mono font-semibold text-red-400">yes</span> to confirm:
              </label>
              <input
                type="text"
                value={clearConfirmText}
                onChange={(e) => setClearConfirmText(e.target.value)}
                placeholder="yes"
                autoFocus
                className="w-full bg-[#141414] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500 mb-5 font-mono"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClearDataModalOpen(false)}
                  className="px-3 py-1.5 text-xs rounded-lg text-zinc-300 hover:text-white hover:bg-[#333333] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearConfirmText.trim().toLowerCase() !== 'yes'}
                  onClick={async () => {
                    try {
                      localStorage.clear();
                      await saveDatabase({
                        conversations: [],
                        settings: defaultSettings,
                      });
                    } finally {
                      window.location.reload();
                    }
                  }}
                  className="px-3 py-1.5 text-xs rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
