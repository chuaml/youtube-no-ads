// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  SAVED_LISTS_KEY,
  extractSaveableUrls,
  generateDefaultListName,
  formatListTimestamp,
  loadSavedLists,
  persistSavedLists,
  createSavedList,
  renameSavedList,
  updateSavedListUrls,
  removeUrlFromSavedList,
  deleteSavedList,
  filterAndSortSavedLists,
  exportSavedListsJson,
  importSavedListsJson,
} from './saved-lists.js';

describe('saved-lists', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('extractSaveableUrls', () => {
    it('extracts valid unique video and playlist URLs while preserving timestamps and skipping invalid lines', () => {
      const raw = [
        '  https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s  ',
        'https://youtu.be/dQw4w9WgXcQ', // duplicate video ID
        'not a youtube link',
        '',
        'https://www.youtube.com/playlist?list=PL1234567890abcdef',
        'https://music.youtube.com/playlist?list=PL1234567890abcdef', // duplicate playlist ID
        'jNQXAC9IVRw',
      ].join('\n');

      expect(extractSaveableUrls(raw)).toEqual([
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
        'https://www.youtube.com/playlist?list=PL1234567890abcdef',
        'jNQXAC9IVRw',
      ]);
    });

    it('returns an empty array for empty or non-string input', () => {
      expect(extractSaveableUrls('')).toEqual([]);
      expect(extractSaveableUrls('   \n  ')).toEqual([]);
      expect(extractSaveableUrls(null)).toEqual([]);
    });
  });

  describe('generateDefaultListName & formatListTimestamp', () => {
    it('formats link count and date into a default name', () => {
      const date = new Date('2026-12-15T08:30:00.000Z');
      const single = generateDefaultListName(['https://youtu.be/dQw4w9WgXcQ'], date, 'en-US');
      const multi = generateDefaultListName(['https://youtu.be/dQw4w9WgXcQ', 'jNQXAC9IVRw'], date, 'en-US');

      expect(single).toContain('1 link');
      expect(multi).toContain('2 links');
    });

    it('formats valid ISO timestamps and returns empty string for invalid ones', () => {
      expect(formatListTimestamp('2026-12-15T08:30:00.000Z', 'en-US').length).toBeGreaterThan(0);
      expect(formatListTimestamp('not-a-date', 'en-US')).toBe('');
    });
  });

  describe('loadSavedLists / persistSavedLists', () => {
    it('persists and reloads valid saved lists, removing key when empty', () => {
      const { lists } = createSavedList([], {
        name: 'Music',
        rawText: 'https://youtu.be/dQw4w9WgXcQ',
        now: new Date('2026-12-15T08:00:00.000Z'),
      });

      persistSavedLists(lists);
      const reloaded = loadSavedLists();
      expect(reloaded).toHaveLength(1);
      expect(reloaded[0].name).toBe('Music');
      expect(reloaded[0].urls).toEqual(['https://youtu.be/dQw4w9WgXcQ']);

      persistSavedLists([]);
      expect(localStorage.getItem(SAVED_LISTS_KEY)).toBeNull();
    });

    it('returns an empty array on corrupted JSON or storage errors', () => {
      localStorage.setItem(SAVED_LISTS_KEY, '{not-valid-json');
      expect(loadSavedLists()).toEqual([]);

      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(loadSavedLists()).toEqual([]);
      expect(() => persistSavedLists([{ id: '1', name: 'A', urls: ['dQw4w9WgXcQ'], createdAt: '', updatedAt: '' }])).not.toThrow();
    });
  });

  describe('CRUD operations', () => {
    const t1 = new Date('2026-12-15T08:00:00.000Z');
    const t2 = new Date('2026-12-15T09:00:00.000Z');

    it('creates a list with default name when blank and rejects empty queues', () => {
      const emptyResult = createSavedList([], { name: 'Empty', rawText: 'invalid text', now: t1 });
      expect(emptyResult.created).toBeNull();
      expect(emptyResult.error).toBeTruthy();

      const validResult = createSavedList([], {
        name: '   ',
        rawText: 'https://youtu.be/dQw4w9WgXcQ',
        now: t1,
      });
      expect(validResult.error).toBeNull();
      expect(validResult.created.name).toContain('1 link');
      expect(validResult.created.createdAt).toBe(t1.toISOString());
      expect(validResult.created.updatedAt).toBe(t1.toISOString());
    });

    it('renames a list and updates updatedAt', () => {
      const { lists, created } = createSavedList([], {
        name: 'Old Name',
        rawText: 'https://youtu.be/dQw4w9WgXcQ',
        now: t1,
      });

      const emptyRename = renameSavedList(lists, created.id, '   ', t2);
      expect(emptyRename.error).toBeTruthy();

      const renamed = renameSavedList(lists, created.id, 'New Name', t2);
      expect(renamed.error).toBeNull();
      expect(renamed.lists[0].name).toBe('New Name');
      expect(renamed.lists[0].createdAt).toBe(t1.toISOString());
      expect(renamed.lists[0].updatedAt).toBe(t2.toISOString());
    });

    it('updates a list from current queue URLs', () => {
      const { lists, created } = createSavedList([], {
        name: 'Mix',
        rawText: 'https://youtu.be/dQw4w9WgXcQ',
        now: t1,
      });

      const updated = updateSavedListUrls(
        lists,
        created.id,
        'https://youtu.be/jNQXAC9IVRw\nhttps://www.youtube.com/shorts/9bZkp7q19f0',
        t2
      );
      expect(updated.error).toBeNull();
      expect(updated.lists[0].urls).toEqual([
        'https://youtu.be/jNQXAC9IVRw',
        'https://www.youtube.com/shorts/9bZkp7q19f0',
      ]);
      expect(updated.lists[0].updatedAt).toBe(t2.toISOString());
    });

    it('removes individual URLs and deletes the list when the last URL is removed', () => {
      const { lists, created } = createSavedList([], {
        name: 'Two',
        rawText: 'https://youtu.be/dQw4w9WgXcQ\nhttps://youtu.be/jNQXAC9IVRw',
        now: t1,
      });

      const afterFirst = removeUrlFromSavedList(lists, created.id, 0, t2);
      expect(afterFirst.deletedList).toBe(false);
      expect(afterFirst.lists[0].urls).toEqual(['https://youtu.be/jNQXAC9IVRw']);

      const afterLast = removeUrlFromSavedList(afterFirst.lists, created.id, 0, t2);
      expect(afterLast.deletedList).toBe(true);
      expect(afterLast.lists).toEqual([]);
    });

    it('deletes a list by ID', () => {
      const first = createSavedList([], { name: 'One', rawText: 'dQw4w9WgXcQ', now: t1 });
      const second = createSavedList(first.lists, { name: 'Two', rawText: 'jNQXAC9IVRw', now: t2 });

      const remaining = deleteSavedList(second.lists, first.created.id);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].name).toBe('Two');
    });
  });

  describe('filterAndSortSavedLists', () => {
    const sample = [
      {
        id: 'a',
        name: 'Zebra Mix',
        urls: ['https://youtu.be/dQw4w9WgXcQ'],
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-10T10:00:00.000Z',
      },
      {
        id: 'b',
        name: 'Alpha Study',
        urls: ['https://youtu.be/jNQXAC9IVRw'],
        createdAt: '2026-12-15T10:00:00.000Z',
        updatedAt: '2026-12-15T10:00:00.000Z',
      },
      {
        id: 'c',
        name: 'Podcasts',
        urls: ['https://youtu.be/9bZkp7q19f0'],
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      },
    ];

    it('sorts by newest, oldest, and alphabetical name', () => {
      expect(filterAndSortSavedLists(sample, { sort: 'newest' }).map((l) => l.id)).toEqual(['b', 'c', 'a']);
      expect(filterAndSortSavedLists(sample, { sort: 'oldest' }).map((l) => l.id)).toEqual(['a', 'c', 'b']);
      expect(filterAndSortSavedLists(sample, { sort: 'name' }).map((l) => l.id)).toEqual(['b', 'c', 'a']);
    });

    it('filters by list name or contained URL substring', () => {
      expect(filterAndSortSavedLists(sample, { query: 'study' }).map((l) => l.id)).toEqual(['b']);
      expect(filterAndSortSavedLists(sample, { query: '9bZkp7q19f0' }).map((l) => l.id)).toEqual(['c']);
    });
  });

  describe('exportSavedListsJson / importSavedListsJson', () => {
    it('exports JSON and safely merges imports without wiping existing lists or adding duplicates', () => {
      const existing = [
        {
          id: 'id-1',
          name: 'Keep Me',
          urls: ['https://youtu.be/dQw4w9WgXcQ'],
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      ];

      const backupJson = exportSavedListsJson([
        existing[0], // duplicate by id
        {
          id: 'id-duplicate-content',
          name: 'keep me',
          urls: ['https://youtu.be/dQw4w9WgXcQ'], // duplicate by content
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
        {
          id: 'id-2',
          name: 'Imported List',
          urls: ['https://youtu.be/jNQXAC9IVRw', 'not-valid-url'],
          createdAt: '2026-12-15T10:00:00.000Z',
          updatedAt: '2026-12-15T10:00:00.000Z',
        },
      ]);

      const merged = importSavedListsJson(existing, backupJson);
      expect(merged.error).toBeNull();
      expect(merged.addedCount).toBe(1);
      expect(merged.skippedCount).toBe(2);
      expect(merged.lists).toHaveLength(2);
      expect(merged.lists.map((l) => l.name)).toContain('Keep Me');
      expect(merged.lists.find((l) => l.id === 'id-2').urls).toEqual(['https://youtu.be/jNQXAC9IVRw']);
    });

    it('rejects empty, malformed, or wrong-shape JSON', () => {
      expect(importSavedListsJson([], '').error).toBeTruthy();
      expect(importSavedListsJson([], '{bad json').error).toBeTruthy();
      expect(importSavedListsJson([], '{"foo":"bar"}').error).toBeTruthy();
    });
  });
});
