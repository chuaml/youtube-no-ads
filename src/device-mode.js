/**
 * Device & display mode detection utilities for YouTube No-Ads.
 *
 * Reports the mode the browser is currently presenting to the page
 * ("mobile" vs "desktop") so users can immediately see whether their
 * browser's "Desktop site" toggle is active.
 */

const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

/**
 * Detects whether the browser is currently presenting as Mobile or Desktop mode.
 *
 * Uses User-Agent Client Hints (`navigator.userAgentData.mobile`) when available
 * (Chromium browsers flip this to `false` when "Desktop site" is enabled), and
 * falls back to `navigator.userAgent` matching for Safari and Firefox.
 *
 * @param {Pick<Navigator, 'userAgent' | 'userAgentData'>} [nav]
 * @returns {'mobile' | 'desktop'}
 */
export function detectDeviceMode(nav = typeof navigator !== 'undefined' ? navigator : undefined) {
  if (!nav) return 'desktop';

  if (nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean') {
    return nav.userAgentData.mobile ? 'mobile' : 'desktop';
  }

  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  return MOBILE_UA_REGEX.test(ua) ? 'mobile' : 'desktop';
}

/**
 * Detects whether the page is running in an installed PWA display mode
 * or a standard browser tab.
 *
 * @param {Window} [win]
 * @returns {'pwa' | 'browser'}
 */
export function detectDisplayMode(win = typeof window !== 'undefined' ? window : undefined) {
  if (!win) return 'browser';

  if (typeof win.matchMedia === 'function') {
    const isPwaMedia = win.matchMedia(
      '(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)'
    ).matches;
    if (isPwaMedia) return 'pwa';
  }

  if (win.navigator && win.navigator.standalone === true) {
    return 'pwa';
  }

  return 'browser';
}

/**
 * Builds presentation metadata for the on-page device mode indicator badge.
 *
 * @param {'mobile' | 'desktop'} deviceMode
 * @param {{ displayMode?: 'pwa' | 'browser', viewportWidth?: number }} [options]
 * @returns {{ mode: 'mobile' | 'desktop', icon: string, label: string, title: string, ariaLabel: string }}
 */
export function getDeviceModeBadgeInfo(deviceMode, options = {}) {
  const isMobile = deviceMode === 'mobile';
  const mode = isMobile ? 'mobile' : 'desktop';
  const icon = isMobile ? '📱' : '🖥️';
  const modeName = isMobile ? 'Mobile' : 'Desktop';
  const label = `${modeName} Mode`;

  const details = [];
  if (typeof options.viewportWidth === 'number' && options.viewportWidth > 0) {
    details.push(`${Math.round(options.viewportWidth)}px`);
  }
  if (options.displayMode === 'pwa') {
    details.push('PWA');
  } else if (options.displayMode === 'browser') {
    details.push('Browser');
  }

  const suffix = details.length > 0 ? ` (${details.join(' · ')})` : '';
  const title = `Viewing in ${modeName} mode${suffix}`;
  const ariaLabel = `Device mode: ${modeName}`;

  return { mode, icon, label, title, ariaLabel };
}
