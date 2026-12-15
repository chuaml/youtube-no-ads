/**
 * Saved Lists data model, localStorage persistence, filtering, sorting,
 * and JSON export/import helpers for YouTube No-Ads.
 */

import { extractVideoId, extractPlaylistInfo } from './url-parser.js';

export const SAVED_LISTS_KEY = 'youtube_no_ads_saved_lists';
export const EXPORT_SCHEMA_VERSION = 1;

/**
 * @typedef {{
 *   id: string,
 *   name: string,
 *   urls: string[],
 *   createdAt: string,
 *   updatedAt: string,
 * }} SavedList
 */

/**
 * Generates a unique identifier for a saved list.
 * Uses crypto.randomUUID() when available with a timestamp/random fallback.
 *
 * @returns {string}
 */
function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `list_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Normalizes a timestamp into a valid ISO string.
 *
 * @param {string | Date | number | undefined} value
 * @param {string} [fallbackIso]
 * @returns {string}
 */
function normalizeIsoTimestamp(value, fallbackIso = new Date().toISOString()) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return fallbackIso;
}

/**
 * Computes a deduplication key for a valid YouTube video or playlist URL.
 *
 * @param {string} line
 * @returns {{ key: string, url: string } | null}
 */
function parseSaveableLine(line) {
  if (typeof line !== 'string') return null;
  const trimmed = line.trim();
  if (!trimmed) return null;

  const video = extractVideoId(trimmed);
  if (video) {
    return { key: `video:${video.id}`, url: trimmed };
  }

  const playlist = extractPlaylistInfo(trimmed);
  if (playlist) {
    return { key: `playlist:${playlist.listId}`, url: trimmed };
  }

  return null;
}

/**
 * Extracts valid, unique YouTube video and playlist URLs from multiline text
 * (or an array of strings), preserving original URL formatting and timestamps.
 *
 * @param {string | string[]} input
 * @returns {string[]}
 */
export function extractSaveableUrls(input) {
  const rawLines = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split('\n')
      : [];

  const urls = [];
  const seenKeys = new Set();

  for (const line of rawLines) {
    const parsed = parseSaveableLine(line);
    if (parsed && !seenKeys.has(parsed.key)) {
      seenKeys.add(parsed.key);
      urls.push(parsed.url);
    }
  }

  return urls;
}

/**
 * Generates a readable default list name when the user leaves the name empty.
 *
 * @param {string[]} urls
 * @param {Date} [date]
 * @param {string} [locale]
 * @returns {string}
 */
export function generateDefaultListName(urls, date = new Date(), locale) {
  const count = Array.isArray(urls) ? urls.length : 0;
  const countLabel = `${count} ${count === 1 ? 'link' : 'links'}`;
  let dateLabel;
  try {
    dateLabel = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
  } catch {
    dateLabel = date.toISOString().slice(0, 10);
  }
  return `${countLabel} · ${dateLabel}`;
}

/**
 * Formats an ISO timestamp for display in the Saved Lists UI.
 *
 * @param {string} isoString
 * @param {string} [locale]
 * @returns {string}
 */
export function formatListTimestamp(isoString, locale) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Sanitizes an untrusted raw saved-list entry into a valid SavedList or null.
 *
 * @param {unknown} raw
 * @param {Date} [fallbackDate]
 * @returns {SavedList | null}
 */
function sanitizeSavedListEntry(raw, fallbackDate = new Date()) {
  if (!raw || typeof raw !== 'object') return null;

  const entry = /** @type {Record<string, unknown>} */ (raw);
  const urls = extractSaveableUrls(
    Array.isArray(entry.urls) ? entry.urls : typeof entry.urls === 'string' ? entry.urls : []
  );
  if (urls.length === 0) return null;

  const fallbackIso = fallbackDate.toISOString();
  const createdAt = normalizeIsoTimestamp(entry.createdAt, fallbackIso);
  const updatedAt = normalizeIsoTimestamp(entry.updatedAt, createdAt);
  const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
  const name = rawName ? rawName.slice(0, 80) : generateDefaultListName(urls, new Date(createdAt));
  const rawId = typeof entry.id === 'string' ? entry.id.trim() : '';
  const id = rawId || generateId();

  return {
    id,
    name,
    urls,
    createdAt,
    updatedAt,
  };
}

/**
 * Loads saved lists from localStorage. Returns an empty array on missing or invalid data.
 *
 * @returns {SavedList[]}
 */
export function loadSavedLists() {
  try {
    const raw = localStorage.getItem(SAVED_LISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => sanitizeSavedListEntry(item)).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Persists saved lists to localStorage. Removes key if array is empty.
 *
 * @param {SavedList[]} lists
 */
export function persistSavedLists(lists) {
  try {
    if (!Array.isArray(lists) || lists.length === 0) {
      localStorage.removeItem(SAVED_LISTS_KEY);
    } else {
      localStorage.setItem(SAVED_LISTS_KEY, JSON.stringify(lists));
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

/**
 * Creates a new saved list from multiline textarea input and prepends it.
 *
 * @param {SavedList[]} lists
 * @param {{ name?: string, rawText: string, now?: Date }} options
 * @returns {{ lists: SavedList[], created: SavedList | null, error: string | null }}
 */
export function createSavedList(lists, { name = '', rawText, now = new Date() }) {
  const urls = extractSaveableUrls(rawText);
  if (urls.length === 0) {
    return {
      lists,
      created: null,
      error: 'Add at least one valid YouTube link to the Video Queue before saving.',
    };
  }

  const trimmedName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
  const iso = now.toISOString();
  const created = {
    id: generateId(),
    name: trimmedName || generateDefaultListName(urls, now),
    urls,
    createdAt: iso,
    updatedAt: iso,
  };

  return {
    lists: [created, ...lists],
    created,
    error: null,
  };
}

/**
 * Renames an existing saved list by ID.
 *
 * @param {SavedList[]} lists
 * @param {string} id
 * @param {string} newName
 * @param {Date} [now]
 * @returns {{ lists: SavedList[], updated: SavedList | null, error: string | null }}
 */
export function renameSavedList(lists, id, newName, now = new Date()) {
  const trimmed = typeof newName === 'string' ? newName.trim().slice(0, 80) : '';
  if (!trimmed) {
    return { lists, updated: null, error: 'List name cannot be empty.' };
  }

  let updated = null;
  const nextLists = lists.map((list) => {
    if (list.id !== id) return list;
    updated = {
      ...list,
      name: trimmed,
      updatedAt: now.toISOString(),
    };
    return updated;
  });

  return {
    lists: nextLists,
    updated,
    error: updated ? null : 'Saved list not found.',
  };
}

/**
 * Overwrites a saved list's URLs from the current queue textarea.
 *
 * @param {SavedList[]} lists
 * @param {string} id
 * @param {string} rawText
 * @param {Date} [now]
 * @returns {{ lists: SavedList[], updated: SavedList | null, error: string | null }}
 */
export function updateSavedListUrls(lists, id, rawText, now = new Date()) {
  const urls = extractSaveableUrls(rawText);
  if (urls.length === 0) {
    return {
      lists,
      updated: null,
      error: 'Current Video Queue has no valid YouTube links to update with.',
    };
  }

  let updated = null;
  const nextLists = lists.map((list) => {
    if (list.id !== id) return list;
    updated = {
      ...list,
      urls,
      updatedAt: now.toISOString(),
    };
    return updated;
  });

  return {
    lists: nextLists,
    updated,
    error: updated ? null : 'Saved list not found.',
  };
}

/**
 * Removes a single URL from a saved list. If that was the last URL, deletes the list.
 *
 * @param {SavedList[]} lists
 * @param {string} id
 * @param {number} urlIndex
 * @param {Date} [now]
 * @returns {{ lists: SavedList[], deletedList: boolean }}
 */
export function removeUrlFromSavedList(lists, id, urlIndex, now = new Date()) {
  const target = lists.find((list) => list.id === id);
  if (!target || urlIndex < 0 || urlIndex >= target.urls.length) {
    return { lists, deletedList: false };
  }

  const remainingUrls = target.urls.filter((_, idx) => idx !== urlIndex);
  if (remainingUrls.length === 0) {
    return {
      lists: lists.filter((list) => list.id !== id),
      deletedList: true,
    };
  }

  const nextLists = lists.map((list) =>
    list.id === id
      ? {
          ...list,
          urls: remainingUrls,
          updatedAt: now.toISOString(),
        }
      : list
  );

  return { lists: nextLists, deletedList: false };
}

/**
 * Deletes a saved list by ID.
 *
 * @param {SavedList[]} lists
 * @param {string} id
 * @returns {SavedList[]}
 */
export function deleteSavedList(lists, id) {
  return lists.filter((list) => list.id !== id);
}

/**
 * Filters saved lists by search query (matches name or contained URLs)
 * and sorts them by newest, oldest, or alphabetical name.
 *
 * @param {SavedList[]} lists
 * @param {{ query?: string, sort?: 'newest' | 'oldest' | 'name' }} [options]
 * @returns {SavedList[]}
 */
export function filterAndSortSavedLists(lists, { query = '', sort = 'newest' } = {}) {
  const normalizedQuery = typeof query === 'string' ? query.trim().toLowerCase() : '';

  const filtered = normalizedQuery
    ? lists.filter((list) => {
        if (list.name.toLowerCase().includes(normalizedQuery)) return true;
        return list.urls.some((url) => url.toLowerCase().includes(normalizedQuery));
      })
    : [...lists];

  filtered.sort((a, b) => {
    if (sort === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    }
    const timeA = Date.parse(a.createdAt) || 0;
    const timeB = Date.parse(b.createdAt) || 0;
    return sort === 'oldest' ? timeA - timeB : timeB - timeA;
  });

  return filtered;
}

/**
 * Builds a content signature for deduplicating imported lists that have different IDs.
 *
 * @param {SavedList} list
 * @returns {string}
 */
function buildContentSignature(list) {
  return `${list.name.trim().toLowerCase()}::${list.urls.join('\n')}`;
}

/**
 * Serializes saved lists to a formatted JSON backup payload.
 *
 * @param {SavedList[]} lists
 * @param {Date} [now]
 * @returns {string}
 */
export function exportSavedListsJson(lists, now = new Date()) {
  const payload = {
    version: EXPORT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    lists: Array.isArray(lists) ? lists : [],
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses a JSON backup string and safely merges valid lists into existingLists
 * without deleting or overwriting existing entries.
 *
 * @param {SavedList[]} existingLists
 * @param {string} rawJson
 * @param {Date} [now]
 * @returns {{ lists: SavedList[], addedCount: number, skippedCount: number, error: string | null }}
 */
export function importSavedListsJson(existingLists, rawJson, now = new Date()) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return {
      lists: existingLists,
      addedCount: 0,
      skippedCount: 0,
      error: 'Paste exported JSON before importing.',
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      lists: existingLists,
      addedCount: 0,
      skippedCount: 0,
      error: 'Invalid JSON format. Check the pasted backup text.',
    };
  }

  const rawEntries = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray(parsed.lists)
      ? parsed.lists
      : null;

  if (!rawEntries) {
    return {
      lists: existingLists,
      addedCount: 0,
      skippedCount: 0,
      error: 'Backup JSON must contain a "lists" array.',
    };
  }

  const seenIds = new Set(existingLists.map((l) => l.id));
  const seenSignatures = new Set(existingLists.map(buildContentSignature));
  const toAdd = [];
  let skippedCount = 0;

  for (const item of rawEntries) {
    const sanitized = sanitizeSavedListEntry(item, now);
    if (!sanitized) {
      skippedCount += 1;
      continue;
    }

    const sig = buildContentSignature(sanitized);
    if (seenIds.has(sanitized.id) || seenSignatures.has(sig)) {
      skippedCount += 1;
      continue;
    }

    seenIds.add(sanitized.id);
    seenSignatures.add(sig);
    toAdd.push(sanitized);
  }

  if (toAdd.length === 0 && skippedCount === 0) {
    return {
      lists: existingLists,
      addedCount: 0,
      skippedCount: 0,
      error: 'No saved lists found in backup JSON.',
    };
  }

  return {
    lists: [...toAdd, ...existingLists],
    addedCount: toAdd.length,
    skippedCount,
    error: null,
  };
}
