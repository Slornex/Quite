const store = new Map<string, string>();

export const sessionKeys = {
  set(id: string, key: string): void {
    if (key && key.trim()) {
      store.set(id, key);
    } else {
      store.delete(id);
    }
  },
  get(id: string): string {
    return store.get(id) ?? '';
  },
  has(id: string): boolean {
    return store.has(id);
  },
  clear(): void {
    store.clear();
  },
};