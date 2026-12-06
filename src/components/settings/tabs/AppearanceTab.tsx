import React from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { ThemeId } from '../../../types';
import { THEMES } from '../../../services/themes';

interface AppearanceTabProps {
  theme?: ThemeId;
  onThemeSelect: (themeId: ThemeId) => void;
}

export const AppearanceTab: React.FC<AppearanceTabProps> = ({
  theme,
  onThemeSelect,
}) => {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Appearance</h3>
        <p className="text-xs text-th-muted">
          Choose a theme for your workspace. Changes preview immediately.
        </p>
      </div>

      {(['dark', 'light'] as const).map((mode) => (
        <div key={mode} className="flex flex-col gap-2.5">
          <label className="flex items-center gap-1.5 text-[10px] text-th-faint font-medium uppercase tracking-wider">
            {mode === 'dark' ? (
              <Moon className="w-3 h-3" />
            ) : (
              <Sun className="w-3 h-3" />
            )}
            {mode === 'dark' ? 'Dark Themes' : 'Light Themes'}
          </label>
          <div className="grid grid-cols-2 gap-3">
            {THEMES.filter((t) => t.mode === mode).map((t) => {
              const active = (theme || 'dark') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onThemeSelect(t.id)}
                  className={`group relative flex flex-col rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-emerald-500/70 bg-th-surface ring-1 ring-emerald-500/30 shadow-lg shadow-emerald-500/5'
                      : 'border-th-border bg-th-panel hover:border-th-border-strong hover:-translate-y-0.5 hover:shadow-md'
                  }`}
                >
                  {/* Mini chat UI preview */}
                  <div
                    className="w-full h-20 rounded-t-[11px] overflow-hidden border-b border-black/20 relative"
                    style={{ backgroundColor: t.preview.bg }}
                  >
                    {/* Fake titlebar */}
                    <div
                      className="h-3.5 w-full flex items-center gap-1 px-1.5"
                      style={{ backgroundColor: t.preview.sidebar }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.preview.accent, opacity: 0.8 }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.preview.surface }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: t.preview.surface }} />
                    </div>
                    <div className="flex h-[calc(100%-0.875rem)]">
                      {/* Sidebar */}
                      <div
                        className="w-1/4 h-full p-1.5 flex flex-col gap-1 border-r border-black/10"
                        style={{ backgroundColor: t.preview.sidebar }}
                      >
                        <span
                          className="w-full h-1 rounded-full opacity-70"
                          style={{ backgroundColor: t.preview.accent }}
                        />
                        <span
                          className="w-3/4 h-1 rounded-full opacity-35"
                          style={{ backgroundColor: t.preview.surface }}
                        />
                        <span
                          className="w-2/3 h-1 rounded-full opacity-25"
                          style={{ backgroundColor: t.preview.surface }}
                        />
                      </div>
                      {/* Chat area */}
                      <div className="flex-1 p-1.5 flex flex-col justify-between">
                        <div className="flex justify-end">
                          <span
                            className="w-9 h-2 rounded-md"
                            style={{ backgroundColor: t.preview.userBubble }}
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span
                            className="w-10 h-2 rounded-md"
                            style={{ backgroundColor: t.preview.surface }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full ml-auto"
                            style={{ backgroundColor: t.preview.accent }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Theme name + description */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-th-text truncate">{t.name}</p>
                      <p className="text-[10px] text-th-muted truncate mt-0.5">{t.description}</p>
                    </div>
                    {active && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                        <Check className="w-3 h-3" strokeWidth={3} />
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
  );
};
