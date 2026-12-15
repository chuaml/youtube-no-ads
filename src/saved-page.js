/**
 * Dedicated Saved Lists management page coordinator (saved.html).
 * Provides spacious, touch-first controls for loading, renaming, updating,
 * deleting, searching, sorting, and backing up saved YouTube link lists.
 */

import { THEME_KEY, loadSavedUrls, saveUrls, loadSavedTheme, saveTheme } from './storage.js';
import { detectDeviceMode, detectDisplayMode, getDeviceModeBadgeInfo } from './device-mode.js';
import {
  SAVED_LISTS_KEY,
  extractSaveableUrls,
  formatListTimestamp,
  loadSavedLists,
  persistSavedLists,
  renameSavedList,
  updateSavedListUrls,
  removeUrlFromSavedList,
  deleteSavedList,
  filterAndSortSavedLists,
  exportSavedListsJson,
  importSavedListsJson,
} from './saved-lists.js';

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
 * Escapes an identifier for safe use in attribute selectors.
 *
 * @param {string} value
 * @returns {string}
 */
function escapeSelector(value) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, '\\$&');
}

/**
 * Initializes the dedicated Saved Lists management page.
 *
 * @param {{ navigate?: (url: string) => void }} [options]
 */
export function initSavedPage({ navigate = (url) => window.location.assign(url) } = {}) {
  const listContainer = document.getElementById('savedListsItems');
  if (!listContainer) return;

  const deviceModeBadge = document.getElementById('deviceModeBadge');
  const deviceModeIcon = document.getElementById('deviceModeIcon');
  const deviceModeLabel = document.getElementById('deviceModeLabel');
  const btnThemeToggle = document.getElementById('btnThemeToggle');
  const themeIcon = document.getElementById('themeIcon');
  const noticeEl = document.getElementById('savedPageNotice');
  const controlsBar = document.getElementById('savedControls');
  const txtSearch = /** @type {HTMLInputElement | null} */ (document.getElementById('txtSavedSearch'));
  const selSort = /** @type {HTMLSelectElement | null} */ (document.getElementById('selSavedSort'));
  const emptyCard = document.getElementById('savedListsEmpty');
  const emptyTitle = document.getElementById('savedListsEmptyTitle');
  const emptyDesc = document.getElementById('savedListsEmptyDesc');
  const txtExportJson = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('txtExportJson'));
  const btnCopyExport = /** @type {HTMLButtonElement | null} */ (document.getElementById('btnCopyExportJson'));
  const importForm = /** @type {HTMLFormElement | null} */ (document.getElementById('savedImportForm'));
  const txtImportJson = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('txtImportJson'));
  const importStatus = document.getElementById('savedImportStatus');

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

  // Theme initialization & cross-tab sync
  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  let currentTheme = loadSavedTheme();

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

  applyTheme(currentTheme, { persist: false });

  if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
      const themes = ['auto', 'dark', 'light'];
      const nextIndex = (themes.indexOf(currentTheme) + 1) % themes.length;
      applyTheme(themes[nextIndex]);
    });
  }

  // Saved lists state
  let savedLists = loadSavedLists();
  /** @type {{ type: 'load' | 'delete' | 'update' | 'remove-link', listId: string, urlIndex?: number } | null} */
  let pendingConfirm = null;
  /** @type {string | null} */
  let renamingListId = null;
  const expandedListIds = new Set();
  let searchQuery = '';
  /** @type {'newest' | 'oldest' | 'name'} */
  let sortOrder = 'newest';

  function showNotice(message, { state = 'info' } = {}) {
    if (!noticeEl) return;
    if (!message) {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
      delete noticeEl.dataset.state;
      return;
    }
    noticeEl.hidden = false;
    noticeEl.textContent = message;
    if (state === 'error') {
      noticeEl.dataset.state = 'error';
    } else {
      delete noticeEl.dataset.state;
    }
  }

  function updateExportField() {
    if (txtExportJson) {
      txtExportJson.value = exportSavedListsJson(savedLists);
    }
  }

  function setSavedLists(nextLists) {
    savedLists = nextLists;
    persistSavedLists(savedLists);
    updateExportField();
    renderLists();
  }

  /**
   * Builds a spacious inline confirmation block with safe Cancel focus.
   *
   * @param {{ message: string, confirmLabel: string, onConfirm: () => void, onCancel: () => void }} config
   * @returns {HTMLElement}
   */
  function createConfirmStrip({ message, confirmLabel, onConfirm, onCancel }) {
    const strip = document.createElement('div');
    strip.className = 'saved-confirm-strip';
    strip.setAttribute('role', 'region');
    strip.setAttribute('aria-label', 'Confirmation');

    const msg = document.createElement('p');
    msg.className = 'saved-confirm-message';
    msg.textContent = message;
    strip.appendChild(msg);

    const actions = document.createElement('div');
    actions.className = 'saved-confirm-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-tool saved-confirm-btn saved-confirm-cancel';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', onCancel);

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn-tool btn-tool-primary saved-confirm-btn saved-confirm-accept';
    confirmBtn.textContent = confirmLabel;
    confirmBtn.addEventListener('click', onConfirm);

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    strip.appendChild(actions);

    return strip;
  }

  function renderLists({ focusSelector } = {}) {
    updateExportField();

    if (controlsBar) {
      controlsBar.hidden = savedLists.length === 0;
    }

    const visibleLists = filterAndSortSavedLists(savedLists, {
      query: searchQuery,
      sort: sortOrder,
    });

    listContainer.innerHTML = '';

    if (visibleLists.length === 0) {
      if (emptyCard) {
        emptyCard.hidden = false;
        if (emptyTitle && emptyDesc) {
          if (savedLists.length === 0) {
            emptyTitle.textContent = 'No saved lists yet';
            emptyDesc.textContent =
              'Add links to the Video Queue on the player page and tap Save to store a list here.';
          } else {
            emptyTitle.textContent = 'No matching lists';
            emptyDesc.textContent = 'Try a different search term or clear the search box.';
          }
        }
      }
      return;
    }

    if (emptyCard) {
      emptyCard.hidden = true;
    }

    const currentQueueRaw = loadSavedUrls();
    const currentQueueUrls = extractSaveableUrls(currentQueueRaw);
    const fragment = document.createDocumentFragment();

    for (const list of visibleLists) {
      const li = document.createElement('li');
      li.className = 'saved-list-card';
      li.dataset.listId = list.id;

      // Header: title, link count, timestamps
      const header = document.createElement('div');
      header.className = 'saved-list-header';

      if (renamingListId === list.id) {
        // Native <form> for IME-safe Enter submission
        const renameForm = document.createElement('form');
        renameForm.className = 'saved-rename-form';

        const renameInputId = `rename-${list.id}`;
        const renameLabel = document.createElement('label');
        renameLabel.className = 'visually-hidden';
        renameLabel.setAttribute('for', renameInputId);
        renameLabel.textContent = 'Rename saved list';

        const renameInput = document.createElement('input');
        renameInput.id = renameInputId;
        renameInput.type = 'text';
        renameInput.className = 'saved-input saved-rename-input';
        renameInput.value = list.name;
        renameInput.maxLength = 80;
        renameInput.required = true;
        renameInput.setAttribute('autocomplete', 'off');
        renameInput.addEventListener('keydown', (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            renamingListId = null;
            renderLists();
          }
        });

        const renameActions = document.createElement('div');
        renameActions.className = 'saved-rename-actions';

        const cancelRenameBtn = document.createElement('button');
        cancelRenameBtn.type = 'button';
        cancelRenameBtn.className = 'btn-tool saved-action-btn';
        cancelRenameBtn.textContent = 'Cancel';
        cancelRenameBtn.addEventListener('click', () => {
          renamingListId = null;
          renderLists();
        });

        const saveRenameBtn = document.createElement('button');
        saveRenameBtn.type = 'submit';
        saveRenameBtn.className = 'btn-tool btn-tool-primary saved-action-btn';
        saveRenameBtn.textContent = 'Save name';

        renameForm.addEventListener('submit', (event) => {
          event.preventDefault();
          const result = renameSavedList(savedLists, list.id, renameInput.value);
          if (result.error) {
            showNotice(result.error, { state: 'error' });
            renameInput.focus();
            return;
          }
          renamingListId = null;
          showNotice(`Renamed list to "${result.updated.name}".`);
          setSavedLists(result.lists);
        });

        renameActions.appendChild(cancelRenameBtn);
        renameActions.appendChild(saveRenameBtn);
        renameForm.appendChild(renameLabel);
        renameForm.appendChild(renameInput);
        renameForm.appendChild(renameActions);
        header.appendChild(renameForm);
      } else {
        const titleRow = document.createElement('div');
        titleRow.className = 'saved-list-title-row';

        const title = document.createElement('h2');
        title.className = 'saved-list-name';
        title.textContent = list.name;

        const countPill = document.createElement('span');
        countPill.className = 'saved-list-count';
        countPill.textContent = `${list.urls.length} ${list.urls.length === 1 ? 'link' : 'links'}`;

        titleRow.appendChild(title);
        titleRow.appendChild(countPill);
        header.appendChild(titleRow);
      }

      const meta = document.createElement('div');
      meta.className = 'saved-list-meta';
      const createdText = formatListTimestamp(list.createdAt);
      const updatedText = list.updatedAt !== list.createdAt ? formatListTimestamp(list.updatedAt) : '';
      meta.textContent = updatedText ? `Added ${createdText} · Updated ${updatedText}` : `Added ${createdText}`;
      header.appendChild(meta);
      li.appendChild(header);

      // Primary full-width Load button
      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'btn-tool btn-tool-primary saved-load-btn';
      loadBtn.textContent = 'Load into Player';
      loadBtn.addEventListener('click', () => {
        const existingQueue = loadSavedUrls().trim();
        if (existingQueue.length > 0) {
          renamingListId = null;
          pendingConfirm = { type: 'load', listId: list.id };
          renderLists({
            focusSelector: `[data-list-id="${escapeSelector(list.id)}"] .saved-confirm-cancel`,
          });
          return;
        }
        pendingConfirm = null;
        saveUrls(list.urls.join('\n'));
        renderLists();
        navigate('./');
      });
      li.appendChild(loadBtn);

      // Inline confirmation for Load overwrite
      if (pendingConfirm && pendingConfirm.listId === list.id && pendingConfirm.type === 'load') {
        li.appendChild(
          createConfirmStrip({
            message: 'Replace your current Video Queue with this saved list?',
            confirmLabel: 'Replace & Open',
            onConfirm: () => {
              pendingConfirm = null;
              saveUrls(list.urls.join('\n'));
              renderLists();
              navigate('./');
            },
            onCancel: () => {
              pendingConfirm = null;
              renderLists();
            },
          })
        );
      }

      // Spacious expandable Manage links drawer (separates Rename / Update / Delete from Load)
      const details = document.createElement('details');
      details.className = 'saved-list-details';
      if (expandedListIds.has(list.id)) {
        details.open = true;
      }
      details.addEventListener('toggle', () => {
        if (details.open) {
          expandedListIds.add(list.id);
        } else {
          expandedListIds.delete(list.id);
        }
      });

      const summary = document.createElement('summary');
      summary.className = 'saved-list-details-summary';
      summary.textContent = `Manage links (${list.urls.length})`;
      details.appendChild(summary);

      const detailsBody = document.createElement('div');
      detailsBody.className = 'saved-list-details-body';

      // Well-spaced management buttons inside Manage
      const manageActions = document.createElement('div');
      manageActions.className = 'saved-manage-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn-tool saved-action-btn';
      renameBtn.textContent = 'Rename';
      renameBtn.addEventListener('click', () => {
        pendingConfirm = null;
        expandedListIds.add(list.id);
        renamingListId = list.id;
        renderLists({ focusSelector: `#rename-${escapeSelector(list.id)}` });
      });

      const updateBtn = document.createElement('button');
      updateBtn.type = 'button';
      updateBtn.className = 'btn-tool saved-action-btn';
      updateBtn.textContent =
        currentQueueUrls.length > 0 ? `Update from queue (${currentQueueUrls.length})` : 'Update from queue';
      updateBtn.disabled = currentQueueUrls.length === 0;
      updateBtn.addEventListener('click', () => {
        renamingListId = null;
        expandedListIds.add(list.id);
        pendingConfirm = { type: 'update', listId: list.id };
        renderLists({
          focusSelector: `[data-list-id="${escapeSelector(list.id)}"] .saved-confirm-cancel`,
        });
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn-tool saved-action-btn saved-delete-btn';
      deleteBtn.textContent = 'Delete list';
      deleteBtn.addEventListener('click', () => {
        renamingListId = null;
        expandedListIds.add(list.id);
        pendingConfirm = { type: 'delete', listId: list.id };
        renderLists({
          focusSelector: `[data-list-id="${escapeSelector(list.id)}"] .saved-confirm-cancel`,
        });
      });

      manageActions.appendChild(renameBtn);
      manageActions.appendChild(updateBtn);
      manageActions.appendChild(deleteBtn);
      detailsBody.appendChild(manageActions);

      // Inline confirmation for Update or Delete inside Manage
      if (
        pendingConfirm &&
        pendingConfirm.listId === list.id &&
        (pendingConfirm.type === 'update' || pendingConfirm.type === 'delete')
      ) {
        if (pendingConfirm.type === 'update') {
          const count = currentQueueUrls.length;
          detailsBody.appendChild(
            createConfirmStrip({
              message: `Overwrite "${list.name}" with ${count} current queue ${count === 1 ? 'link' : 'links'}?`,
              confirmLabel: 'Confirm update',
              onConfirm: () => {
                const result = updateSavedListUrls(savedLists, list.id, loadSavedUrls());
                pendingConfirm = null;
                if (result.error) {
                  showNotice(result.error, { state: 'error' });
                  renderLists();
                  return;
                }
                showNotice(
                  `Updated "${list.name}" with ${result.updated.urls.length} ${result.updated.urls.length === 1 ? 'link' : 'links'}.`
                );
                setSavedLists(result.lists);
              },
              onCancel: () => {
                pendingConfirm = null;
                renderLists();
              },
            })
          );
        } else {
          detailsBody.appendChild(
            createConfirmStrip({
              message: `Delete "${list.name}"?`,
              confirmLabel: 'Confirm delete',
              onConfirm: () => {
                pendingConfirm = null;
                expandedListIds.delete(list.id);
                showNotice(`Deleted "${list.name}".`);
                setSavedLists(deleteSavedList(savedLists, list.id));
              },
              onCancel: () => {
                pendingConfirm = null;
                renderLists();
              },
            })
          );
        }
      }

      // Individual links list
      const urlList = document.createElement('ul');
      urlList.className = 'saved-url-list';

      list.urls.forEach((url, index) => {
        const urlItem = document.createElement('li');
        urlItem.className = 'saved-url-item';

        const urlRow = document.createElement('div');
        urlRow.className = 'saved-url-row';

        const urlText = document.createElement('code');
        urlText.className = 'saved-url-text';
        urlText.textContent = url;

        const removeUrlBtn = document.createElement('button');
        removeUrlBtn.type = 'button';
        removeUrlBtn.className = 'btn-tool saved-url-remove';
        removeUrlBtn.textContent = 'Remove';
        removeUrlBtn.setAttribute('aria-label', `Remove link ${index + 1}`);
        removeUrlBtn.addEventListener('click', () => {
          renamingListId = null;
          expandedListIds.add(list.id);
          pendingConfirm = { type: 'remove-link', listId: list.id, urlIndex: index };
          renderLists({
            focusSelector: `[data-list-id="${escapeSelector(list.id)}"] .saved-confirm-cancel`,
          });
        });

        urlRow.appendChild(urlText);
        urlRow.appendChild(removeUrlBtn);
        urlItem.appendChild(urlRow);

        if (
          pendingConfirm &&
          pendingConfirm.type === 'remove-link' &&
          pendingConfirm.listId === list.id &&
          pendingConfirm.urlIndex === index
        ) {
          const isLastLink = list.urls.length === 1;
          urlItem.appendChild(
            createConfirmStrip({
              message: isLastLink ? 'Remove last link and delete list?' : 'Remove this link from the list?',
              confirmLabel: isLastLink ? 'Delete list' : 'Remove',
              onConfirm: () => {
                const result = removeUrlFromSavedList(savedLists, list.id, index);
                pendingConfirm = null;
                if (result.deletedList) {
                  expandedListIds.delete(list.id);
                  showNotice(`Removed last link and deleted "${list.name}".`);
                } else {
                  showNotice(`Removed link from "${list.name}".`);
                }
                setSavedLists(result.lists);
              },
              onCancel: () => {
                pendingConfirm = null;
                renderLists();
              },
            })
          );
        }

        urlList.appendChild(urlItem);
      });

      detailsBody.appendChild(urlList);
      details.appendChild(detailsBody);
      li.appendChild(details);
      fragment.appendChild(li);
    }

    listContainer.appendChild(fragment);

    if (focusSelector) {
      const target = document.querySelector(focusSelector);
      if (target instanceof HTMLElement) {
        target.focus();
        if (target instanceof HTMLInputElement) {
          target.select();
        }
      }
    }
  }

  // Search & Sort controls
  if (txtSearch) {
    txtSearch.addEventListener('input', () => {
      searchQuery = txtSearch.value;
      renderLists();
    });
  }

  if (selSort) {
    selSort.addEventListener('change', () => {
      const value = selSort.value;
      sortOrder = value === 'oldest' || value === 'name' ? value : 'newest';
      renderLists();
    });
  }

  // Export Copy JSON
  if (btnCopyExport && txtExportJson) {
    btnCopyExport.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(txtExportJson.value);
        btnCopyExport.textContent = 'Copied!';
        setTimeout(() => {
          btnCopyExport.textContent = 'Copy JSON';
        }, 1600);
      } catch {
        txtExportJson.focus();
        txtExportJson.select();
      }
    });
  }

  // Import & Merge JSON
  if (importForm && txtImportJson) {
    importForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const result = importSavedListsJson(savedLists, txtImportJson.value);
      if (result.error) {
        if (importStatus) {
          importStatus.textContent = result.error;
          importStatus.dataset.state = 'error';
        }
        return;
      }
      txtImportJson.value = '';
      pendingConfirm = null;
      renamingListId = null;
      setSavedLists(result.lists);
      const addedLabel = `${result.addedCount} ${result.addedCount === 1 ? 'list' : 'lists'}`;
      const msg =
        result.skippedCount > 0
          ? `Imported ${addedLabel} (${result.skippedCount} duplicate/invalid skipped).`
          : `Imported ${addedLabel}.`;
      if (importStatus) {
        importStatus.textContent = msg;
        delete importStatus.dataset.state;
      }
      showNotice(msg);
    });
  }

  // Cross-tab storage sync for theme and saved lists
  window.addEventListener('storage', (event) => {
    if (event.key === THEME_KEY) {
      applyTheme(loadSavedTheme(), { persist: false });
    } else if (event.key === SAVED_LISTS_KEY) {
      savedLists = loadSavedLists();
      pendingConfirm = null;
      renamingListId = null;
      renderLists();
    }
  });

  renderLists();
  registerServiceWorker();
}

if (typeof document !== 'undefined' && document.getElementById('savedListsItems')) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initSavedPage());
  } else {
    initSavedPage();
  }
}
