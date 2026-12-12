import type { FontId } from '../types';

type FontLoader = () => Promise<unknown>;

/**
 * Bundled fontsource stylesheets are NOT imported globally — each family is
 * fetched as a separate CSS chunk the first time it is selected, keeping the
 * initial bundle small for users who never open the font picker.
 */
const FONT_LOADERS: Partial<Record<FontId, FontLoader>> = {
  inter: () => import('@fontsource-variable/inter'),
  roboto: () => import('@fontsource-variable/roboto-flex'),
  'open-sans': () => import('@fontsource-variable/open-sans'),
  nunito: () => import('@fontsource-variable/nunito'),
  quicksand: () => import('@fontsource-variable/quicksand'),
  'space-grotesk': () => import('@fontsource-variable/space-grotesk'),
  mono: () => import('@fontsource-variable/jetbrains-mono'),
};

const requested = new Set<FontId>();

/** Loads the bundled stylesheet for a font picker selection, at most once. */
export function ensureFontLoaded(id?: FontId): void {
  if (!id || requested.has(id)) return;
  const loader = FONT_LOADERS[id];
  if (!loader) return;
  requested.add(id);
  void loader().catch(() => requested.delete(id));
}
