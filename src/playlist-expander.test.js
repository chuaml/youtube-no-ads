// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  getUnsupportedPlaylistReason,
  buildWatchUrl,
  slicePlaylistBatch,
  replaceLineWithUrls,
  appendUrlsToText,
  fetchPlaylistVideoIds,
} from './playlist-expander.js';

const makeIds = (count) =>
  Array.from({ length: count }, (_, i) => `vid_${String(i + 1).padStart(7, '0')}`);

describe('playlist-expander pure helpers', () => {
  it('flags private account-only playlist IDs and allows public playlists & RD mixes', () => {
    expect(getUnsupportedPlaylistReason('WL')).toContain('Watch Later');
    expect(getUnsupportedPlaylistReason('LL')).toContain('Liked Videos');
    expect(getUnsupportedPlaylistReason('')).toContain('Invalid');

    expect(getUnsupportedPlaylistReason('PL1234567890abcdef')).toBeNull();
    expect(getUnsupportedPlaylistReason('UU1234567890abcdef')).toBeNull();
    expect(getUnsupportedPlaylistReason('OLAK5uy_abc123')).toBeNull();
    expect(getUnsupportedPlaylistReason('RDE0Y8OEo_zOc')).toBeNull();
    expect(getUnsupportedPlaylistReason('RDCLAK5uy_abc123')).toBeNull();
  });

  it('slices first batch of 10 and returns remaining IDs', () => {
    const ids = makeIds(25);
    const result = slicePlaylistBatch(ids, { batchSize: 10 });

    expect(result.batchIds).toHaveLength(10);
    expect(result.remainingIds).toHaveLength(15);
    expect(result.totalCount).toBe(25);
    expect(result.startIndex).toBe(0);
    expect(result.batchIds[0]).toBe(ids[0]);
    expect(result.remainingIds[0]).toBe(ids[10]);
  });

  it('starts slicing from startVideoId onward and deduplicates existing IDs while preserving startVideoId', () => {
    const ids = makeIds(15);
    const startVideoId = ids[7]; // 8th video
    const existingIds = new Set([startVideoId, ids[9]]); // startVideoId + 10th video already in box

    const result = slicePlaylistBatch(ids, { startVideoId, existingIds, batchSize: 10 });

    expect(result.startIndex).toBe(7);
    expect(result.batchIds[0]).toBe(startVideoId);
    expect(result.batchIds).not.toContain(ids[9]);
    // 8 remaining from index 7..14 minus 1 duplicate (ids[9]) = 7 items total
    expect(result.totalCount).toBe(7);
    expect(result.remainingIds).toHaveLength(0);
  });

  it('replaces a target playlist line in-place while preserving surrounding lines', () => {
    const raw = [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/playlist?list=PL123',
      'https://youtu.be/9bZkp7q19f0',
    ].join('\n');

    const updated = replaceLineWithUrls(raw, 'https://www.youtube.com/playlist?list=PL123', [
      buildWatchUrl('vid_0000001'),
      buildWatchUrl('vid_0000002'),
    ]);

    expect(updated).toBe(
      [
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://www.youtube.com/watch?v=vid_0000001',
        'https://www.youtube.com/watch?v=vid_0000002',
        'https://youtu.be/9bZkp7q19f0',
      ].join('\n')
    );
  });

  it('appends new watch URLs while skipping duplicates already in textarea', () => {
    const raw = 'https://www.youtube.com/watch?v=vid_0000001';
    const updated = appendUrlsToText(raw, [
      'https://www.youtube.com/watch?v=vid_0000001',
      'https://www.youtube.com/watch?v=vid_0000002',
      'https://www.youtube.com/watch?v=vid_0000003',
    ]);

    expect(updated).toBe(
      [
        'https://www.youtube.com/watch?v=vid_0000001',
        'https://www.youtube.com/watch?v=vid_0000002',
        'https://www.youtube.com/watch?v=vid_0000003',
      ].join('\n')
    );
  });
});

describe('fetchPlaylistVideoIds', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('rejects unsupported playlist IDs immediately without calling loadApi', async () => {
    const loadApi = vi.fn();
    await expect(fetchPlaylistVideoIds('WL', { loadApi })).rejects.toThrow(/Watch Later/);
    await expect(fetchPlaylistVideoIds('LL', { loadApi })).rejects.toThrow(/Liked Videos/);
    expect(loadApi).not.toHaveBeenCalled();
  });

  it('cues playlist onReady, resolves IDs on CUED, destroys player, and removes offscreen host', async () => {
    const destroy = vi.fn();
    const cuePlaylist = vi.fn();
    const expectedIds = makeIds(4);

    const mockYT = {
      PlayerState: { CUED: 5 },
      Player: vi.fn(function (mountEl, config) {
        const instance = {
          cuePlaylist: (opts) => {
            cuePlaylist(opts);
            queueMicrotask(() => {
              config.events.onStateChange({ data: 5, target: instance });
            });
          },
          getPlaylist: () => expectedIds,
          destroy,
        };
        queueMicrotask(() => {
          config.events.onReady({ target: instance });
        });
        return instance;
      }),
    };

    const ids = await fetchPlaylistVideoIds('PLvalid_12345', {
      loadApi: async () => mockYT,
    });

    expect(cuePlaylist).toHaveBeenCalledWith({
      listType: 'playlist',
      list: 'PLvalid_12345',
      index: 0,
      startSeconds: 0,
    });
    expect(ids).toEqual(expectedIds);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(document.body.children).toHaveLength(0);
  });

  it('recovers playlist IDs if onError fires after getPlaylist() is already populated', async () => {
    const expectedIds = makeIds(3);
    const destroy = vi.fn();

    const mockYT = {
      PlayerState: { CUED: 5 },
      Player: vi.fn(function (_mountEl, config) {
        const instance = {
          cuePlaylist: () => {
            queueMicrotask(() => {
              config.events.onError({ data: 150, target: instance });
            });
          },
          getPlaylist: () => expectedIds,
          destroy,
        };
        queueMicrotask(() => {
          config.events.onReady({ target: instance });
        });
        return instance;
      }),
    };

    const ids = await fetchPlaylistVideoIds('PLrestricted_first', {
      loadApi: async () => mockYT,
    });

    expect(ids).toEqual(expectedIds);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(document.body.children).toHaveLength(0);
  });

  it('rejects with a friendly message on player error when no IDs are available and cleans up DOM', async () => {
    const destroy = vi.fn();
    const mockYT = {
      PlayerState: { CUED: 5 },
      Player: vi.fn(function (_mountEl, config) {
        const instance = {
          cuePlaylist: () => {
            queueMicrotask(() => {
              config.events.onError({ data: 100, target: instance });
            });
          },
          getPlaylist: () => [],
          destroy,
        };
        queueMicrotask(() => {
          config.events.onReady({ target: instance });
        });
        return instance;
      }),
    };

    await expect(
      fetchPlaylistVideoIds('PLprivate_list', { loadApi: async () => mockYT })
    ).rejects.toThrow(/not found|private/i);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(document.body.children).toHaveLength(0);
  });

  it('rejects on timeout and cleans up player & offscreen host', async () => {
    vi.useFakeTimers();
    const destroy = vi.fn();

    const mockYT = {
      PlayerState: { CUED: 5 },
      Player: vi.fn(function () {
        return {
          cuePlaylist: vi.fn(),
          getPlaylist: () => [],
          destroy,
        };
      }),
    };

    const promise = fetchPlaylistVideoIds('PLslow_list', {
      loadApi: async () => mockYT,
      timeoutMs: 500,
    });
    const assertion = expect(promise).rejects.toThrow(/Timed out/);

    await vi.advanceTimersByTimeAsync(500);
    await assertion;
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(document.body.children).toHaveLength(0);
  });
});
