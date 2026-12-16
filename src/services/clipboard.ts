/**
 * Copies text to the clipboard. Prefers the Electron main-process bridge
 * (the renderer's permission handlers deny navigator.clipboard permissions),
 * then falls back to the web Clipboard API and finally execCommand for
 * embedded/older webviews. Resolves true when the write succeeded.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    const bridge = window.electronAPI?.clipboardWrite;
    if (bridge && (await bridge(text))) return true;
  } catch {
    // Fall through to the web API.
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Last resort for contexts without the async Clipboard API.
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
