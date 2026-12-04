import { describe, it, expect } from 'vitest';
import { detectDeviceMode, detectDisplayMode, getDeviceModeBadgeInfo } from './device-mode.js';

describe('detectDeviceMode', () => {
  it('returns "mobile" when navigator.userAgentData.mobile is true', () => {
    const nav = {
      userAgentData: { mobile: true },
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
    };
    expect(detectDeviceMode(nav)).toBe('mobile');
  });

  it('returns "desktop" when navigator.userAgentData.mobile is false (including Chrome Android Desktop site)', () => {
    const nav = {
      userAgentData: { mobile: false },
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
    };
    expect(detectDeviceMode(nav)).toBe('desktop');
  });

  it('detects mobile browsers via userAgent fallback when userAgentData is absent', () => {
    const iosSafari = {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    };
    const firefoxAndroid = {
      userAgent: 'Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0',
    };

    expect(detectDeviceMode(iosSafari)).toBe('mobile');
    expect(detectDeviceMode(firefoxAndroid)).toBe('mobile');
  });

  it('returns "desktop" when mobile browser requests Desktop site via userAgent fallback', () => {
    const iosDesktopSite = {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    };
    const firefoxAndroidDesktopSite = {
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0',
    };

    expect(detectDeviceMode(iosDesktopSite)).toBe('desktop');
    expect(detectDeviceMode(firefoxAndroidDesktopSite)).toBe('desktop');
  });

  it('defaults to "desktop" when navigator or userAgent is missing', () => {
    expect(detectDeviceMode(null)).toBe('desktop');
    expect(detectDeviceMode({})).toBe('desktop');
  });
});

describe('detectDisplayMode', () => {
  it('returns "pwa" when display-mode media query matches', () => {
    const fakeWin = {
      matchMedia: () => ({ matches: true }),
      navigator: {},
    };
    expect(detectDisplayMode(fakeWin)).toBe('pwa');
  });

  it('returns "pwa" when legacy iOS navigator.standalone is true', () => {
    const fakeWin = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: true },
    };
    expect(detectDisplayMode(fakeWin)).toBe('pwa');
  });

  it('returns "browser" in standard browser tabs or missing window', () => {
    const fakeWin = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    };
    expect(detectDisplayMode(fakeWin)).toBe('browser');
    expect(detectDisplayMode(null)).toBe('browser');
  });
});

describe('getDeviceModeBadgeInfo', () => {
  it('formats mobile badge info with viewport and display mode details', () => {
    const info = getDeviceModeBadgeInfo('mobile', { displayMode: 'pwa', viewportWidth: 390.4 });
    expect(info).toEqual({
      mode: 'mobile',
      icon: '📱',
      label: 'Mobile Mode',
      title: 'Viewing in Mobile mode (390px · PWA)',
      ariaLabel: 'Device mode: Mobile',
    });
  });

  it('formats desktop badge info without optional details', () => {
    const info = getDeviceModeBadgeInfo('desktop');
    expect(info).toEqual({
      mode: 'desktop',
      icon: '🖥️',
      label: 'Desktop Mode',
      title: 'Viewing in Desktop mode',
      ariaLabel: 'Device mode: Desktop',
    });
  });
});
