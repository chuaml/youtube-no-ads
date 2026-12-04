// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadSavedUrls, saveUrls, loadSavedTheme, saveTheme } from './storage.js';

describe('storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadSavedUrls / saveUrls', () => {
    it('returns an empty string when no URLs are saved', () => {
      expect(loadSavedUrls()).toBe('');
    });

    it('trims and persists non-empty URL text', () => {
      saveUrls('  https://youtu.be/dQw4w9WgXcQ  \n');
      expect(loadSavedUrls()).toBe('https://youtu.be/dQw4w9WgXcQ');
    });

    it('removes the stored entry when saving empty, whitespace, or non-string input', () => {
      saveUrls('https://youtu.be/dQw4w9WgXcQ');
      expect(loadSavedUrls()).toBe('https://youtu.be/dQw4w9WgXcQ');

      saveUrls('   \n\t  ');
      expect(loadSavedUrls()).toBe('');
      expect(localStorage.getItem('txtVideoUrls')).toBeNull();

      saveUrls('https://youtu.be/dQw4w9WgXcQ');
      saveUrls(null);
      expect(loadSavedUrls()).toBe('');
      expect(localStorage.getItem('txtVideoUrls')).toBeNull();
    });

    it('falls back gracefully when localStorage throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });
      vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });

      expect(loadSavedUrls()).toBe('');
      expect(() => saveUrls('https://youtu.be/dQw4w9WgXcQ')).not.toThrow();
      expect(() => saveUrls('')).not.toThrow();
    });
  });

  describe('loadSavedTheme / saveTheme', () => {
    it('defaults to auto when no theme is stored', () => {
      expect(loadSavedTheme()).toBe('auto');
    });

    it('saves explicit themes and removes stored override when saving auto', () => {
      saveTheme('dark');
      expect(loadSavedTheme()).toBe('dark');

      saveTheme('light');
      expect(loadSavedTheme()).toBe('light');

      saveTheme('auto');
      expect(loadSavedTheme()).toBe('auto');
      expect(localStorage.getItem('youtube_no_ads_theme')).toBeNull();
    });

    it('falls back to auto for unexpected stored theme values', () => {
      localStorage.setItem('youtube_no_ads_theme', 'sepia');
      expect(loadSavedTheme()).toBe('auto');
    });

    it('falls back gracefully when localStorage throws', () => {
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(loadSavedTheme()).toBe('auto');
      expect(() => saveTheme('dark')).not.toThrow();
    });
  });
});
