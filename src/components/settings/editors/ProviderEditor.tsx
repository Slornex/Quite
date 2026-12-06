import React, { useState } from 'react';
import { X, Trash2, Key, Globe, Sliders, Pencil, Save } from 'lucide-react';
import { EndpointConfig, ModelConfig } from '../../../types';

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

interface ProviderEditorProps {
  /** Working copy of the provider; every edit mutates this draft until Save. */
  draft: EndpointConfig;
  /** True while creating a brand-new provider (shows "Add Provider", hides Delete). */
  isNew: boolean;
  onDraftChange: (draft: EndpointConfig) => void;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  canSave: boolean;
}

export const ProviderEditor: React.FC<ProviderEditorProps> = ({
  draft,
  isNew,
  onDraftChange,
  onClose,
  onSave,
  onDelete,
  canSave,
}) => {
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [newModelId, setNewModelId] = useState('');
  const [newModelNickname, setNewModelNickname] = useState('');
  const [editingModelId, setEditingModelId] = useState<string | null>(null);
  const [editModelId, setEditModelId] = useState('');
  const [editModelNickname, setEditModelNickname] = useState('');

  const handleEndpointChange = (field: keyof EndpointConfig, value: any) => {
    onDraftChange({ ...draft, [field]: value });
  };

  const handleApplyTemplate = (id: string) => {
    const tmpl = PROVIDER_TEMPLATES.find((t) => t.id === id);
    if (!tmpl) return;
    onDraftChange({
      ...draft,
      name: tmpl.name,
      baseUrl: tmpl.baseUrl,
      models: tmpl.models.map((m) => ({ ...m })),
    });
  };

  const handleAddModel = () => {
    const id = newModelId.trim();
    if (!id) return;
    // Model ids identify a model, so adding one twice would create duplicate
    // React keys (and duplicate entries in the model picker).
    if (draft.models.some((m) => m.id === id)) return;
    const model: ModelConfig = { id };
    if (newModelNickname.trim()) {
      model.nickname = newModelNickname.trim();
    }
    onDraftChange({ ...draft, models: [...draft.models, model] });
    setNewModelId('');
    setNewModelNickname('');
  };

  const handleRemoveModel = (modelId: string) => {
    onDraftChange({ ...draft, models: draft.models.filter((m) => m.id !== modelId) });
  };

  const handleEditModel = (modelId: string) => {
    const model = draft.models.find((m) => m.id === modelId);
    if (!model) return;
    setEditingModelId(modelId);
    setEditModelId(model.id);
    setEditModelNickname(model.nickname ?? '');
  };

  const updateModelAt = (index: number, patch: Partial<ModelConfig>) => {
    onDraftChange({
      ...draft,
      models: draft.models.map((m, idx) => (idx === index ? { ...m, ...patch } : m)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-th-panel border border-th-border w-[820px] max-w-[92vw] max-h-[88vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-th-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Sliders className="w-5 h-5 text-th-muted" />
            <h2 className="text-base font-medium text-th-text tracking-wide">
              {isNew ? 'Add Provider' : 'Edit Provider'}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {!isNew && (
              <button
                onClick={onDelete}
                className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-red-950/30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete provider
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-th-muted hover:text-th-text hover:bg-th-elevated transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="px-6 py-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            {/* Left Column: Provider Details */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-th-muted">
                  Provider Details
                </label>
                <select
                  value={templateId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (id) handleApplyTemplate(id);
                    setTemplateId(id);
                  }}
                  className="bg-th-surface border border-th-border rounded-lg px-2.5 py-1 text-xs text-th-text focus:outline-none focus:border-th-border-strong cursor-pointer"
                >
                  <option value="">Use template…</option>
                  {PROVIDER_TEMPLATES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-4 bg-th-panel p-4 rounded-xl border border-th-border">
                <div>
                  <label className="block text-xs text-th-muted mb-1">
                    Provider Name
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      handleEndpointChange('name', e.target.value)
                    }
                    placeholder="e.g. OpenAI / Groq / Local Ollama"
                    className="w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-sm text-th-text focus:outline-none focus:border-th-border-strong"
                  />
                </div>

                <div>
                  <label className="block text-xs text-th-muted mb-1">
                    Base URL
                  </label>
                  <div className="relative flex items-center">
                    <Globe className="w-4 h-4 text-th-faint absolute left-3" />
                    <input
                      type="text"
                      value={draft.baseUrl}
                      onChange={(e) =>
                        handleEndpointChange('baseUrl', e.target.value)
                      }
                      placeholder="https://api.openai.com/v1"
                      className="w-full bg-th-surface border border-th-border rounded-lg pl-9 pr-3 py-2 text-sm text-th-text focus:outline-none focus:border-th-border-strong"
                    />
                  </div>
                  <p className="text-[11px] text-th-faint mt-1.5 leading-relaxed">
                    Any OpenAI-compatible API. Plain <span className="font-mono text-th-muted">http://</span> is fine for local servers (e.g. <span className="font-mono text-th-muted">http://localhost:11434/v1</span>).
                  </p>
                </div>

                <div>
                  <label className="block text-xs text-th-muted mb-1">
                    API Key
                  </label>
                  <div className="relative flex items-center">
                    <Key className="w-4 h-4 text-th-faint absolute left-3" />
                    <input
                      type="password"
                      value={draft.apiKey}
                      onChange={(e) =>
                        handleEndpointChange('apiKey', e.target.value)
                      }
                      placeholder="sk-... (or none)"
                      className="w-full bg-th-surface border border-th-border rounded-lg pl-9 pr-3 py-2 text-sm text-th-text focus:outline-none focus:border-th-border-strong font-mono"
                    />
                  </div>
                  <p className="text-[11px] text-th-faint mt-1.5 leading-relaxed">
                    Stored locally. Leave empty or type <span className="font-mono text-th-muted">none</span> for local endpoints.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Models Management */}
            <div className="space-y-4 flex flex-col h-full">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-th-muted">
                  Models ({draft.models.length})
                </label>
                <span className="text-[11px] text-th-faint">
                  Press Enter to add
                </span>
              </div>

              <div className="bg-th-panel p-4 rounded-xl border border-th-border space-y-3">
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
                    className="w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-th-border-strong font-mono"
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
                      className="flex-1 bg-th-surface border border-th-border rounded-lg px-3 py-2 text-xs text-th-text focus:outline-none focus:border-th-border-strong font-mono"
                    />
                    <button
                      onClick={handleAddModel}
                      disabled={!newModelId.trim()}
                      className="px-4 py-2 bg-th-elevated hover:bg-th-surface disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-th-text rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Add Model
                    </button>
                  </div>
                </div>

                <div className="max-h-[260px] overflow-y-auto space-y-1.5 pr-1">
                  {draft.models.map((m, index) => {
                    const isEditing = editingModelId === m.id;
                    return (
                      <div
                        key={`${m.id}:${index}`}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-th-surface border border-th-border"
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
                                  updateModelAt(index, { id: val.trim() });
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
                              className="flex-1 min-w-0 bg-th-input border border-th-border-strong rounded px-2 py-1 text-xs text-th-text font-mono focus:outline-none focus:border-th-muted"
                            />
                            <input
                              type="text"
                              value={editModelNickname}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditModelNickname(val);
                                updateModelAt(index, { nickname: val.trim() || undefined });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingModelId(null);
                                }
                              }}
                              placeholder="Nickname"
                              className="w-28 bg-th-input border border-th-border-strong rounded px-2 py-1 text-xs text-th-text font-mono focus:outline-none focus:border-th-muted"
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
                                  <span className="text-xs font-medium text-th-text truncate">
                                    {m.nickname}
                                  </span>
                                  <span className="text-[11px] font-mono text-th-muted truncate">
                                    {m.id}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs font-mono text-th-text truncate block">
                                  {m.id}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleEditModel(m.id)}
                                className="p-1.5 text-th-muted hover:text-th-text rounded hover:bg-th-elevated/60 transition-colors cursor-pointer"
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
                  {draft.models.length === 0 && (
                    <p className="px-3 py-6 text-center text-xs text-th-faint">
                      No models added yet. Add a model ID above.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-th-border bg-th-sidebar flex items-center justify-between gap-3">
          <span className="text-[11px] text-th-faint select-none">
            Changes apply when you save the provider.
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-th-muted hover:text-th-text rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={onSave}
              disabled={!canSave}
              className="px-4 py-2 text-xs font-medium bg-th-cta text-th-cta-text hover:bg-th-cta-hover rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Save provider
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
