import { afterEach, expect, it, vi } from 'vitest';
import { clearSavedSession, STORAGE_KEY } from '../../src/ui/storage';

afterEach(() => vi.unstubAllGlobals());

it('removes only the legacy session key without reading it', () => {
  const getItem = vi.fn();
  const removeItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem, removeItem });
  clearSavedSession();
  expect(removeItem.mock.calls).toEqual([[STORAGE_KEY]]);
  expect(getItem).not.toHaveBeenCalled();
});

it('continues when the browser denies storage access', () => {
  vi.stubGlobal('localStorage', { removeItem: () => { throw new Error('Storage denied'); } });
  expect(clearSavedSession).not.toThrow();
});
