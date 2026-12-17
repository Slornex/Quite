import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, AppUpdateState, CompressionSettings, EndpointConfig, ShortcutConfig, SystemRole } from '../../types';
import { X, Globe, Cpu, Sliders, Keyboard, Info, Shrink, Palette, Sparkles } from 'lucide-react';
import { defaultShortcuts, resolveShortcuts } from '../../services/shortcuts';
import { pushEscape } from '../../services/escape';
import { normalizeBaseUrl } from '../../services/ai';
import { defaultSettings, defaultCompressionSettings } from '../../services/storage';
import { applyTheme, applyUiPreferences } from '../../services/themes';
import { ProvidersTab } from './tabs/ProvidersTab';
import { SystemRolesTab } from './tabs/SystemRolesTab';
import { ShortcutsTab, SHORTCUT_FIELDS } from './tabs/ShortcutsTab';
import { CompressionTab } from './tabs/CompressionTab';
import { AppearanceTab } from './tabs/AppearanceTab';
import { PersonalizationTab } from './tabs/PersonalizationTab';
import { AboutTab } from './tabs/AboutTab';
import { ProviderEditor } from './editors/ProviderEditor';
import { SystemRoleEditor } from './editors/SystemRoleEditor';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { ShortcutRecorder } from './ShortcutRecorder';
import { ClearDataDialog } from './ClearDataDialog';
import { ConfirmDialog } from '../common/ConfirmDialog';

type SettingsTab = 'endpoints' | 'system' | 'shortcuts' | 'compression' | 'appearance' | 'personalization' | 'about';

const SETTINGS_TABS: { id: SettingsTab; label: string; icon: React.ReactNode; section: 'ai' | 'app' | 'bottom' }[] = [
  { id: 'endpoints', label: 'Providers', icon: <Globe className="w-4 h-4" />, section: 'ai' },
  { id: 'system', label: 'Roles', icon: <Cpu className="w-4 h-4" />, section: 'ai' },
  { id: 'compression', label: 'Compression', icon: <Shrink className="w-4 h-4" />, section: 'ai' },
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4" />, section: 'app' },
  { id: 'personalization', label: 'Personalization', icon: <Sparkles className="w-4 h-4" />, section: 'app' },
  { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard className="w-4 h-4" />, section: 'app' },
  { id: 'about', label: 'About', icon: <Info className="w-4 h-4" />, section: 'bottom' },
];

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Narrow windows get a horizontal tab bar instead of the side rail. */
  compact?: boolean;
  settings: AppSettings;
  onSave: (newSettings: AppSettings) => void;
  /** Transient confirmation messages (e.g. "Provider saved."). */
  onNotify?: (message: string) => void;
  appVersion: string;
  updateState: AppUpdateState;
  onCheckUpdates: () => void;
  onDownloadUpdate: () => void;
  onInstallUpdate: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  compact = false,
  settings,
  onSave,
  onNotify,
  appVersion,
  updateState,
  onCheckUpdates,
  onDownloadUpdate,
  onInstallUpdate,
}) => {
  const [currentTab, setCurrentTab] = useState<SettingsTab>('endpoints');
  const [formData, setFormData] = useState<AppSettings>({
    ...settings,
    shortcuts: resolveShortcuts(settings.shortcuts),
    compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
  });
  // Mirror of formData so commitForm can compute the next value synchronously
  // and persist it immediately — settings save live, closing needs no step.
  const formDataRef = useRef(formData);
  formDataRef.current = formData;
  const commitForm = useCallback(
    (updater: AppSettings | ((prev: AppSettings) => AppSettings)) => {
      const next =
        typeof updater === 'function' ? updater(formDataRef.current) : updater;
      formDataRef.current = next;
      setFormData(next);
      onSave(next);
    },
    [onSave]
  );
  const [recording, setRecording] = useState<keyof ShortcutConfig | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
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

  // Scroll the active tab into prominent view in compact mode
  useEffect(() => {
    if (!compact) return;
    const tabBar = document.querySelector('[data-settings-tab-bar]') as HTMLElement;
    if (!tabBar) return;
    const activeTab = tabBar.querySelector(`[data-tab="${currentTab}"]`) as HTMLElement;
    if (activeTab) {
      // Center the active tab in the visible area
      const tabBarRect = tabBar.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      const scrollLeft = tabBar.scrollLeft;
      const tabCenter = tabRect.left - tabBarRect.left + scrollLeft + tabRect.width / 2;
      const barCenter = tabBarRect.width / 2;
      tabBar.scrollTo({
        left: tabCenter - barCenter,
        behavior: 'smooth',
      });
    }
  }, [currentTab, compact]);

  const activeSystemRole =
    formData.systemRoles.find((r) => r.id === activeSystemRoleId) ?? null;
  const isBuiltInRole = !!activeSystemRole?.builtin;

  // Closing an editor discards its working copy. A brand-new provider only
  // exists in the draft, so cancelling simply leaves the list untouched.
  const cancelProviderEditor = () => {
    setProviderDiscardConfirm(false);
    setProviderDraft(null);
    setNewEndpointId(null);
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
      commitForm((fd) => ({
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
      shortcuts: resolveShortcuts(settings.shortcuts),
      compression: { ...defaultCompressionSettings, ...(settings.compression || {}) },
    });
    setCurrentTab('endpoints');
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
    commitForm((prev) => ({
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
    applyTheme(formData.theme, formData.themeMode);
    applyUiPreferences(formData);
  }, [isOpen, formData.theme, formData.themeMode, formData.fontFamily, formData.highContrastText]);

  // Settings commit live via commitForm, so closing just dismisses —
  // there is nothing staged to save (and no "saved" toast to show).
  const requestClose = useCallback(() => {
    onClose();
  }, [onClose]);

  // Esc steps back one level instead of dropping the whole modal.
  // ArrowLeft/ArrowRight cycle the settings tabs for faster navigation.
  useEffect(() => {
    if (!isOpen) return;
    const TAB_ORDER: SettingsTab[] = [
      'endpoints',
      'system',
      'compression',
      'appearance',
      'personalization',
      'shortcuts',
      'about',
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      // Don't hijack arrows while typing in a field or recording a shortcut.
      if (recording || providerDraft || openSystemRoleEditor) return;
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
      // Drop focus from the previously clicked tab button so arrow-key
      // navigation doesn't leave a focus ring around it.
      (document.activeElement as HTMLElement | null)?.blur?.();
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
    providerDraft,
    systemRoleDiscardConfirm,
    openSystemRoleEditor,
    requestClose,
    requestCloseProviderEditor,
    requestCloseSystemRoleEditor,
  ]);

  // Escape steps back one level instead of dropping the whole modal. Runs
  // on the shared escape stack so nested popovers inside settings consume
  // the key before this does.
  useEffect(() => {
    if (!isOpen) return;
    return pushEscape(() => {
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
      if (providerDraft) {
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
    });
  }, [
    isOpen,
    recording,
    confirmReset,
    providerDiscardConfirm,
    providerDraft,
    systemRoleDiscardConfirm,
    openSystemRoleEditor,
    requestClose,
    requestCloseProviderEditor,
    requestCloseSystemRoleEditor,
  ]);

  if (!isOpen) return null;

  const handleAddEndpoint = () => {
    const newId = 'ep-' + Date.now();
    // Start blank — the template picker inside the editor is the entry point,
    // so nothing is pre-filled with the wrong provider's defaults.
    const newEp: EndpointConfig = {
      id: newId,
      name: '',
      baseUrl: '',
      apiKey: '',
      models: [],
    };
    // Held as a draft until the user saves; nothing touches formData yet.
    setProviderDraft(newEp);
    setNewEndpointId(newId);
  };

  const handleOpenEndpoint = (ep: EndpointConfig) => {
    setProviderDraft({ ...ep, models: ep.models.map((m) => ({ ...m })) });
    setNewEndpointId(null);
  };

  const handleSaveProvider = () => {
    if (!providerDraft) return;
    const draft: EndpointConfig = {
      ...providerDraft,
      name: providerDraft.name.trim(),
      baseUrl: normalizeBaseUrl(providerDraft.baseUrl),
      apiKey: providerDraft.apiKey.trim(),
    };
    const isNew = !!newEndpointId;
    const previous = formDataRef.current.endpoints.find((e) => e.id === draft.id);
    const changed =
      isNew ||
      !previous ||
      JSON.stringify({ ...previous, models: previous.models ?? [] }) !==
        JSON.stringify({ ...draft, models: draft.models ?? [] });
    commitForm((fd) => {
      const exists = fd.endpoints.some((e) => e.id === draft.id);
      return {
        ...fd,
        endpoints: exists
          ? fd.endpoints.map((e) => (e.id === draft.id ? draft : e))
          : [...fd.endpoints, draft],
        activeEndpointId: fd.activeEndpointId || draft.id,
      };
    });
    if (changed) {
      onNotify?.(isNew ? 'Provider added.' : 'Provider saved.');
    }
    setNewEndpointId(null);
    setProviderDraft(null);
  };

  const handleRemoveEndpoint = (id: string) => {
    commitForm((fd) => {
      const remaining = fd.endpoints.filter((e) => e.id !== id);
      return {
        ...fd,
        endpoints: remaining,
        activeEndpointId:
          fd.activeEndpointId === id ? remaining[0]?.id : fd.activeEndpointId,
      };
    });
  };

  const handleDeleteProvider = () => {
    if (!providerDraft) return;
    handleRemoveEndpoint(providerDraft.id);
    cancelProviderEditor();
  };

  // Right-click "Delete" on a provider row in the list.
  const handleDeleteEndpointFromList = (ep: EndpointConfig) => {
    handleRemoveEndpoint(ep.id);
    if (providerDraft?.id === ep.id) {
      setProviderDraft(null);
      setNewEndpointId(null);
    }
    onNotify?.('Provider deleted.');
  };

  const handleAddSystemRole = () => {
    const newId = 'sys-' + Date.now();
    const newRole: SystemRole = {
      id: newId,
      name: 'New Role',
      prompt: 'You are a helpful assistant.',
      isDefault: false,
    };
    commitForm((fd) => ({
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
    commitForm((fd) => ({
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
    const role = formData.systemRoles.find((r) => r.id === activeSystemRoleId);
    if (role?.builtin) return;
    if (formData.systemRoles.length <= 1) return;
    commitForm((fd) => {
      const remaining = fd.systemRoles.filter((r) => r.id !== activeSystemRoleId);
      return {
        ...fd,
        systemRoles: remaining,
        defaultSystemRoleId:
          fd.defaultSystemRoleId === activeSystemRoleId
            ? remaining[0]?.id
            : fd.defaultSystemRoleId,
      };
    });
    setActiveSystemRoleId(null);
    setEditSystemRoleName('');
    setEditSystemRolePrompt('');
  };

  // Right-click "Delete" on a role row in the list.
  const handleDeleteRoleById = (role: SystemRole) => {
    if (role.builtin || formData.systemRoles.length <= 1) return;
    commitForm((fd) => {
      const remaining = fd.systemRoles.filter((r) => r.id !== role.id);
      return {
        ...fd,
        systemRoles: remaining,
        defaultSystemRoleId:
          fd.defaultSystemRoleId === role.id
            ? remaining[0]?.id
            : fd.defaultSystemRoleId,
      };
    });
    if (activeSystemRoleId === role.id) {
      setActiveSystemRoleId(null);
      setEditSystemRoleName('');
      setEditSystemRolePrompt('');
      setOpenSystemRoleEditor(false);
    }
    onNotify?.('Role deleted.');
  };

  // Clone any role (built-in or custom) into a new editable copy — the
  // quick way to customize a shipped persona without touching the original.
  const handleCloneRole = (role?: SystemRole) => {
    const src =
      role ??
      formDataRef.current.systemRoles.find(
        (r) => r.id === activeSystemRoleId
      );
    if (!src) return;
    const newId = 'sys-' + Date.now();
    const clone: SystemRole = {
      id: newId,
      name: `${src.name} copy`,
      prompt: src.prompt,
      isDefault: false,
      builtin: false,
    };
    commitForm((fd) => ({
      ...fd,
      systemRoles: [...fd.systemRoles, clone],
    }));
    setActiveSystemRoleId(newId);
    setNewSystemRoleId(newId);
    setEditSystemRoleName(clone.name);
    setEditSystemRolePrompt(clone.prompt);
    setOpenSystemRoleEditor(true);
    onNotify?.('Role duplicated.');
  };

  const handleSaveSystemRole = () => {
    if (!activeSystemRoleId || !editSystemRoleName.trim()) return;
    const trimmedName = editSystemRoleName.trim();
    const trimmedPrompt = editSystemRolePrompt.trim();
    const role = formDataRef.current.systemRoles.find(
      (r) => r.id === activeSystemRoleId
    );
    const isNew = !!newSystemRoleId;
    const changed =
      isNew ||
      !role ||
      role.name !== trimmedName ||
      role.prompt !== trimmedPrompt;
    commitForm((fd) => ({
      ...fd,
      systemRoles: fd.systemRoles.map((r) =>
        r.id === activeSystemRoleId
          ? { ...r, name: trimmedName, prompt: trimmedPrompt }
          : r
      ),
    }));
    if (changed) {
      onNotify?.(isNew ? 'Role added.' : 'Role saved.');
    }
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
    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 ease-out text-left ${
      currentTab === tab
        ? 'bg-th-surface text-th-text shadow-sm'
        : 'text-th-muted hover:text-th-text hover:bg-th-hover'
    }`;

  const compactTabClass = (tab: SettingsTab) =>
    `flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all shrink-0 cursor-pointer ${
      currentTab === tab
        ? 'bg-th-surface text-th-text shadow-sm'
        : 'text-th-muted hover:text-th-text hover:bg-th-hover'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={requestClose}
    >
      <div
        className={`bg-th-panel border border-th-border rounded-2xl flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${
          compact
            ? 'w-[96vw] h-[94vh]'
            : 'w-[min(920px,92vw)] h-[min(700px,90vh)] min-h-[480px] min-w-[min(560px,92vw)]'
        }`}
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
            className="p-1 rounded-lg text-th-muted hover:text-th-text hover:bg-th-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body with Tabs */}
        <div className={`flex flex-1 overflow-hidden ${compact ? 'flex-col' : ''}`}>
          {/* Compact: horizontal tab bar */}
          {compact && (
            <div
              data-settings-tab-bar
              className="bg-th-sidebar border-b border-th-border-subtle px-2 pt-2.5 pb-2 flex items-center gap-1 overflow-x-auto scrollbar-hidden shrink-0"
              onWheel={(e) => {
                // Mouse wheel navigates through tabs (vertical scroll → tab switch)
                if (e.deltaY !== 0) {
                  e.preventDefault();
                  const currentIdx = SETTINGS_TABS.findIndex((t) => t.id === currentTab);
                  const delta = e.deltaY > 0 ? 1 : -1;
                  const nextIdx = Math.max(0, Math.min(SETTINGS_TABS.length - 1, currentIdx + delta));
                  if (nextIdx !== currentIdx) {
                    setCurrentTab(SETTINGS_TABS[nextIdx].id);
                  }
                }
              }}
            >
              {SETTINGS_TABS.map((t) => (
                <button
                  key={t.id}
                  data-tab={t.id}
                  onClick={() => setCurrentTab(t.id)}
                  className={compactTabClass(t.id)}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* Left Navigation (desktop) */}
          {!compact && (
          <div
            className="w-52 bg-th-sidebar border-r border-th-border-subtle p-3 flex flex-col gap-1"
            onWheel={(e) => {
              // Mouse wheel navigates through tabs
              if (e.deltaY !== 0) {
                e.preventDefault();
                const currentIdx = SETTINGS_TABS.findIndex((t) => t.id === currentTab);
                const delta = e.deltaY > 0 ? 1 : -1;
                const nextIdx = Math.max(0, Math.min(SETTINGS_TABS.length - 1, currentIdx + delta));
                if (nextIdx !== currentIdx) {
                  setCurrentTab(SETTINGS_TABS[nextIdx].id);
                }
              }
            }}
          >
            <p className="px-3 pt-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
              AI
            </p>
            <button onClick={() => setCurrentTab('endpoints')} className={tabButtonClass('endpoints')}>
              <Globe className="w-4 h-4" />
              Providers
            </button>
            <button onClick={() => setCurrentTab('system')} className={tabButtonClass('system')}>
              <Cpu className="w-4 h-4" />
              Roles
            </button>
            <button onClick={() => setCurrentTab('compression')} className={tabButtonClass('compression')}>
              <Shrink className="w-4 h-4" />
              Compression
            </button>
            <p className="px-3 pt-3 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-th-faint">
              App
            </p>
            <button onClick={() => setCurrentTab('appearance')} className={tabButtonClass('appearance')}>
              <Palette className="w-4 h-4" />
              Appearance
            </button>
            <button onClick={() => setCurrentTab('personalization')} className={tabButtonClass('personalization')}>
              <Sparkles className="w-4 h-4" />
              Personalization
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
          )}

          {/* Provider list and other settings tabs */}
          <div
            key={currentTab}
            className="flex-1 p-6 overflow-y-auto scrollbar-hidden animate-in fade-in slide-in-from-bottom-1 duration-200"
          >
            {currentTab === 'endpoints' && (
              <ProvidersTab
                endpoints={formData.endpoints}
                onAddEndpoint={handleAddEndpoint}
                onOpenEndpoint={handleOpenEndpoint}
                onDeleteEndpoint={handleDeleteEndpointFromList}
              />
            )}

            {currentTab === 'system' && (
              <SystemRolesTab
                systemRoles={formData.systemRoles}
                activeSystemRoleId={activeSystemRoleId}
                onAddRole={handleAddSystemRole}
                onSetDefaultRole={handleSetDefaultRole}
                onOpenRole={handleOpenRole}
                onDeleteRole={handleDeleteRoleById}
                onCloneRole={handleCloneRole}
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
                smoothCursor={formData.smoothCursor}
                textSizeScale={formData.textSizeScale}
                messageWidthScale={formData.messageWidthScale}
                onThemeSelect={(themeId) =>
                  // Every theme has dark + light variants now, so picking a
                  // theme never needs to change the color-scheme mode.
                  commitForm((prev) => ({ ...prev, theme: themeId }))
                }
                onThemeModeSelect={(mode) =>
                  commitForm((prev) => ({ ...prev, themeMode: mode }))
                }
                onFontSelect={(fontId) =>
                  commitForm((prev) => ({ ...prev, fontFamily: fontId }))
                }
                onHighContrastToggle={(enabled) =>
                  commitForm((prev) => ({ ...prev, highContrastText: enabled }))
                }
                onSmoothCursorToggle={(enabled) =>
                  commitForm((prev) => ({ ...prev, smoothCursor: enabled }))
                }
                onTextSizeScaleChange={(value) =>
                  commitForm((prev) => ({ ...prev, textSizeScale: value }))
                }
                onMessageWidthScaleChange={(value) =>
                  commitForm((prev) => ({ ...prev, messageWidthScale: value }))
                }
              />
            )}

            {currentTab === 'personalization' && (
              <PersonalizationTab
                personalizeChatTitles={formData.personalizeChatTitles ?? true}
                onPersonalizeChatTitlesChange={(enabled) =>
                  commitForm((prev) => ({ ...prev, personalizeChatTitles: enabled }))
                }
                collapseThinking={formData.collapseThinking ?? true}
                onCollapseThinkingChange={(enabled) =>
                  commitForm((prev) => ({ ...prev, collapseThinking: enabled }))
                }
                scrollbarPosition={formData.scrollbarPosition}
                onScrollbarPositionChange={(position) =>
                  commitForm((prev) => ({ ...prev, scrollbarPosition: position }))
                }
              />
            )}

            {currentTab === 'about' && (
              <AboutTab
                appVersion={appVersion}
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
            takenCombos={SHORTCUT_FIELDS.filter((f) => f.key !== recording)
              .map((f) => ({
                combo:
                  {
                    ...defaultShortcuts,
                    ...(formData.shortcuts || {}),
                  }[f.key] ?? '',
                label: f.label,
              }))
              .filter((t) => t.combo)}
            onCancel={() => setRecording(null)}
            onConfirm={(combo) => {
              commitForm({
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
              commitForm({ ...formData, shortcuts: { ...defaultShortcuts } });
              setConfirmReset(false);
            }}
          />
        )}

        {/* Provider creation and editing share the same focused modal flow. */}
        {providerDraft && (
          <ProviderEditor
            draft={providerDraft}
            isNew={!!newEndpointId}
            onDraftChange={setProviderDraft}
            onBack={requestCloseProviderEditor}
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
            readOnly={isBuiltInRole}
            isNew={!!newSystemRoleId}
            name={editSystemRoleName}
            prompt={editSystemRolePrompt}
            isDefault={activeSystemRole?.isDefault}
            onNameChange={setEditSystemRoleName}
            onPromptChange={setEditSystemRolePrompt}
            onSetDefault={
              activeSystemRoleId ? () => handleSetDefaultRole(activeSystemRoleId) : undefined
            }
            onClone={handleCloneRole}
            onClose={requestCloseSystemRoleEditor}
            onSave={closeSystemRoleEditor}
            onDelete={() => {
              handleDeleteSystemRole();
              setNewSystemRoleId(null);
              setOpenSystemRoleEditor(false);
            }}
            canDelete={!isBuiltInRole && formData.systemRoles.length > 1}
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
