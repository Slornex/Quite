import React, { useCallback, useEffect, useState } from 'react';
import { AppSettings, EndpointConfig, ModelConfig, ShortcutConfig, SystemRole } from '../types';
import { X, Plus, Trash2, Key, Globe, Cpu, Sliders, Keyboard, Pencil, Save, CircleX } from 'lucide-react';
import { defaultShortcuts, comboFromEvent, displayCombo } from '../services/shortcuts';
import { normalizeBaseUrl } from '../services/ai';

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
  const [currentTab, setCurrentTab] = useState<'endpoints' | 'system' | 'shortcuts'>('endpoints');
  const [formData, setFormData] = useState<AppSettings>({
    ...settings,
    shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
  });
  const [activeEndpointEditId, setActiveEndpointEditId] = useState<string>(
    settings.activeEndpointId || settings.endpoints[0]?.id || ''
  );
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

  const activeSystemRole =
    formData.systemRoles.find((r) => r.id === activeSystemRoleId) ?? null;

  // Closing an editor discards its working copy. A brand-new provider only
  // exists in the draft, so cancelling simply leaves the list untouched.
  const cancelProviderEditor = () => {
    setProviderDraft(null);
    setNewEndpointId(null);
    setTemplateId(null);
    setOpenProviderEditor(false);
  };

  const cancelSystemRoleEditor = () => {
    if (newSystemRoleId) {
      setFormData((fd) => ({
        ...fd,
        systemRoles: fd.systemRoles.filter((r) => r.id !== newSystemRoleId),
        defaultSystemRoleId:
          fd.defaultSystemRoleId === newSystemRoleId
            ? fd.systemRoles.find((r) => r.id !== newSystemRoleId)?.id
            : fd.defaultSystemRoleId,
      }));
      setActiveSystemRoleId(null);
      setNewSystemRoleId(null);
    }
    setOpenSystemRoleEditor(false);
  };

  // Re-sync the form every time the modal opens so stale edits (or a half-open
  // provider editor) never leak into the next visit.
  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      ...settings,
      shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
    });
    setActiveEndpointEditId(
      settings.activeEndpointId || settings.endpoints[0]?.id || ''
    );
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Compare the staged form against the live settings so the footer can show
  // whether there is anything to save.
  const normalize = (value: AppSettings) =>
    JSON.stringify({
      ...value,
      shortcuts: { ...defaultShortcuts, ...(value.shortcuts || {}) },
    });
  const dirty = normalize(formData) !== normalize(settings);

  // Closing the modal without saving should warn instead of silently dropping
  // work. Saving is always explicit through the footer button.
  const requestClose = useCallback(() => {
    if (dirty) setDiscardConfirm(true);
    else onClose();
  }, [dirty, onClose]);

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
      if (openProviderEditor) {
        cancelProviderEditor();
        return;
      }
      if (openSystemRoleEditor) {
        cancelSystemRoleEditor();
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
    setActiveEndpointEditId(draft.id);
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
      setActiveEndpointEditId(remaining[0]?.id || '');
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
          </div>
        </div>

        {/* Footer: changes stay staged until the user saves explicitly. */}
        <div className="px-6 py-3 border-t border-[#2a2a2a] bg-[#171717] flex items-center justify-between gap-3">
          <span className="text-[11px] text-zinc-500 select-none">
            {dirty ? 'Unsaved changes' : 'All changes saved'}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={requestClose}
              className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition-colors"
            >
              {dirty ? 'Cancel' : 'Close'}
            </button>
            <button
              onClick={handleSaveAll}
              disabled={!dirty}
              className="px-4 py-2 text-xs font-medium rounded-lg transition-colors bg-white text-black hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Save changes
            </button>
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
            onClick={cancelProviderEditor}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[600px] max-w-[85vw] max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Sliders className="w-5 h-5 text-gray-400" />
                  <h2 className="text-base font-medium text-white tracking-wide">
                    {newEndpointId ? 'Add Provider' : 'Edit Provider'}
                  </h2>
                </div>
                <button
                  onClick={cancelProviderEditor}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-[#2c2c2c] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-6 overflow-y-auto flex-1">
                <div className="space-y-6">
                  {providerDraft ? (
                    <>
                      <div className="flex items-center gap-2 mb-1">
                        <label className="text-[10px] text-zinc-500 font-medium uppercase">
                          Template
                        </label>
                        <select
                          value={templateId ?? ''}
                          onChange={(e) => {
                            const id = e.target.value;
                            if (id) handleApplyTemplate(id);
                            setTemplateId(id);
                          }}
                          className="bg-[#242424] border border-zinc-700/60 rounded-lg px-2 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-zinc-500"
                        >
                          <option value="">Select template</option>
                          {PROVIDER_TEMPLATES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-4 bg-[#181818] p-4 rounded-xl border border-zinc-800">
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                            Provider Details
                          </label>
                          <button
                            onClick={() => {
                              handleRemoveEndpoint(providerDraft.id);
                              setNewEndpointId(null);
                              setProviderDraft(null);
                              setOpenProviderEditor(false);
                            }}
                            className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>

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
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Any OpenAI-compatible API (OpenAI, Anthropic, OpenRouter, Groq, Ollama, vLLM, DeepSeek, etc.)
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Plain <span className="font-mono text-zinc-400">http://</span> is fine for local servers, e.g.{' '}
                            <span className="font-mono text-zinc-400">http://localhost:11434/v1</span>. The scheme is added
                            automatically if you omit it.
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
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Stored locally on this device and sent only to this provider.
                          </p>
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Leave empty or type{' '}
                            <span className="font-mono text-zinc-400">none</span> for local endpoints that need no key
                            (Ollama, LM Studio, llama.cpp).
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          Models
                        </label>
                        <div className="flex items-center gap-2 mb-3">
                          <input
                            type="text"
                            value={newModelId}
                            onChange={(e) => setNewModelId(e.target.value)}
                            placeholder="Model ID (e.g. gpt-4o)"
                            className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg pl-3 pr-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 font-mono"
                          />
                          <input
                            type="text"
                            value={newModelNickname}
                            onChange={(e) => setNewModelNickname(e.target.value)}
                            placeholder="Nickname (optional)"
                            className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg pl-3 pr-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500 font-mono"
                          />
                          <button
                            onClick={handleAddModel}
                            className="px-3 py-2 bg-[#2e2e2e] hover:bg-[#383838] text-xs text-white rounded-lg transition-colors"
                          >
                            Add
                          </button>
                        </div>
                        <div className="space-y-1">
                          {providerDraft.models.map((m, index) => {
                            const isEditing = editingModelId === m.id;
                            return (
                              <div
                                key={`${m.id}:${index}`}
                                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#242424] border border-zinc-700/60"
                              >
                                {isEditing ? (
                                  <>
                                    <input
                                      type="text"
                                      value={editModelId}
                                      onChange={(e) => setEditModelId(e.target.value)}
                                      placeholder="Model ID"
                                      className="w-[44%] bg-[#1a1a1a] border border-zinc-700/60 rounded px-3 pr-2 py-1 text-xs text-white font-mono focus:outline-none focus:border-zinc-500 shrink-0"
                                    />
                                    <input
                                      type="text"
                                      value={editModelNickname}
                                      onChange={(e) => setEditModelNickname(e.target.value)}
                                      placeholder="Nickname (optional)"
                                      className="ml-2 w-[44%] bg-[#1a1a1a] border border-zinc-700/60 rounded pl-2 pr-2 py-1 text-xs text-white font-mono focus:outline-none focus:border-zinc-500"
                                    />
                                    <div className="flex items-center gap-1 ml-2">
                                      <button
                                        onClick={handleSaveModelEdit}
                                        className="p-1 text-[10px] text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors"
                                      >
                                        <Save className="w-3 h-3" />
                                      </button>
                                      <button
                                        onClick={handleCancelModelEdit}
                                        className="p-1 text-[10px] text-zinc-400 hover:text-zinc-200 rounded hover:bg-zinc-700/50 transition-colors"
                                      >
                                        <CircleX className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-xs font-mono text-zinc-300 truncate flex-1 pr-2">
                                      {m.nickname ? `${m.nickname} — ${m.id}` : m.id}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={() => handleEditModel(m.id)}
                                        className="p-1 text-[10px] text-zinc-400 hover:text-zinc-200 rounded hover:bg-zinc-700/50 transition-colors"
                                        title="Edit model"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        onClick={() => handleRemoveModel(m.id)}
                                        className="p-1 text-[10px] text-red-400 hover:text-red-300 rounded hover:bg-red-950/20 transition-colors"
                                        title="Remove model"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                          {providerDraft.models.length === 0 && (
                            <p className="px-3 py-3 text-center text-xs text-zinc-500">
                              No models added yet.
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#2a2a2a] bg-[#171717] flex items-center justify-between gap-3">
                <span className="text-[11px] text-zinc-500 select-none">
                  Changes apply when you save the provider.
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={cancelProviderEditor}
                    className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition-colors"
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

        {/* System Role Editor Popup */}
        {openSystemRoleEditor && activeSystemRoleId && (
          <div
            className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm"
            onClick={cancelSystemRoleEditor}
          >
            <div
              className="bg-[#1e1e1e] border border-[#2f2f2f] w-[560px] max-w-[85vw] max-h-[90vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-[#2a2a2a] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Cpu className="w-5 h-5 text-gray-400" />
                  <h2 className="text-base font-medium text-white tracking-wide">
                    Edit System Role
                  </h2>
                </div>
                <button
                  onClick={cancelSystemRoleEditor}
                  className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-[#2c2c2c] transition-colors"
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
                      onChange={(e) => setEditSystemRoleName(e.target.value)}
                      placeholder="e.g. Coding Assistant"
                      className="w-full bg-[#242424] border border-zinc-700/60 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-zinc-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">
                      System Prompt
                    </label>
                    <textarea
                      rows={6}
                      value={editSystemRolePrompt}
                      onChange={(e) => setEditSystemRolePrompt(e.target.value)}
                      placeholder="You are a helpful assistant..."
                      className="w-full bg-[#181818] border border-zinc-800 rounded-xl p-3.5 text-sm text-zinc-200 focus:outline-none focus:border-zinc-600 resize-none leading-relaxed font-sans"
                    />
                  </div>
                </div>
              </div>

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
                    onClick={cancelSystemRoleEditor}
                    className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      handleSaveSystemRole();
                      setNewSystemRoleId(null);
                      setOpenSystemRoleEditor(false);
                    }}
                    className="px-4 py-2 text-xs font-medium bg-white text-black hover:bg-zinc-200 rounded-lg transition-colors"
                  >
                    Save role
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
