/**
 * LocalStorage management for YouTube No-Ads
 */

const STORAGE_KEY = 'txtVideoUrls';
export const THEME_KEY = 'youtube_no_ads_theme';

/**
 * Loads saved URL text from localStorage.
 * @returns {string}
 */
export function loadSavedUrls() {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * Saves URL text to localStorage. Cleans up entry if text is empty.
 * @param {string} text
 */
export function saveUrls(text) {
  try {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Loads saved theme preference.
 * @returns {'auto' | 'dark' | 'light'}
 */
export function loadSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'light' ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * Saves theme preference. Removes stored override when returning to 'auto' (system default).
 * @param {'auto' | 'dark' | 'light'} theme
 */
export function saveTheme(theme) {
  try {
    if (theme === 'dark' || theme === 'light') {
      localStorage.setItem(THEME_KEY, theme);
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  } catch {
    // Ignore errors
  }
}
