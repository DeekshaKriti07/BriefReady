export const STORAGE_KEY = 'briefready:session:v1';

// Remove sessions left by older builds without opening or migrating their data.
export function clearSavedSession(): void {
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  } catch {
    // The browser may deny access to storage. The workspace still runs in memory.
  }
}
