/**
 * Pure client-side YouTube playlist expander using the YouTube IFrame Player API.
 * Lazy-loads `youtube.com/iframe_api` on demand, cues the playlist offscreen,
 * extracts video IDs via `getPlaylist()` (up to 200 items), and cleans up immediately.
 */

import { YOUTUBE_ID_REGEX, extractVideoId } from './url-parser.js';

export const DEFAULT_BATCH_SIZE = 10;
export const PLAYLIST_TIMEOUT_MS = 12000;

const YT_IFRAME_API_URL = 'https://www.youtube.com/iframe_api';

let apiLoadPromise = null;

/**
 * Checks whether a playlist ID is known to be unsupported by the YouTube IFrame API.
 *
 * @param {string} listId
 * @returns {string | null} Human-readable reason if unsupported, otherwise null.
 */
export function getUnsupportedPlaylistReason(listId) {
  if (typeof listId !== 'string' || !listId.trim()) {
    return 'Invalid YouTube playlist ID.';
  }
  const normalized = listId.trim();
  if (normalized === 'WL') {
    return 'Watch Later (WL) playlists are private and cannot be expanded.';
  }
  if (normalized === 'LL') {
    return 'Liked Videos (LL) playlists are private and cannot be expanded.';
  }
  return null;
}

/**
 * Converts a video ID into a standard YouTube watch URL.
 *
 * @param {string} videoId
 * @returns {string}
 */
export function buildWatchUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/**
 * Slices a playlist ID array into an immediate batch and remaining items.
 * Starts from `startVideoId` onward when present in the playlist, and deduplicates
 * against already-present video IDs (while preserving `startVideoId` if replacing its line).
 *
 * @param {string[]} allIds
 * @param {{ startVideoId?: string | null, existingIds?: Set<string>, batchSize?: number }} [options]
 * @returns {{ batchIds: string[], remainingIds: string[], totalCount: number, startIndex: number }}
 */
export function slicePlaylistBatch(
  allIds,
  { startVideoId = null, existingIds = new Set(), batchSize = DEFAULT_BATCH_SIZE } = {}
) {
  const validIds = Array.isArray(allIds)
    ? allIds.filter((id) => typeof id === 'string' && YOUTUBE_ID_REGEX.test(id))
    : [];

  let startIndex = 0;
  if (startVideoId) {
    const foundIndex = validIds.indexOf(startVideoId);
    if (foundIndex >= 0) {
      startIndex = foundIndex;
    }
  }

  const orderedSlice = validIds.slice(startIndex);
  const seen = new Set();
  const deduped = [];

  for (const id of orderedSlice) {
    if (seen.has(id)) continue;
    // Allow startVideoId when we are replacing its original watch?v=...&list=... line
    if (existingIds.has(id) && id !== startVideoId) continue;
    seen.add(id);
    deduped.push(id);
  }

  const size = Math.max(1, batchSize);
  const batchIds = deduped.slice(0, size);
  const remainingIds = deduped.slice(size);

  return {
    batchIds,
    remainingIds,
    totalCount: deduped.length,
    startIndex,
  };
}

/**
 * Replaces the matching playlist line in multiline text with expanded watch URLs.
 * If the exact line is no longer present, appends the URLs cleanly at the end.
 *
 * @param {string} rawText
 * @param {string} targetLine
 * @param {string[]} urls
 * @returns {string}
 */
export function replaceLineWithUrls(rawText, targetLine, urls) {
  if (!Array.isArray(urls) || urls.length === 0) {
    return typeof rawText === 'string' ? rawText : '';
  }

  const text = typeof rawText === 'string' ? rawText : '';
  const targetTrimmed = typeof targetLine === 'string' ? targetLine.trim() : '';
  const lines = text.split('\n');
  const matchIndex = targetTrimmed ? lines.findIndex((line) => line.trim() === targetTrimmed) : -1;

  if (matchIndex >= 0) {
    lines.splice(matchIndex, 1, ...urls);
    return lines.join('\n');
  }

  const trimmedText = text.trim();
  return trimmedText ? `${trimmedText}\n${urls.join('\n')}` : urls.join('\n');
}

/**
 * Appends new watch URLs to multiline text, skipping video IDs already present.
 *
 * @param {string} rawText
 * @param {string[]} urls
 * @returns {string}
 */
export function appendUrlsToText(rawText, urls) {
  const text = typeof rawText === 'string' ? rawText : '';
  if (!Array.isArray(urls) || urls.length === 0) return text;

  const existingIds = new Set();
  for (const line of text.split('\n')) {
    const parsed = extractVideoId(line);
    if (parsed) existingIds.add(parsed.id);
  }

  const toAppend = [];
  for (const url of urls) {
    const parsed = extractVideoId(url);
    if (parsed && existingIds.has(parsed.id)) continue;
    if (parsed) existingIds.add(parsed.id);
    toAppend.push(url);
  }

  if (toAppend.length === 0) return text;
  const trimmedText = text.trim();
  return trimmedText ? `${trimmedText}\n${toAppend.join('\n')}` : toAppend.join('\n');
}

/**
 * Maps a YouTube IFrame API error code to a user-friendly explanation.
 *
 * @param {number} code
 * @returns {string}
 */
function formatPlayerError(code) {
  switch (code) {
    case 2:
      return 'Invalid YouTube playlist URL or parameter.';
    case 100:
      return 'Playlist or video not found (it may be private or removed).';
    case 101:
    case 150:
      return 'This playlist restricts embedded access and cannot be expanded.';
    case 153:
      return 'YouTube blocked client API identification for this playlist.';
    default:
      return 'Could not expand playlist (it may be private, empty, or unavailable).';
  }
}

/**
 * Lazily loads the YouTube IFrame Player API script once per page session.
 *
 * @returns {Promise<typeof window.YT>}
 */
export function loadYouTubeIframeApi() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // Ignore errors from any prior handler
        }
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        resolve(window.YT);
      } else {
        apiLoadPromise = null;
        reject(new Error('YouTube IFrame API loaded without YT.Player.'));
      }
    };

    const existingScript = document.querySelector(`script[src="${YT_IFRAME_API_URL}"]`);
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = YT_IFRAME_API_URL;
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Failed to load YouTube IFrame API (check network or ad-blocker).'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

/**
 * Fetches all video IDs (up to 200) in a public/unlisted YouTube playlist
 * using an offscreen temporary YT.Player instance.
 *
 * @param {string} playlistId
 * @param {{ loadApi?: () => Promise<any>, timeoutMs?: number }} [options]
 * @returns {Promise<string[]>}
 */
export async function fetchPlaylistVideoIds(
  playlistId,
  { loadApi = loadYouTubeIframeApi, timeoutMs = PLAYLIST_TIMEOUT_MS } = {}
) {
  const unsupportedReason = getUnsupportedPlaylistReason(playlistId);
  if (unsupportedReason) {
    throw new Error(unsupportedReason);
  }

  const YT = await loadApi();

  return new Promise((resolve, reject) => {
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText =
      'position:fixed;inline-size:1px;block-size:1px;opacity:0;pointer-events:none;inset-inline-start:-9999px;inset-block-start:0;overflow:hidden;';

    const playerMount = document.createElement('div');
    host.appendChild(playerMount);
    document.body.appendChild(host);

    let player = null;
    let settled = false;

    const cleanup = () => {
      clearTimeout(timerId);
      if (player && typeof player.destroy === 'function') {
        try {
          player.destroy();
        } catch {
          // Ignore player teardown errors
        }
      }
      host.remove();
    };

    const finishResolve = (ids) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ids);
    };

    const finishReject = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const readValidPlaylist = (target) => {
      if (!target || typeof target.getPlaylist !== 'function') return [];
      const list = target.getPlaylist();
      if (!Array.isArray(list)) return [];
      return list.filter((id) => typeof id === 'string' && YOUTUBE_ID_REGEX.test(id));
    };

    const timerId = setTimeout(() => {
      const partial = readValidPlaylist(player);
      if (partial.length > 0) {
        finishResolve(partial);
      } else {
        finishReject(new Error('Timed out while loading playlist from YouTube.'));
      }
    }, timeoutMs);

    const cuedState = YT.PlayerState && typeof YT.PlayerState.CUED === 'number' ? YT.PlayerState.CUED : 5;
    const origin =
      typeof window !== 'undefined' && window.location && window.location.origin !== 'null'
        ? window.location.origin
        : undefined;

    try {
      player = new YT.Player(playerMount, {
        height: '1',
        width: '1',
        playerVars: origin ? { origin } : {},
        events: {
          onReady: (event) => {
            if (settled) return;
            try {
              event.target.cuePlaylist({
                listType: 'playlist',
                list: playlistId,
                index: 0,
                startSeconds: 0,
              });
            } catch {
              finishReject(new Error('Failed to cue YouTube playlist.'));
            }
          },
          onStateChange: (event) => {
            if (settled) return;
            if (event.data === cuedState) {
              const ids = readValidPlaylist(event.target);
              if (ids.length > 0) {
                finishResolve(ids);
              } else {
                finishReject(new Error('Playlist appears to be empty or private.'));
              }
            }
          },
          onError: (event) => {
            if (settled) return;
            // Even when video #1 has embed restrictions (101/150), getPlaylist() may still contain the IDs
            const recovered = readValidPlaylist(event.target);
            if (recovered.length > 0) {
              finishResolve(recovered);
              return;
            }
            finishReject(new Error(formatPlayerError(event.data)));
          },
        },
      });
    } catch (err) {
      finishReject(err instanceof Error ? err : new Error('Failed to initialize YouTube playlist loader.'));
    }
  });
}
