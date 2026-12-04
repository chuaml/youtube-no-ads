/**
 * Keyed DOM Feed Reconciler
 * Preserves active iframes and playback state when videos are added, reordered, or removed.
 */

/**
 * Creates an SVG icon node.
 * @param {string} svgHtml
 * @returns {Element}
 */
function createSvg(svgHtml) {
  const t = document.createElement('template');
  t.innerHTML = svgHtml.trim();
  const svg = t.content.firstElementChild;
  if (svg) svg.setAttribute('aria-hidden', 'true');
  return svg;
}

const ICONS = {
  link: '<svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16"><path d="M4.715 6.542 3.343 7.914a3 3 0 1 0 4.243 4.243l1.828-1.829A3 3 0 0 0 8.586 5.5L8 6.086a1.002 1.002 0 0 0-.154.199 2 2 0 0 1 .861 3.337L6.88 11.45a2 2 0 1 1-2.83-2.83l.793-.792a4.018 4.018 0 0 1-.128-1.287z"/><path d="M6.586 10.172A3 3 0 0 0 10.4 10.5l.586-.586a1 1 0 0 0 .199-.154 2 2 0 0 1-3.337-.861l.792-.793a2 2 0 1 1 2.83 2.83l-1.06 1.06a2 2 0 0 1-2.83 0 1.978 1.978 0 0 0-.172-.172z"/></svg>',
  copy: '<svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16"><path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/><path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/></svg>',
  check: '<svg width="14" height="14" fill="currentColor" viewBox="0 0 16 16"><path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z"/></svg>',
};

/**
 * Creates an empty state element.
 * @returns {HTMLElement}
 */
export function createEmptyState() {
  const empty = document.createElement('div');
  empty.className = 'empty-state-card';
  empty.innerHTML = `
    <div class="empty-state-icon" aria-hidden="true">📺</div>
    <h3 class="empty-state-title">No videos loaded yet</h3>
    <p class="empty-state-desc">Paste YouTube URLs into the box above (one per line) to load your ad-free player feed.</p>
    <div class="empty-state-examples">
      <span>Supported: Normal watch URLs, youtu.be links, Shorts, Live streams, and timestamps.</span>
    </div>
  `;

  return empty;
}

/**
 * Creates an individual video card DOM element with controls.
 * @param {{ id: string, timestamp: string | null, mirrorUrl: string }} video
 * @returns {HTMLElement}
 */
export function createVideoCard(video) {
  const card = document.createElement('article');
  card.className = 'video-card';
  card.dataset.videoId = video.id;

  // Header toolbar
  const header = document.createElement('div');
  header.className = 'video-card-header';

  // Left side: Queue index + Link to mirror
  const info = document.createElement('div');
  info.className = 'video-card-info';

  const indexBadge = document.createElement('span');
  indexBadge.className = 'video-index';
  indexBadge.setAttribute('aria-hidden', 'true');
  info.appendChild(indexBadge);

  const link = document.createElement('a');
  link.className = 'video-link';
  link.setAttribute('href', video.mirrorUrl);
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener noreferrer');
  link.appendChild(createSvg(ICONS.link));

  const linkLabel = document.createTextNode(
    ` yout-ube.com/watch?v=${video.id}${video.timestamp ? ` (t=${video.timestamp})` : ''}`
  );
  link.appendChild(linkLabel);
  info.appendChild(link);
  header.appendChild(info);

  // Right side: Action controls
  const actions = document.createElement('div');
  actions.className = 'video-card-actions';

  // Copy Link Button
  const copyBtn = document.createElement('button');
  copyBtn.className = 'card-btn';
  copyBtn.title = 'Copy mirror link';
  copyBtn.setAttribute('aria-label', 'Copy mirror link');
  copyBtn.appendChild(createSvg(ICONS.copy));
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(video.mirrorUrl);
      copyBtn.innerHTML = '';
      copyBtn.appendChild(createSvg(ICONS.check));
      copyBtn.classList.add('copied');
      setTimeout(() => {
        copyBtn.innerHTML = '';
        copyBtn.appendChild(createSvg(ICONS.copy));
        copyBtn.classList.remove('copied');
      }, 1500);
    } catch {
      // Fallback if clipboard API is blocked
    }
  });
  actions.appendChild(copyBtn);

  header.appendChild(actions);
  card.appendChild(header);

  // Iframe wrapper
  const iframeWrapper = document.createElement('div');
  iframeWrapper.className = 'iframe-wrapper';

  // Eager loading iframe as per user instruction (no lazy loading)
  const iframe = document.createElement('iframe');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('src', video.mirrorUrl);

  iframeWrapper.appendChild(iframe);
  card.appendChild(iframeWrapper);

  return card;
}

/**
 * Keyed Reconciler Class
 */
export class FeedReconciler {
  /**
   * @param {HTMLElement} containerElement
   */
  constructor(containerElement) {
    this.container = containerElement;
    /** @type {Map<string, HTMLElement>} */
    this.cardsMap = new Map();
    this.emptyElement = null;
  }

  /**
   * Reconciles the container DOM with the new list of parsed videos.
   * Preserves unchanged iframes to ensure uninterrupted playback.
   *
   * @param {Array<{ id: string, timestamp: string | null, mirrorUrl: string }>} videos
   * @param {boolean} [shouldAutoScroll=true]
   */
  render(videos, shouldAutoScroll = true) {
    if (!videos || videos.length === 0) {
      // Clear cards map
      this.cardsMap.forEach((card) => card.remove());
      this.cardsMap.clear();

      if (!this.emptyElement) {
        this.emptyElement = createEmptyState();
      }
      if (!this.container.contains(this.emptyElement)) {
        this.container.innerHTML = '';
        this.container.appendChild(this.emptyElement);
      }
      return;
    }

    // Remove empty state if present
    if (this.emptyElement && this.emptyElement.parentNode === this.container) {
      this.emptyElement.remove();
    }

    const currentIds = new Set(videos.map((v) => v.id));

    // 1. Remove cards that are no longer in the list
    for (const [id, cardElement] of this.cardsMap.entries()) {
      if (!currentIds.has(id)) {
        cardElement.remove();
        this.cardsMap.delete(id);
      }
    }

    // 2. Add new cards or reposition existing cards in specified order
    const supportsMoveBefore =
      typeof Element !== 'undefined' &&
      'moveBefore' in Element.prototype &&
      typeof this.container.moveBefore === 'function';

    videos.forEach((video, index) => {
      let card = this.cardsMap.get(video.id);
      const isNew = !card;
      if (isNew) {
        card = createVideoCard(video);
        this.cardsMap.set(video.id, card);
      }

      // Update queue index badge
      const indexBadge = card.querySelector('.video-index');
      if (indexBadge) {
        indexBadge.textContent = `#${index + 1}`;
      }
      card.dataset.index = String(index + 1);

      // Skip DOM mutation if card is already at the exact target position
      const currentChildAtIndex = this.container.children[index] || null;
      if (currentChildAtIndex === card) {
        return;
      }

      if (!isNew && card.parentNode === this.container && supportsMoveBefore) {
        // Atomic move preserves active <iframe> playback state without reloading
        this.container.moveBefore(card, currentChildAtIndex);
      } else {
        this.container.insertBefore(card, currentChildAtIndex);
      }
    });

    // 3. Intended behavior: scroll to first player feed
    if (shouldAutoScroll) {
      const firstIframe = this.container.querySelector('iframe');
      if (firstIframe) {
        firstIframe.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }
}
