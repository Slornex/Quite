export async function hashApiKey(key: string): Promise<string> {
  if (!key || !key.trim()) return '';

  const value = key.trim();

  try {
    if (globalThis.crypto?.subtle) {
      const data = new TextEncoder().encode(value);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fall through to non-crypto fallback
  }

  // Fallback: FNV-1a 32-bit (non-cryptographic) so we never persist plaintext.
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function verifyApiKeyHash(key: string, hash: string): Promise<boolean> {
  if (!hash) return false;
  return (await hashApiKey(key)) === hash;
}