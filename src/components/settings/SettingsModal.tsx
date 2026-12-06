import React, { useCallback, useEffect, useState } from 'react';
import { AppSettings, AppUpdateState, CompressionSettings, EndpointConfig, ShortcutConfig, SystemRole } from '../../types';
import { X, Globe, Cpu, Sliders, Keyboard, Info, Minimize2, Palette } from 'lucide-react';
import { defaultShortcuts } from '../../services/shortcuts';
import { normalizeBaseUrl } from '../../services/ai';
import { defaultSettings, defaultCompressionSettings, saveDatabase } from '../../services/storage';
import { applyTheme, applyUiPreferences, resolveThemeId, THEMES } from '../../services/themes';
import { ProvidersTab } from './tabs/ProvidersTab';
import { SystemRolesTab } from './tabs/SystemRolesTab';
import { ShortcutsTab, SHORTCUT_FIELDS } from './tabs/ShortcutsTab';
import { CompressionTab } from './tabs/CompressionTab';
import { AppearanceTab } from './tabs/AppearanceTab';
import { AboutTab } from './tabs/AboutTab';
import { ProviderEditor } from './editors/ProviderEditor';
import { SystemRoleEditor } from './editors/SystemRoleEditor';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { ShortcutRecorder } from './ShortcutRecorder';
import { ClearDataDialog } from './ClearDataDialog';
import { ConfirmDialog } from '../common/ConfirmDialog';

const SLORNEX_DP_CACHE_KEY = 'quite_slornex_dp_cache';
const SLORNEX_DP_URL = 'https://github.com/slornex.png';

type SettingsTab = 'endpoints' | 'system' | 'shortcuts' | 'compression' | 'appearance' | 'about';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSave: (newSettings: AppSettings) => void;
  appVersion: string;
  updateState: AppUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  appVersion,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const [currentTab, setCurrentTab] = useState<SettingsTab>('endpoints');
  const [formData, setFormData] = useState<AppSettings>({
    ...settings,
    shortcuts: { ...defaultShortcuts, ...(settings.shortcuts || {}) },
    compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
  });
  const [activeEndpointEditId, setActiveEndpointEditId] = useState<string | null>(null);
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
  const [providerDiscardConfirm, setProviderDiscardConfirm] = useState(false);
  const [systemRoleDiscardConfirm, setSystemRoleDiscardConfirm] = useState(false);
  const [clearDataModalOpen, setClearDataModalOpen] = useState(false);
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
    setProviderDraft(null);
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
    applyTheme(resolveThemeId(formData.theme, formData.themeMode));
    applyUiPreferences(formData);
  }, [isOpen, formData.theme, formData.themeMode, formData.fontFamily, formData.highContrastText]);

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
  // ArrowLeft/ArrowRight cycle the settings tabs for faster navigation.
  useEffect(() => {
    if (!isOpen) return;
    const TAB_ORDER: SettingsTab[] = [
      'endpoints',
      'system',
      'compression',
      'appearance',
      'shortcuts',
      'about',
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (recording) {
          setRecording(null);
          return;
        }
        if (confirmReset) {
          setConfirmReset(false);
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
        return;
      }

      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // Don't hijack arrows while typing in a field or recording a shortcut.
      if (recording || openProviderEditor || openSystemRoleEditor) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setCurrentTab((tab) => {
        const idx = TAB_ORDER.indexOf(tab);
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        return TAB_ORDER[(idx + delta + TAB_ORDER.length) % TAB_ORDER.length];
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    isOpen,
    recording,
    confirmReset,
    providerDiscardConfirm,
    systemRoleDiscardConfirm,
    openProviderEditor,
    openSystemRoleEditor,
    requestClose,
    requestCloseProviderEditor,
    requestCloseSystemRoleEditor,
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
    setOpenProviderEditor(true);
  };

  const handleOpenEndpoint = (ep: EndpointConfig) => {
    setProviderDraft({ ...ep, models: ep.models.map((m) => ({ ...m })) });
    setActiveEndpointEditId(ep.id);
    setNewEndpointId(null);
    setOpenProviderEditor(true);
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
    setProviderDraft(null);
    setOpenProviderEditor(false);
  };

  const handleRemoveEndpoint = (id: string) => {
    const remaining = formData.endpoints.filter((e) => e.id !== id);
    setFormData({
      ...formData,
      endpoints: remaining,
      activeEndpointId:
        formData.activeEndpointId === id ? remaining[0]?.id : formData.activeEndpointId,
    });
    if (activeEndpointEditId === id) {
      setActiveEndpointEditId(null);
    }
  };

  const handleDeleteProvider = () => {
    if (!providerDraft) return;
    handleRemoveEndpoint(providerDraft.id);
    cancelProviderEditor();
  };

  const handleAddSystemRole = () => {
    const newId = 'sys-' + Date.now();
    const newRole: SystemRole = {
      id: newId,
      name: 'New Role',
      prompt: 'You are a helpful assistant.',
      isDefault: false,
    };
    setFormData((fd) => ({
      ...fd,
      systemRoles: [...fd.systemRoles, newRole],
      defaultSystemRoleId: fd.defaultSystemRoleId || newId,
    }));
    setActiveSystemRoleId(newId);
    setNewSystemRoleId(newId);
    setEditSystemRoleName(newRole.name);
    setEditSystemRolePrompt(newRole.prompt);
    setOpenSystemRoleEditor(true);
  };

  const handleOpenRole = (role: SystemRole) => {
    setEditSystemRoleName(role.name);
    setEditSystemRolePrompt(role.prompt);
    setActiveSystemRoleId(role.id);
    setOpenSystemRoleEditor(true);
  };

  const handleSetDefaultRole = (id: string) => {
    setFormData((fd) => ({
      ...fd,
      defaultSystemRoleId: id,
      systemRoles: fd.systemRoles.map((r) => ({
        ...r,
        isDefault: r.id === id,
      })),
    }));
  };

  const handleDeleteSystemRole = () => {
    if (!activeSystemRoleId) return;
    if (formData.systemRoles.length <= 1) return;
    const remaining = formData.systemRoles.filter((r) => r.id !== activeSystemRoleId);
    setFormData((fd) => ({
      ...fd,
      systemRoles: remaining,
      defaultSystemRoleId:
        fd.defaultSystemRoleId === activeSystemRoleId
          ? remaining[0]?.id
          : fd.defaultSystemRoleId,
    }));
    setActiveSystemRoleId(null);
    setEditSystemRoleName('');
    setEditSystemRolePrompt('');
  };

  const handleSaveSystemRole = () => {
    if (!activeSystemRoleId || !editSystemRoleName.trim()) return;
    setFormData((fd) => ({
      ...fd,
      systemRoles: fd.systemRoles.map((r) =>
        r.id === activeSystemRoleId
          ? { ...r, name: editSystemRoleName.trim(), prompt: editSystemRolePrompt.trim() }
          : r
      ),
    }));
  };

  const closeSystemRoleEditor = () => {
    handleSaveSystemRole();
    setNewSystemRoleId(null);
    setActiveSystemRoleId(null);
    setOpenSystemRoleEditor(false);
  };

  const canSaveProvider =
    !!providerDraft &&
    providerDraft.name.trim().length > 0 &&
    providerDraft.baseUrl.trim().length > 0;

  const tabButtonClass = (tab: SettingsTab) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left ${
      currentTab === tab
        ? 'bg-th-surface text-th-text shadow-sm'
        : 'text-th-muted hover:text-th-text hover:bg-th-surface'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={requestClose}
    >
      <div
        className="bg-th-panel border border-th-border w-[750px] max-w-[90vw] h-[580px] rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-th-border flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Sliders className="w-5 h-5 text-th-muted" />
            <h2 className="text-base font-medium text-th-text tracking-wide">Settings</h2>
          </div>
          <button
            onClick={requestClose}
            title="Close settings"
            className="p-1 rounded-lg text-th-muted hover:text-th-text hover:bg-th-elevated transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body with Tabs */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left Navigation */}
          <div className="w-48 bg-th-sidebar border-r border-th-border-subtle p-3 flex flex-col gap-1">
            <p className="px-3 pt-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
              AI
            </p>
            <button onClick={() => setCurrentTab('endpoints')} className={tabButtonClass('endpoints')}>
              <Globe className="w-4 h-4" />
              Providers
            </button>
            <button onClick={() => setCurrentTab('system')} className={tabButtonClass('system')}>
              <Cpu className="w-4 h-4" />
              System Role
            </button>
            <button onClick={() => setCurrentTab('compression')} className={tabButtonClass('compression')}>
              <Minimize2 className="w-4 h-4" />
              Compression
            </button>
            <p className="px-3 pt-3 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
              App
            </p>
            <button onClick={() => setCurrentTab('appearance')} className={tabButtonClass('appearance')}>
              <Palette className="w-4 h-4" />
              Appearance
            </button>
            <button onClick={() => setCurrentTab('shortcuts')} className={tabButtonClass('shortcuts')}>
              <Keyboard className="w-4 h-4" />
              Shortcuts
            </button>
            <button onClick={() => setCurrentTab('about')} className={`${tabButtonClass('about')} mt-auto`}>
              <Info className="w-4 h-4" />
              About
            </button>
          </div>

          {/* Right Tab Content */}
          <div className="flex-1 p-6 overflow-y-auto">
            {currentTab === 'endpoints' && (
              <ProvidersTab
                endpoints={formData.endpoints}
                activeEndpointEditId={activeEndpointEditId}
                onAddEndpoint={handleAddEndpoint}
                onOpenEndpoint={handleOpenEndpoint}
              />
            )}

            {currentTab === 'system' && (
              <SystemRolesTab
                systemRoles={formData.systemRoles}
                activeSystemRoleId={activeSystemRoleId}
                onAddRole={handleAddSystemRole}
                onSetDefaultRole={handleSetDefaultRole}
                onOpenRole={handleOpenRole}
              />
            )}

            {currentTab === 'shortcuts' && (
              <ShortcutsTab
                shortcuts={formData.shortcuts}
                onRecord={setRecording}
                onReset={() => setConfirmReset(true)}
              />
            )}

            {currentTab === 'compression' && (
              <CompressionTab
                compression={formData.compression}
                endpoints={formData.endpoints}
                onUpdate={updateCompression}
              />
            )}

            {currentTab === 'appearance' && (
              <AppearanceTab
                theme={formData.theme}
                themeMode={formData.themeMode}
                fontFamily={formData.fontFamily}
                highContrastText={formData.highContrastText}
                onThemeSelect={(themeId) =>
                  setFormData((prev) => ({
                    ...prev,
                    theme: themeId,
                    // Picking a theme pins its scheme unless Auto is on.
                    themeMode:
                      prev.themeMode === 'auto'
                        ? 'auto'
                        : THEMES.find((t) => t.id === themeId)?.mode ?? prev.themeMode,
                  }))
                }
                onThemeModeSelect={(mode) =>
                  setFormData((prev) => ({ ...prev, themeMode: mode }))
                }
                onFontSelect={(fontId) =>
                  setFormData((prev) => ({ ...prev, fontFamily: fontId }))
                }
                onHighContrastToggle={(enabled) =>
                  setFormData((prev) => ({ ...prev, highContrastText: enabled }))
                }
              />
            )}

            {currentTab === 'about' && (
              <AboutTab
                appVersion={appVersion}
                slornexDp={slornexDp}
                updateState={updateState}
                onCheckUpdates={onCheckUpdates}
                onDownloadUpdate={onDownloadUpdate}
                onInstallUpdate={onInstallUpdate}
                onClearData={() => setClearDataModalOpen(true)}
              />
            )}
          </div>
        </div>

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
            zIndex={70}
            title="Reset all shortcuts?"
            message="This will restore the default key bindings for the message box, model selector and sidebar. This cannot be undone."
            confirmLabel="Reset"
            tone="primary"
            onCancel={() => setConfirmReset(false)}
            onConfirm={() => {
              setFormData({ ...formData, shortcuts: { ...defaultShortcuts } });
              setConfirmReset(false);
            }}
          />
        )}

        {/* Provider Editor Popup */}
        {openProviderEditor && providerDraft && (
          <ProviderEditor
            draft={providerDraft}
            isNew={!!newEndpointId}
            onDraftChange={setProviderDraft}
            onClose={requestCloseProviderEditor}
            onSave={handleSaveProvider}
            onDelete={handleDeleteProvider}
            canSave={canSaveProvider}
          />
        )}

        {/* Provider Unsaved Changes Popup */}
        {providerDiscardConfirm && (
          <UnsavedChangesDialog
            message="You have unsaved changes to this provider. Do you want to save them before closing?"
            saveDisabled={!canSaveProvider}
            onDiscard={cancelProviderEditor}
            onBack={() => setProviderDiscardConfirm(false)}
            onSave={() => {
              setProviderDiscardConfirm(false);
              handleSaveProvider();
            }}
          />
        )}

        {/* System Role Editor Popup */}
        {openSystemRoleEditor && activeSystemRoleId && (
          <SystemRoleEditor
            isBuiltInDefaultRole={!!isBuiltInDefaultRole}
            name={editSystemRoleName}
            prompt={editSystemRolePrompt}
            isDefault={activeSystemRole?.isDefault}
            onNameChange={setEditSystemRoleName}
            onPromptChange={setEditSystemRolePrompt}
            onSetDefault={
              activeSystemRoleId ? () => handleSetDefaultRole(activeSystemRoleId) : undefined
            }
            onClose={requestCloseSystemRoleEditor}
            onSave={closeSystemRoleEditor}
            onDelete={() => {
              handleDeleteSystemRole();
              setNewSystemRoleId(null);
              setOpenSystemRoleEditor(false);
            }}
            canDelete={formData.systemRoles.length > 1}
            canSave={!!editSystemRoleName.trim()}
          />
        )}

        {/* System Role Unsaved Changes Popup */}
        {systemRoleDiscardConfirm && (
          <UnsavedChangesDialog
            message="You have unsaved changes to this system role. Do you want to save them before closing?"
            saveDisabled={!editSystemRoleName.trim()}
            onDiscard={cancelSystemRoleEditor}
            onBack={() => setSystemRoleDiscardConfirm(false)}
            onSave={() => {
              setSystemRoleDiscardConfirm(false);
              closeSystemRoleEditor();
            }}
          />
        )}

        {/* Clear All App Data Confirmation Popup */}
        {clearDataModalOpen && <ClearDataDialog onClose={() => setClearDataModalOpen(false)} />}
      </div>
    </div>
  );
};
