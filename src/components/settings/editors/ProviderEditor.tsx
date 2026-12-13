import React, { useState } from 'react';
import { Trash2, Key, Globe, Pencil, Check, X, Boxes, Sparkles } from 'lucide-react';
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
    id: 'nvidia',
    name: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    models: [
      { id: 'moonshotai/kimi-k3.1-pro', nickname: 'Kimi K3.1 Pro' },
      { id: 'deepseek-ai/deepseek-v4-pro', nickname: 'DeepSeek V4 Pro' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', nickname: 'Nemotron 3 Ultra' },
      { id: 'mistralai/mistral-large-4-1t-a52b', nickname: 'Mistral Large 4' },
      { id: 'z-ai/glm-5.3-flash', nickname: 'GLM 5.3 Flash' },
      { id: 'meta/llama-3.3-70b-instruct', nickname: 'Llama 3.3 70B' },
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
  /** Back to the provider list (discard flow is handled by the parent). */
  onBack: () => void;
  onSave: () => void;
  onDelete: () => void;
  canSave: boolean;
}

export const ProviderEditor: React.FC<ProviderEditorProps> = ({
  draft,
  isNew,
  onDraftChange,
  onBack,
  onSave,
  onDelete,
  canSave,
}) => {
  const [newModelId, setNewModelId] = useState('');
  const [newModelNickname, setNewModelNickname] = useState('');
  // Model rows edit through a single index-based session: local field state is
  // committed to the draft only on Done/Enter, so cancelling loses nothing
  // and the draft never holds a half-typed duplicate id.
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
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

  // The select reflects whichever template the draft currently matches, so it
  // can never show a stale choice after the user edits name/URL manually.
  const activeTemplateId =
    PROVIDER_TEMPLATES.find(
      (t) => t.name === draft.name && t.baseUrl === draft.baseUrl
    )?.id ?? '';

  const newModelDuplicate = draft.models.some((m) => m.id === newModelId.trim());

  const handleAddModel = () => {
    const id = newModelId.trim();
    if (!id || newModelDuplicate) return;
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

  const startEditModel = (index: number) => {
    const model = draft.models[index];
    if (!model) return;
    setEditingIndex(index);
    setEditModelId(model.id);
    setEditModelNickname(model.nickname ?? '');
  };

  const editModelDuplicate =
    editingIndex !== null &&
    editModelId.trim() !== '' &&
    draft.models.some((m, i) => i !== editingIndex && m.id === editModelId.trim());

  const commitEditModel = () => {
    if (editingIndex === null) return;
    const id = editModelId.trim();
    if (!id || editModelDuplicate) return;
    onDraftChange({
      ...draft,
      models: draft.models.map((m, idx) =>
        idx === editingIndex
          ? { ...m, id, nickname: editModelNickname.trim() || undefined }
          : m
      ),
    });
    setEditingIndex(null);
  };

  const inputClass =
    'w-full bg-th-surface border border-th-border rounded-lg px-3 py-2 text-sm text-th-text hover:border-th-border-strong focus:outline-none focus:border-th-border-strong transition-colors';
  const monoInputClass = `${inputClass} pl-9 font-mono text-[13px]`;

  const editorContent = (
    <div className="flex flex-col h-full min-h-0">
      {/* Editor header */}
      <div className="px-5 sm:px-7 py-4 border-b border-th-border bg-gradient-to-r from-th-surface/90 via-th-panel to-th-panel flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/12 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            {isNew ? <Sparkles className="w-5 h-5" /> : <Globe className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h2 id="provider-editor-title" className="text-base font-semibold text-th-text truncate">
              {isNew ? 'Connect a provider' : draft.name || 'Edit Provider'}
            </h2>
            <p className="text-xs text-th-muted truncate mt-0.5">
              {isNew ? 'Add a compatible AI service and choose the models it provides.' : 'Update this provider’s connection and available models.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!isNew && (
            <button
              onClick={onDelete}
              className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-red-950/30 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            aria-label="Close provider editor"
            className="p-2 rounded-xl text-th-muted hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Editor body */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 min-h-0">
        <section className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-th-border bg-th-surface/45 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-semibold text-th-text">Provider preset</h3>
            <p className="text-[11px] text-th-faint mt-0.5">Optional · fills in a name, URL, and starter models.</p>
          </div>
          <select
            value={activeTemplateId}
            onChange={(event) => handleApplyTemplate(event.target.value)}
            aria-label="Choose provider preset"
            className="w-full sm:w-64 bg-th-panel border border-th-border rounded-xl px-3 py-2 text-xs text-th-text focus:outline-none focus:border-th-border-strong"
          >
            <option value="">Choose a preset…</option>
            {PROVIDER_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>{template.name}</option>
            ))}
          </select>
        </section>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 items-start w-full max-w-5xl mx-auto">
          {/* Left Column: Provider Details */}
          <div className="space-y-4">
            <div className="bg-th-panel rounded-2xl border border-th-border overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-th-border-subtle bg-th-surface/50">
                <Globe className="w-3.5 h-3.5 text-th-muted" />
                <span className="text-xs font-semibold uppercase tracking-wider text-th-muted">
                  Connection
                </span>
              </div>
              <div className="p-4 space-y-4">
                <div>
                  <label className="block text-xs text-th-muted mb-1">
                    Provider Name
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => handleEndpointChange('name', e.target.value)}
                    placeholder="e.g. OpenAI / Groq / Local Ollama"
                    className={inputClass}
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
                      onChange={(e) => handleEndpointChange('baseUrl', e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className={monoInputClass}
                    />
                  </div>
                  <p className="text-[11px] text-th-faint mt-1.5 leading-relaxed">
                    Any OpenAI-compatible API. Plain{' '}
                    <span className="font-mono text-th-muted">http://</span> is fine for
                    local servers (e.g.{' '}
                    <span className="font-mono text-th-muted">http://localhost:11434/v1</span>).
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
                      onChange={(e) => handleEndpointChange('apiKey', e.target.value)}
                      placeholder="sk-... (or none)"
                      className={monoInputClass}
                    />
                  </div>
                  <p className="text-[11px] text-th-faint mt-1.5 leading-relaxed">
                    Stored locally. Leave empty or type{' '}
                    <span className="font-mono text-th-muted">none</span> for local endpoints.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Models Management */}
          <div className="space-y-4 flex flex-col">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-th-muted">
                <Boxes className="w-3.5 h-3.5" />
                Models ({draft.models.length})
              </label>
              <span className="text-[11px] text-th-faint">Press Enter to add</span>
            </div>

            <div className="bg-th-panel rounded-2xl border border-th-border overflow-hidden">
              <div className="p-4 space-y-3">
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddModel();
                  }}
                >
                  <input
                    type="text"
                    value={newModelId}
                    onChange={(e) => setNewModelId(e.target.value)}
                    placeholder="Model ID (e.g. gpt-4o)"
                    className={`${inputClass} !py-2 text-xs font-mono`}
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newModelNickname}
                      onChange={(e) => setNewModelNickname(e.target.value)}
                      placeholder="Nickname (optional)"
                      className={`${inputClass} !py-2 text-xs font-mono flex-1`}
                    />
                    <button
                      type="submit"
                      disabled={!newModelId.trim() || newModelDuplicate}
                      title={
                        newModelDuplicate ? 'This model ID is already added' : undefined
                      }
                      className="px-4 py-2 bg-th-elevated hover:bg-th-hover disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-th-text rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      Add Model
                    </button>
                  </div>
                  {newModelDuplicate && (
                    <p className="text-[11px] text-amber-500">
                      This model ID is already in the list.
                    </p>
                  )}
                </form>

                <div className="max-h-[280px] overflow-y-auto space-y-1.5 pr-1">
                  {draft.models.map((m, index) => {
                    const isEditing = editingIndex === index;
                    return (
                      <div
                        key={`${m.id}:${index}`}
                        className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-th-surface/70 border border-th-border hover:bg-th-hover hover:border-th-border-strong transition-colors"
                      >
                        {isEditing ? (
                          <form
                            className="flex items-center gap-1.5 w-full"
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitEditModel();
                            }}
                          >
                            <input
                              type="text"
                              value={editModelId}
                              onChange={(e) => setEditModelId(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingIndex(null);
                                }
                              }}
                              placeholder="Model ID"
                              autoFocus
                              className="flex-1 min-w-0 bg-th-input border border-th-border-strong rounded px-2 py-1 text-xs text-th-text font-mono focus:outline-none focus:border-th-muted"
                            />
                            <input
                              type="text"
                              value={editModelNickname}
                              onChange={(e) => setEditModelNickname(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingIndex(null);
                                }
                              }}
                              placeholder="Nickname"
                              className="w-28 bg-th-input border border-th-border-strong rounded px-2 py-1 text-xs text-th-text font-mono focus:outline-none focus:border-th-muted"
                            />
                            <button
                              type="submit"
                              disabled={!editModelId.trim() || editModelDuplicate}
                              title={
                                editModelDuplicate
                                  ? 'Another model already uses this ID'
                                  : 'Done'
                              }
                              className="p-1.5 text-emerald-400 hover:text-emerald-300 rounded hover:bg-emerald-900/20 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingIndex(null)}
                              title="Cancel"
                              className="p-1.5 text-th-muted hover:text-th-text rounded hover:bg-th-hover transition-colors cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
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
                                onClick={() => startEditModel(index)}
                                className="p-1.5 text-th-muted hover:text-th-text rounded hover:bg-th-hover transition-colors cursor-pointer"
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
                      No models yet. Apply a template or add a model ID above.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Editor footer */}
      <div className="px-5 sm:px-7 py-4 border-t border-th-border bg-th-sidebar/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <span className="text-[11px] text-th-faint select-none">
          {isNew ? 'Your API key is stored locally.' : 'Changes apply when you save the provider.'}
        </span>
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="px-4 py-2 text-xs font-medium text-th-muted hover:text-th-text hover:bg-th-hover rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            disabled={!canSave}
            className="px-4 py-2 text-xs font-semibold bg-th-cta text-th-cta-text hover:bg-th-cta-hover rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {isNew ? 'Add provider' : 'Save provider'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6 animate-in fade-in duration-150"
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onBack();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-editor-title"
        onClick={(event) => event.stopPropagation()}
        className="w-[min(860px,94vw)] h-[min(640px,86vh)] max-h-[86vh] min-h-0 bg-th-panel border border-th-border rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        {editorContent}
      </section>
    </div>
  );
};
