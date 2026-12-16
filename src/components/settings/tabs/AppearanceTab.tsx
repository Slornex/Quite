import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Moon, Search, Sun, MonitorSmartphone, Circle, Type, Contrast, MousePointer2, ZoomIn, Minimize, RotateCcw, AlignLeft, AlignRight } from 'lucide-react';
import { FontId, ThemeId, ThemeMode, ScrollbarPosition } from '../../../types';
import { FONTS, THEMES, resolveVariantMode, themePreview } from '../../../services/themes';
import { DEFAULT_MESSAGE_WIDTH_SCALE, DEFAULT_TEXT_SIZE_SCALE } from '../../../services/storage';
import { useDismissable } from '../../../hooks/useToasts';

interface AppearanceTabProps {
  theme?: ThemeId;
  themeMode?: ThemeMode;
  fontFamily?: FontId;
  highContrastText?: boolean;
  smoothCursor?: boolean;
  textSizeScale?: number;
  messageWidthScale?: number;
  scrollbarPosition?: ScrollbarPosition;
  onThemeSelect: (themeId: ThemeId) => void;
  onThemeModeSelect: (mode: ThemeMode) => void;
  onFontSelect: (fontId: FontId) => void;
  onHighContrastToggle: (enabled: boolean) => void;
  onSmoothCursorToggle: (enabled: boolean) => void;
  onTextSizeScaleChange: (value: number) => void;
  onMessageWidthScaleChange: (value: number) => void;
  onScrollbarPositionChange?: (position: ScrollbarPosition) => void;
}

const MODES: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { id: 'auto', label: 'Auto', icon: <MonitorSmartphone className="w-3.5 h-3.5" /> },
  { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
  { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'oled', label: 'OLED Dark', icon: <Circle className="w-3.5 h-3.5 fill-current" /> },
];

export const AppearanceTab: React.FC<AppearanceTabProps> = ({
  theme,
  themeMode = 'auto',
  fontFamily = 'default',
  highContrastText = false,
  smoothCursor = true,
  textSizeScale = DEFAULT_TEXT_SIZE_SCALE,
  messageWidthScale = DEFAULT_MESSAGE_WIDTH_SCALE,
  scrollbarPosition = 'right',
  onThemeSelect,
  onThemeModeSelect,
  onFontSelect,
  onHighContrastToggle,
  onSmoothCursorToggle,
  onTextSizeScaleChange,
  onMessageWidthScaleChange,
  onScrollbarPositionChange,
}) => {
  // Every theme has a dark and a light variant — previews show the variant
  // that the current mode setting resolves to.
  const effectiveMode = resolveVariantMode(themeMode);

  // Font picker dropdown state
  const [fontOpen, setFontOpen] = useState(false);
  const [fontQuery, setFontQuery] = useState('');
  const fontRef = useDismissable(fontOpen, () => setFontOpen(false));
  const activeFont = FONTS.find((f) => f.id === fontFamily) ?? FONTS[0];
  const filteredFonts = useMemo(() => {
    const q = fontQuery.trim().toLowerCase();
    if (!q) return FONTS;
    return FONTS.filter((f) => f.name.toLowerCase().includes(q));
  }, [fontQuery]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h3 className="text-sm font-semibold text-th-text mb-1">Appearance</h3>
        <p className="text-xs text-th-muted">
          Choose a theme, font, and readability options for your workspace.
        </p>
      </div>

      {/* Color scheme */}
      <div className="flex flex-col gap-2">
        <label className="text-[10px] text-th-faint font-medium uppercase tracking-wider">
          Color scheme
        </label>
        <div className="flex gap-1.5 p-1 bg-th-panel border border-th-border rounded-xl w-fit">
          {MODES.map((m) => {
            const active = themeMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onThemeModeSelect(m.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-th-surface text-th-text shadow-sm border border-th-border-strong'
                    : 'text-th-muted hover:text-th-text hover:bg-th-hover hover:border-th-border border border-transparent'
                }`}
              >
                {m.icon}
                {m.label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-th-faint">
          {themeMode === 'auto'
            ? 'Follows your operating system light/dark setting.'
            : themeMode === 'dark'
              ? 'Always use the dark variant of your theme.'
              : themeMode === 'oled'
                ? 'Use pure black backgrounds with your selected theme accents.'
                : 'Always use the light variant of your theme.'}
        </p>
      </div>

      {/* Font family */}
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-1.5 text-[10px] text-th-faint font-medium uppercase tracking-wider">
          <Type className="w-3 h-3" />
          Font
        </label>
        <div className="relative w-fit" ref={fontRef}>
          <button
            type="button"
            onClick={() => {
              setFontOpen((v) => !v);
              setFontQuery('');
            }}
            className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-th-border bg-th-panel hover:bg-th-hover hover:border-th-border-strong transition-colors cursor-pointer"
          >
            <span className="text-sm text-th-text" style={{ fontFamily: activeFont.stack }}>
              {activeFont.name}
            </span>
            <span className="text-[10px] text-th-faint font-mono">Aa</span>
            <ChevronDown className={`w-3.5 h-3.5 text-th-muted transition-transform ${fontOpen ? 'rotate-180' : ''}`} />
          </button>

          {fontOpen && (
            <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-th-border bg-th-panel shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="p-2 border-b border-th-border">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-th-faint pointer-events-none" />
                  <input
                    autoFocus
                    value={fontQuery}
                    onChange={(e) => setFontQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setFontOpen(false);
                      }
                    }}
                    placeholder="Search fonts..."
                    className="w-full bg-th-input text-th-text placeholder:text-th-faint text-xs rounded-lg pl-8 pr-2.5 py-1.5 hover:border-th-border-strong focus:outline-none border border-th-border focus:border-th-border-strong"
                  />
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
                {filteredFonts.length === 0 ? (
                  <div className="px-3 py-3 text-center text-xs text-th-muted">No fonts found</div>
                ) : (
                  filteredFonts.map((f) => {
                    const active = fontFamily === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          onFontSelect(f.id);
                          setFontOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                          active
                            ? 'text-th-text bg-th-surface font-medium'
                            : 'text-th-muted hover:text-th-text hover:bg-th-hover'
                        }`}
                        style={{ fontFamily: f.stack }}
                      >
                        <span className="truncate">{f.name}</span>
                        {active && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" strokeWidth={3} />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* High contrast text */}
      <div className="flex items-center justify-between bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <Contrast className="w-4 h-4 text-th-muted shrink-0" />
          <div>
            <p className="text-sm text-th-text font-medium">High contrast text</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Boosts text contrast for easier readability.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={highContrastText}
          onClick={() => onHighContrastToggle(!highContrastText)}
          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
            highContrastText ? 'bg-emerald-500' : 'bg-th-elevated'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
              highContrastText ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      {/* Smooth cursor */}
      <div className="flex items-center justify-between bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center gap-3">
          <MousePointer2 className="w-4 h-4 text-th-muted shrink-0" />
          <div>
            <p className="text-sm text-th-text font-medium">Smooth text caret</p>
            <p className="text-[11px] text-th-faint mt-0.5">
              Animated caret that glides and stretches in text fields.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={smoothCursor}
          onClick={() => onSmoothCursorToggle(!smoothCursor)}
          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
            smoothCursor ? 'bg-emerald-500' : 'bg-th-elevated'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
              smoothCursor ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>

      {/* Text size scale */}
      <div className="flex flex-col gap-2 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Type className="w-4 h-4 text-th-muted shrink-0" />
            <div>
              <p className="text-sm text-th-text font-medium">Text size</p>
              <p className="text-[11px] text-th-faint mt-0.5">
                Scale chat message text size ({Math.round(textSizeScale * 100)}%)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-th-muted">{Math.round(textSizeScale * 100)}%</span>
            {textSizeScale !== 1.1 && (
              <button
                type="button"
                onClick={() => onTextSizeScaleChange(1.1)}
                title="Reset to default (110%)"
                className="p-1 rounded-md text-th-muted hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min="0.8"
          max="1.5"
          step="0.01"
          value={textSizeScale}
          onChange={(e) => onTextSizeScaleChange(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-th-elevated rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-th-cta [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:duration-150 [&::-webkit-slider-thumb]:ease-out [&::-webkit-slider-thumb]:hover:bg-th-cta-hover"
        />
      </div>

      {/* Message width scale */}
      <div className="flex flex-col gap-2 bg-th-panel border border-th-border rounded-xl px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Minimize className="w-4 h-4 text-th-muted shrink-0" />
            <div>
              <p className="text-sm text-th-text font-medium">Message width</p>
              <p className="text-[11px] text-th-faint mt-0.5">
                Scale message width limits ({Math.round(messageWidthScale * 100)}%)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-th-muted">{Math.round(messageWidthScale * 100)}%</span>
            {messageWidthScale !== 1.0 && (
              <button
                type="button"
                onClick={() => onMessageWidthScaleChange(1.0)}
                title="Reset to default (100%)"
                className="p-1 rounded-md text-th-muted hover:text-th-text hover:bg-th-hover transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min="0.7"
          max="1.0"
          step="0.01"
          value={messageWidthScale}
          onChange={(e) => onMessageWidthScaleChange(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-th-elevated rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-th-cta [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:transition-all [&::-webkit-slider-thumb]:duration-150 [&::-webkit-slider-thumb]:ease-out [&::-webkit-slider-thumb]:hover:bg-th-cta-hover"
        />
      </div>

      {/* Scrollbar position */}
      <div className="flex flex-col gap-2">
        <label className="text-[10px] text-th-faint font-medium uppercase tracking-wider">
          Chat scrollbar position
        </label>
        <div className="flex gap-1.5 p-1 bg-th-panel border border-th-border rounded-xl w-fit">
          {[
            { id: 'right' as const, label: 'Right', icon: <AlignRight className="w-3.5 h-3.5" /> },
            { id: 'left' as const, label: 'Left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
          ].map((opt) => {
            const active = scrollbarPosition === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onScrollbarPositionChange?.(opt.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-th-surface text-th-text shadow-sm border border-th-border-strong'
                    : 'text-th-muted hover:text-th-text hover:bg-th-hover hover:border-th-border border border-transparent'
                }`}
              >
                {opt.icon}
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-th-faint">
          Position of the custom chat scrollbar that shows message previews on hover.
        </p>
      </div>

      {/* Theme picker — each theme has dark + light variants picked by mode */}
      <div className="flex flex-col gap-2.5">
        <label className="flex items-center gap-1.5 text-[10px] text-th-faint font-medium uppercase tracking-wider">
          {effectiveMode === 'dark' ? (
            <Moon className="w-3 h-3" />
          ) : (
            <Sun className="w-3 h-3" />
          )}
          Themes
        </label>
        <div className="grid grid-cols-2 gap-3">
          {THEMES.map((t) => {
            const preview = themePreview(t, effectiveMode, themeMode === 'oled');
            const active = (theme || 'obsidian') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onThemeSelect(t.id)}
                  className={`group relative flex flex-col rounded-xl border text-left transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-emerald-500/70 bg-th-surface ring-1 ring-emerald-500/30 shadow-lg shadow-emerald-500/5'
                      : 'border-th-border bg-th-panel hover:bg-th-hover hover:border-th-border-strong hover:-translate-y-0.5 hover:shadow-md'
                  }`}
                >
                  {/* Mini chat UI preview */}
                  <div
                    className="w-full h-20 rounded-t-[11px] overflow-hidden border-b border-black/20 relative"
                    style={{ backgroundColor: preview.bg }}
                  >
                    {/* Fake titlebar */}
                    <div
                      className="h-3.5 w-full flex items-center gap-1 px-1.5"
                      style={{ backgroundColor: preview.sidebar }}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: preview.accent, opacity: 0.8 }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: preview.surface }} />
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: preview.surface }} />
                    </div>
                    <div className="flex h-[calc(100%-0.875rem)]">
                      {/* Sidebar */}
                      <div
                        className="w-1/4 h-full p-1.5 flex flex-col gap-1 border-r border-black/10"
                        style={{ backgroundColor: preview.sidebar }}
                      >
                        <span
                          className="w-full h-1 rounded-full opacity-70"
                          style={{ backgroundColor: preview.accent }}
                        />
                        <span
                          className="w-3/4 h-1 rounded-full opacity-35"
                          style={{ backgroundColor: preview.surface }}
                        />
                        <span
                          className="w-2/3 h-1 rounded-full opacity-25"
                          style={{ backgroundColor: preview.surface }}
                        />
                      </div>
                      {/* Chat area */}
                      <div className="flex-1 p-1.5 flex flex-col justify-between">
                        <div className="flex justify-end">
                          <span
                            className="w-9 h-2 rounded-md"
                            style={{ backgroundColor: preview.userBubble }}
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span
                            className="w-10 h-2 rounded-md"
                            style={{ backgroundColor: preview.surface }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full ml-auto"
                            style={{ backgroundColor: preview.accent }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Theme name */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <p className="text-xs font-semibold text-th-text truncate">{t.name}</p>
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
    </div>
  );
};
