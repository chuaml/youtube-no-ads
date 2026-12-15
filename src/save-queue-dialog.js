/**
 * Compact Save-Queue <dialog> prompt and top-bar Saved Lists count badge sync
 * for the main player page (index.html).
 */

import {
  SAVED_LISTS_KEY,
  extractSaveableUrls,
  loadSavedLists,
  persistSavedLists,
  createSavedList,
} from './saved-lists.js';

let supportsDisplayTransition;

/**
 * Probes whether the browser genuinely transitions `display` with `allow-discrete`.
 *
 * @returns {boolean}
 */
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

/**
 * Checks whether native CSS top-layer exit transitions are supported.
 *
 * @returns {boolean}
 */
function supportsTopLayerExit() {
  return Boolean(
    typeof window !== 'undefined' && window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay()
  );
}

/**
 * Closes a top-layer `<dialog>`, animating via `data-closing` + `getAnimations()`
 * in browsers lacking native `overlay` / discrete `display` transition support.
 *
 * @param {HTMLDialogElement} dialog
 */
async function closeTopLayer(dialog) {
  if (!dialog.open) return;

  if (!supportsTopLayerExit()) {
    if (dialog.hasAttribute('data-closing')) return;
    dialog.setAttribute('data-closing', '');
    const animations =
      typeof dialog.getAnimations === 'function' ? dialog.getAnimations({ subtree: true }) : [];
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }

  if (dialog.open) {
    dialog.close();
  }
}

/**
 * Initializes the compact Save Video Queue modal prompt and top-bar count badge.
 *
 * @param {{
 *   getQueueText: () => string,
 *   onSaved?: (list: import('./saved-lists.js').SavedList) => void,
 * }} options
 * @returns {{ syncBadge: () => void, open: () => void } | null}
 */
export function initSaveQueueDialog({ getQueueText, onSaved } = {}) {
  const linkSavedLists = document.getElementById('linkSavedLists');
  const countBadge = document.getElementById('savedListsCount');
  const btnOpenSave = document.getElementById('btnSaveQueue');
  const dialog = /** @type {HTMLDialogElement | null} */ (document.getElementById('saveQueueDialog'));
  const btnClose = document.getElementById('btnCloseSaveDialog');
  const btnCancel = document.getElementById('btnCancelSaveQueue');
  const form = /** @type {HTMLFormElement | null} */ (document.getElementById('saveQueueForm'));
  const nameInput = /** @type {HTMLInputElement | null} */ (document.getElementById('txtSaveListName'));
  const submitBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btnConfirmSaveQueue'));
  const hintEl = document.getElementById('saveQueueHint');

  function syncBadge() {
    const count = loadSavedLists().length;
    if (countBadge) {
      countBadge.textContent = String(count);
      countBadge.hidden = count === 0;
    }
    if (linkSavedLists) {
      linkSavedLists.setAttribute('aria-label', count > 0 ? `Saved lists (${count})` : 'Saved lists');
    }
  }

  syncBadge();

  window.addEventListener('storage', (event) => {
    if (event.key === SAVED_LISTS_KEY) {
      syncBadge();
    }
  });

  if (!btnOpenSave || !dialog || !form || !nameInput) {
    return { syncBadge, open: () => {} };
  }

  function updatePromptState(statusMessage = '') {
    const validUrls = extractSaveableUrls(getQueueText());
    const hasLinks = validUrls.length > 0;
    if (submitBtn) {
      submitBtn.disabled = !hasLinks;
    }
    if (hintEl) {
      if (statusMessage) {
        hintEl.textContent = statusMessage;
        hintEl.dataset.state = 'error';
      } else if (hasLinks) {
        hintEl.textContent = `Saves ${validUrls.length} valid ${validUrls.length === 1 ? 'link' : 'links'} from your current Video Queue.`;
        delete hintEl.dataset.state;
      } else {
        hintEl.textContent = 'Add at least one valid YouTube link to the Video Queue first.';
        delete hintEl.dataset.state;
      }
    }
  }

  function open() {
    nameInput.value = '';
    updatePromptState();
    if (!dialog.open) {
      dialog.showModal();
    }
    // Explicitly focus the list name input every time the prompt opens
    nameInput.focus();
  }

  btnOpenSave.addEventListener('click', open);

  if (btnClose) {
    btnClose.addEventListener('click', () => closeTopLayer(dialog));
  }

  if (btnCancel) {
    btnCancel.addEventListener('click', () => closeTopLayer(dialog));
  }

  dialog.addEventListener('cancel', (event) => {
    if (!supportsTopLayerExit()) {
      event.preventDefault();
      closeTopLayer(dialog);
    }
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    dialog.removeAttribute('data-closing');
  });

  // Light-dismiss fallback for browsers without native `closedby="any"` (e.g. Safari)
  if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (event) => {
      pressedOutside = isOutside(event);
    });
    dialog.addEventListener('pointerup', (event) => {
      if (pressedOutside && isOutside(event)) {
        closeTopLayer(dialog);
      }
      pressedOutside = false;
    });
  }

  // Native <form> submission handles IME Enter safely
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const existing = loadSavedLists();
    const result = createSavedList(existing, {
      name: nameInput.value,
      rawText: getQueueText(),
    });
    if (result.error) {
      updatePromptState(result.error);
      nameInput.focus();
      return;
    }
    persistSavedLists(result.lists);
    syncBadge();
    nameInput.value = '';
    if (typeof onSaved === 'function') {
      onSaved(result.created);
    }
    closeTopLayer(dialog);
  });

  return { syncBadge, open };
}
