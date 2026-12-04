/**
 * Main application coordinator for YouTube No-Ads
 */

import { parseInputLines, extractShareTargetLink } from './url-parser.js';
import { FeedReconciler } from './feed-reconciler.js';
import { THEME_KEY, loadSavedUrls, saveUrls, loadSavedTheme, saveTheme } from './storage.js';
import { detectDeviceMode, detectDisplayMode, getDeviceModeBadgeInfo } from './device-mode.js';

const SAMPLE_VIDEOS = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=jNQXAC9IVRw',
  'https://www.youtube.com/watch?v=9bZkp7q19f0',
].join('\n');

/**
 * Registers the PWA Service Worker for caching and offline capabilities.
 */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silently ignore in environments where Service Worker is restricted
      });
    });
  }
}

/**
 * Initializes the YouTube No-Ads app.
 */
function initApp() {
  const txtVideoUrls = document.getElementById('txtVideoUrls');
  const videoContainer = document.getElementById('video-container');
  const btnPaste = document.getElementById('btnPaste');
  const btnClear = document.getElementById('btnClear');
  const btnSample = document.getElementById('btnSample');
  const feedStatus = document.getElementById('feedStatus');
  const deviceModeBadge = document.getElementById('deviceModeBadge');
  const deviceModeIcon = document.getElementById('deviceModeIcon');
  const deviceModeLabel = document.getElementById('deviceModeLabel');
  const btnThemeToggle = document.getElementById('btnThemeToggle');
  const themeIcon = document.getElementById('themeIcon');

  if (!txtVideoUrls || !videoContainer) return;

  // Update Device Mode Indicator (Mobile vs Desktop)
  function updateDeviceModeIndicator() {
    if (!deviceModeBadge) return;
    const deviceMode = detectDeviceMode();
    const displayMode = detectDisplayMode();
    const info = getDeviceModeBadgeInfo(deviceMode, {
      displayMode,
      viewportWidth: window.innerWidth,
    });

    deviceModeBadge.setAttribute('data-device-mode', info.mode);
    deviceModeBadge.setAttribute('title', info.title);
    deviceModeBadge.setAttribute('aria-label', info.ariaLabel);
    if (deviceModeIcon) deviceModeIcon.textContent = info.icon;
    if (deviceModeLabel) deviceModeLabel.textContent = info.label;
  }

  updateDeviceModeIndicator();
  window.addEventListener('resize', updateDeviceModeIndicator, { passive: true });

  // Fallback auto-hide for sticky top bar where CSS scroll-state queries aren't supported
  const topBar = document.querySelector('.top-bar');
  if (topBar && (typeof CSS === 'undefined' || !CSS.supports('container-type', 'scroll-state'))) {
    let lastScrollY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const y = Math.max(0, Math.min(window.scrollY, maxScroll));
        if (y === lastScrollY) return;
        topBar.classList.toggle('is-hidden', y > lastScrollY && y > topBar.offsetHeight);
        lastScrollY = y;
      },
      { passive: true }
    );
  }

  // Initialize Theme (<meta name="color-scheme"> + data-theme fallback + cross-tab sync)
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  let currentTheme = loadSavedTheme();
  applyTheme(currentTheme, { persist: false });

  function applyTheme(theme, { persist = true } = {}) {
    currentTheme = theme === 'dark' || theme === 'light' ? theme : 'auto';
    if (persist) {
      saveTheme(currentTheme);
    }

    if (currentTheme === 'dark') {
      if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', 'dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      if (themeIcon) themeIcon.textContent = '🌙';
      if (btnThemeToggle) {
        btnThemeToggle.setAttribute('title', 'Theme: Dark (click to switch to Light)');
        btnThemeToggle.setAttribute('aria-label', 'Theme: Dark');
      }
    } else if (currentTheme === 'light') {
      if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', 'light');
      document.documentElement.setAttribute('data-theme', 'light');
      if (themeIcon) themeIcon.textContent = '☀️';
      if (btnThemeToggle) {
        btnThemeToggle.setAttribute('title', 'Theme: Light (click to switch to Auto)');
        btnThemeToggle.setAttribute('aria-label', 'Theme: Light');
      }
    } else {
      if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', 'light dark');
      document.documentElement.removeAttribute('data-theme');
      if (themeIcon) themeIcon.textContent = '🌓';
      if (btnThemeToggle) {
        btnThemeToggle.setAttribute('title', 'Theme: Auto (click to switch to Dark)');
        btnThemeToggle.setAttribute('aria-label', 'Theme: Auto');
      }
    }
  }

  if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
      const themes = ['auto', 'dark', 'light'];
      const nextIndex = (themes.indexOf(currentTheme) + 1) % themes.length;
      applyTheme(themes[nextIndex]);
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === THEME_KEY) {
      applyTheme(loadSavedTheme(), { persist: false });
    }
  });

  // Update Status Badge
  function updateStatus(parsedCount, lineCount) {
    if (!feedStatus) return;
    if (parsedCount === 0) {
      feedStatus.textContent = '';
      return;
    }
    const skipped = lineCount - parsedCount;
    if (skipped > 0) {
      feedStatus.textContent = `${parsedCount} video${parsedCount > 1 ? 's' : ''} (${skipped} skipped)`;
    } else {
      feedStatus.textContent = `${parsedCount} video${parsedCount > 1 ? 's' : ''}`;
    }
  }

  // Feed Reconciler instance
  const reconciler = new FeedReconciler(videoContainer, {
    onRemove: (idToRemove) => {
      // Remove line with this ID from textarea
      const lines = txtVideoUrls.value.split('\n');
      const filtered = lines.filter((line) => {
        return !line.includes(idToRemove);
      });
      txtVideoUrls.value = filtered.join('\n');
      saveUrls(txtVideoUrls.value);
      updateFeed(false);
    },
    onLoadSample: () => {
      txtVideoUrls.value = SAMPLE_VIDEOS;
      saveUrls(txtVideoUrls.value);
      updateFeed(true);
    },
  });

  // Updates feed and status from current textarea content
  function updateFeed(shouldAutoScroll = true) {
    const rawText = txtVideoUrls.value;
    const nonEmptyLines = rawText.split('\n').filter((l) => l.trim().length > 0);
    const parsedVideos = parseInputLines(rawText);

    saveUrls(rawText);
    reconciler.render(parsedVideos, shouldAutoScroll);
    updateStatus(parsedVideos.length, nonEmptyLines.length);
  }

  // User-intended behavior: autofocus with instant quick-select
  txtVideoUrls.addEventListener('focus', (e) => {
    e.target.select();
  });

  // User-intended behavior: auto-scroll to player feed on input
  txtVideoUrls.addEventListener('input', () => {
    updateFeed(true);
  });

  // Toolbar Actions: Paste
  if (btnPaste) {
    btnPaste.addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (text) {
          const current = txtVideoUrls.value.trim();
          txtVideoUrls.value = current ? `${current}\n${text.trim()}` : text.trim();
          updateFeed(true);
        }
      } catch {
        txtVideoUrls.focus();
      }
    });
  }

  // Toolbar Actions: Clear
  if (btnClear) {
    btnClear.addEventListener('click', () => {
      txtVideoUrls.value = '';
      saveUrls('');
      updateFeed(false);
      txtVideoUrls.focus();
    });
  }

  // Toolbar Actions: Sample
  if (btnSample) {
    btnSample.addEventListener('click', () => {
      txtVideoUrls.value = SAMPLE_VIDEOS;
      saveUrls(txtVideoUrls.value);
      updateFeed(true);
    });
  }

  // Check for incoming Web Share Target links (GET params: url, text, title)
  function handleWebShareTarget() {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const sharedLink = extractShareTargetLink(searchParams);
      if (sharedLink) {
        const current = txtVideoUrls.value.trim();
        if (!current.includes(sharedLink)) {
          txtVideoUrls.value = current ? `${current}\n${sharedLink}` : sharedLink;
        }
        // Clean URL params to prevent duplicate additions on page refresh
        window.history.replaceState({}, '', window.location.pathname);
        return true;
      }
    } catch {
      // Ignore URL parsing errors
    }
    return false;
  }

  // Initial Load: check Web Share Target first, then localStorage
  const saved = loadSavedUrls();
  if (saved) {
    txtVideoUrls.value = saved;
  }

  const hasShared = handleWebShareTarget();

  if (txtVideoUrls.value.trim()) {
    updateFeed(true);
  } else {
    // Show empty state
    reconciler.render([], false);
  }

  // Register PWA Service Worker
  registerServiceWorker();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
