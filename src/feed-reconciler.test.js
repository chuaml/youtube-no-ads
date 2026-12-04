// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createEmptyState, createVideoCard, FeedReconciler } from './feed-reconciler.js';

const sampleVideo = (id, timestamp = null) => ({
  id,
  timestamp,
  mirrorUrl: `https://yout-ube.com/watch?v=${id}${timestamp ? `&t=${timestamp}` : ''}`,
});

describe('feed-reconciler', () => {
  let container;

  beforeEach(() => {
    // Keep container detached from document.body so happy-dom doesn't attempt iframe page loads
    container = document.createElement('div');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('createEmptyState', () => {
    it('renders empty state card and invokes onSampleClick when sample button is clicked', () => {
      const onSampleClick = vi.fn();
      const el = createEmptyState(onSampleClick);

      expect(el.className).toBe('empty-state-card');
      const btn = el.querySelector('button.btn-sample');
      expect(btn).not.toBeNull();

      btn.click();
      expect(onSampleClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('createVideoCard', () => {
    it('renders mirror link, eager iframe with expected attributes, and handles remove click', () => {
      const onRemove = vi.fn();
      const video = sampleVideo('dQw4w9WgXcQ', '90s');
      const card = createVideoCard(video, onRemove);

      expect(card.dataset.videoId).toBe('dQw4w9WgXcQ');

      const link = card.querySelector('a.video-link');
      expect(link.getAttribute('href')).toBe(video.mirrorUrl);
      expect(link.textContent).toContain('yout-ube.com/watch?v=dQw4w9WgXcQ (t=90s)');

      const iframe = card.querySelector('iframe');
      expect(iframe).not.toBeNull();
      expect(iframe.getAttribute('src')).toBe(video.mirrorUrl);
      expect(iframe.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(iframe.getAttribute('allow')).toBe('autoplay; encrypted-media; picture-in-picture');
      expect(iframe.getAttribute('allowfullscreen')).toBe('true');
      expect(iframe.getAttribute('loading')).toBeNull();

      const removeBtn = card.querySelector('.card-btn-remove');
      removeBtn.click();
      expect(onRemove).toHaveBeenCalledWith('dQw4w9WgXcQ');
    });

    it('copies mirror URL and resets copied state after timeout', async () => {
      vi.useFakeTimers();
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      const video = sampleVideo('dQw4w9WgXcQ');
      const card = createVideoCard(video, vi.fn());
      const copyBtn = card.querySelector('button[aria-label="Copy mirror link"]');

      copyBtn.click();
      await Promise.resolve();

      expect(writeText).toHaveBeenCalledWith(video.mirrorUrl);
      expect(copyBtn.classList.contains('copied')).toBe(true);

      vi.advanceTimersByTime(1500);
      expect(copyBtn.classList.contains('copied')).toBe(false);
    });

    it('handles blocked clipboard errors without throwing', async () => {
      const writeText = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      const card = createVideoCard(sampleVideo('dQw4w9WgXcQ'), vi.fn());
      const copyBtn = card.querySelector('button[aria-label="Copy mirror link"]');

      copyBtn.click();
      await Promise.resolve();

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(copyBtn.classList.contains('copied')).toBe(false);
    });
  });

  describe('FeedReconciler', () => {
    it('renders empty state when given an empty list and clears it once videos arrive', () => {
      const reconciler = new FeedReconciler(container, {
        onRemove: vi.fn(),
        onLoadSample: vi.fn(),
      });

      reconciler.render([], false);
      expect(container.querySelector('.empty-state-card')).not.toBeNull();
      expect(container.querySelectorAll('.video-card')).toHaveLength(0);

      reconciler.render([sampleVideo('dQw4w9WgXcQ')], false);
      expect(container.querySelector('.empty-state-card')).toBeNull();
      expect(container.querySelectorAll('.video-card')).toHaveLength(1);
    });

    it('preserves existing card and iframe DOM nodes when adding, reordering, or removing videos', () => {
      const reconciler = new FeedReconciler(container, {
        onRemove: vi.fn(),
        onLoadSample: vi.fn(),
      });

      const v1 = sampleVideo('dQw4w9WgXcQ');
      const v2 = sampleVideo('jNQXAC9IVRw');
      const v3 = sampleVideo('9bZkp7q19f0');

      reconciler.render([v1, v2], false);
      const card1 = container.querySelector('[data-video-id="dQw4w9WgXcQ"]');
      const iframe1 = card1.querySelector('iframe');
      const card2 = container.querySelector('[data-video-id="jNQXAC9IVRw"]');

      // Reorder and add v3: card1/iframe1 and card2 must remain exact same DOM nodes
      reconciler.render([v2, v3, v1], false);
      const cardsAfterReorder = Array.from(container.querySelectorAll('.video-card'));
      expect(cardsAfterReorder.map((c) => c.dataset.videoId)).toEqual([
        'jNQXAC9IVRw',
        '9bZkp7q19f0',
        'dQw4w9WgXcQ',
      ]);
      expect(cardsAfterReorder.map((c) => c.querySelector('.video-index')?.textContent)).toEqual([
        '#1',
        '#2',
        '#3',
      ]);
      expect(cardsAfterReorder[0]).toBe(card2);
      expect(cardsAfterReorder[2]).toBe(card1);
      expect(cardsAfterReorder[2].querySelector('iframe')).toBe(iframe1);

      // Remove v2: card1 must still be preserved with updated #1 index
      reconciler.render([v1], false);
      const remaining = container.querySelectorAll('.video-card');
      expect(remaining).toHaveLength(1);
      expect(remaining[0]).toBe(card1);
      expect(remaining[0].querySelector('.video-index')?.textContent).toBe('#1');

      // Clear all: returns to empty state
      reconciler.render([], false);
      expect(container.querySelector('.empty-state-card')).not.toBeNull();
      expect(reconciler.cardsMap.size).toBe(0);
    });

    it('skips moving unchanged cards and uses moveBefore when supported during reorder', () => {
      const reconciler = new FeedReconciler(container, {
        onRemove: vi.fn(),
        onLoadSample: vi.fn(),
      });

      const v1 = sampleVideo('dQw4w9WgXcQ');
      const v2 = sampleVideo('jNQXAC9IVRw');
      const v3 = sampleVideo('9bZkp7q19f0');

      reconciler.render([v1, v2], false);

      const insertSpy = vi.spyOn(container, 'insertBefore');
      // Appending v3 should only insert v3 and never re-insert v1 or v2
      reconciler.render([v1, v2, v3], false);
      expect(insertSpy).toHaveBeenCalledTimes(1);
      expect(insertSpy.mock.calls[0][0].dataset.videoId).toBe('9bZkp7q19f0');

      // Stub moveBefore on Element.prototype to verify atomic move path
      const originalMoveBefore = Object.getOwnPropertyDescriptor(Element.prototype, 'moveBefore');
      const moveBeforeSpy = vi.fn((node, refNode) => container.insertBefore(node, refNode));
      Object.defineProperty(Element.prototype, 'moveBefore', {
        value: moveBeforeSpy,
        configurable: true,
        writable: true,
      });

      try {
        reconciler.render([v3, v1, v2], false);
        expect(moveBeforeSpy).toHaveBeenCalled();
        const orderedIds = Array.from(container.querySelectorAll('.video-card')).map(
          (c) => c.dataset.videoId
        );
        expect(orderedIds).toEqual(['9bZkp7q19f0', 'dQw4w9WgXcQ', 'jNQXAC9IVRw']);
      } finally {
        if (originalMoveBefore) {
          Object.defineProperty(Element.prototype, 'moveBefore', originalMoveBefore);
        } else {
          delete Element.prototype.moveBefore;
        }
      }
    });

    it('scrolls to the first iframe only when shouldAutoScroll is true', () => {
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;

      const reconciler = new FeedReconciler(container, {
        onRemove: vi.fn(),
        onLoadSample: vi.fn(),
      });

      reconciler.render([sampleVideo('dQw4w9WgXcQ')], false);
      expect(scrollIntoView).not.toHaveBeenCalled();

      reconciler.render([sampleVideo('dQw4w9WgXcQ')], true);
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'nearest' });
    });
  });
});
