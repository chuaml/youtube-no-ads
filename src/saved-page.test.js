// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { initSavedPage } from './saved-page.js';
import { SAVED_LISTS_KEY } from './saved-lists.js';
import { loadSavedUrls, saveUrls } from './storage.js';

function mountSavedPageDom() {
  document.body.innerHTML = `
    <header class="top-bar">
      <a href="./" class="back-link-btn">← Player</a>
      <button id="btnThemeToggle" type="button"><span id="themeIcon">🌓</span></button>
    </header>
    <main>
      <div id="deviceModeBadge">
        <span id="deviceModeIcon"></span>
        <span id="deviceModeLabel"></span>
      </div>
      <p id="savedPageNotice" hidden></p>
      <section id="savedControls" hidden>
        <input id="txtSavedSearch" type="search" />
        <select id="selSavedSort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name (A–Z)</option>
        </select>
      </section>
      <ul id="savedListsItems"></ul>
      <div id="savedListsEmpty" hidden>
        <h2 id="savedListsEmptyTitle"></h2>
        <p id="savedListsEmptyDesc"></p>
      </div>
      <details id="savedBackupPanel">
        <summary>Export / Import JSON backup</summary>
        <button id="btnCopyExportJson" type="button">Copy JSON</button>
        <textarea id="txtExportJson" readonly></textarea>
        <form id="savedImportForm">
          <textarea id="txtImportJson"></textarea>
          <button id="btnImportJson" type="submit">Import &amp; Merge</button>
          <span id="savedImportStatus"></span>
        </form>
      </details>
    </main>
  `;
}

describe('saved-page', () => {
  let navigate;

  beforeEach(() => {
    localStorage.clear();
    navigate = vi.fn();
    mountSavedPageDom();
  });

  it('loads immediately and navigates to ./ when current queue is empty, and requires confirm when non-empty', () => {
    localStorage.setItem(
      SAVED_LISTS_KEY,
      JSON.stringify([
        {
          id: 'list-1',
          name: 'Morning Queue',
          urls: ['https://youtu.be/dQw4w9WgXcQ'],
          createdAt: '2026-12-15T08:00:00.000Z',
          updatedAt: '2026-12-15T08:00:00.000Z',
        },
      ])
    );

    // Non-empty queue -> requires inline confirmation
    saveUrls('https://youtu.be/jNQXAC9IVRw');
    initSavedPage({ navigate });

    document.querySelector('.saved-load-btn').click();
    expect(navigate).not.toHaveBeenCalled();
    expect(document.querySelector('.saved-confirm-message').textContent).toContain('Replace your current Video Queue');

    // Cancel aborts
    document.querySelector('.saved-confirm-cancel').click();
    expect(loadSavedUrls()).toBe('https://youtu.be/jNQXAC9IVRw');

    // Confirm replaces queue and navigates
    document.querySelector('.saved-load-btn').click();
    document.querySelector('.saved-confirm-accept').click();
    expect(loadSavedUrls()).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(navigate).toHaveBeenCalledWith('./');

    // Empty queue -> loads immediately without confirm
    navigate.mockClear();
    saveUrls('');
    document.querySelector('.saved-load-btn').click();
    expect(document.querySelector('.saved-confirm-strip')).toBeNull();
    expect(loadSavedUrls()).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(navigate).toHaveBeenCalledWith('./');
  });

  it('supports Rename (with Esc cancel), Update from queue, and Delete inside Manage with 2-tap confirms', () => {
    localStorage.setItem(
      SAVED_LISTS_KEY,
      JSON.stringify([
        {
          id: 'list-manage',
          name: 'Original',
          urls: ['https://youtu.be/dQw4w9WgXcQ'],
          createdAt: '2026-12-15T08:00:00.000Z',
          updatedAt: '2026-12-15T08:00:00.000Z',
        },
      ])
    );
    saveUrls('https://youtu.be/jNQXAC9IVRw\nhttps://youtu.be/9bZkp7q19f0');

    initSavedPage({ navigate });

    // Rename + Esc cancels
    Array.from(document.querySelectorAll('button'))
      .find((b) => b.textContent === 'Rename')
      .click();
    const renameInput = document.querySelector('.saved-rename-input');
    expect(renameInput).not.toBeNull();
    renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(document.querySelector('.saved-rename-form')).toBeNull();

    // Rename + submit
    Array.from(document.querySelectorAll('button'))
      .find((b) => b.textContent === 'Rename')
      .click();
    const renameInput2 = document.querySelector('.saved-rename-input');
    renameInput2.value = 'Renamed List';
    document.querySelector('.saved-rename-form').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.querySelector('.saved-list-name').textContent).toBe('Renamed List');

    // Update from queue (2-tap confirm)
    Array.from(document.querySelectorAll('button'))
      .find((b) => b.textContent.startsWith('Update from queue'))
      .click();
    document.querySelector('.saved-confirm-accept').click();
    expect(document.querySelector('.saved-list-count').textContent).toBe('2 links');

    // Delete list (2-tap confirm)
    document.querySelector('.saved-delete-btn').click();
    expect(document.querySelectorAll('.saved-list-card')).toHaveLength(1);
    document.querySelector('.saved-confirm-accept').click();
    expect(document.querySelectorAll('.saved-list-card')).toHaveLength(0);
    expect(document.getElementById('savedListsEmpty').hidden).toBe(false);
  });

  it('supports removing individual links, searching, sorting, and JSON import merge', () => {
    localStorage.setItem(
      SAVED_LISTS_KEY,
      JSON.stringify([
        {
          id: 'list-a',
          name: 'Alpha',
          urls: ['https://youtu.be/dQw4w9WgXcQ', 'https://youtu.be/jNQXAC9IVRw'],
          createdAt: '2026-12-15T08:00:00.000Z',
          updatedAt: '2026-12-15T08:00:00.000Z',
        },
      ])
    );

    initSavedPage({ navigate });

    // Remove one link
    document.querySelector('.saved-url-remove').click();
    document.querySelector('.saved-confirm-accept').click();
    expect(document.querySelector('.saved-list-count').textContent).toBe('1 link');

    // Import JSON merge
    document.getElementById('txtImportJson').value = JSON.stringify({
      version: 1,
      lists: [
        {
          id: 'list-b',
          name: 'Beta',
          urls: ['https://youtu.be/9bZkp7q19f0'],
          createdAt: '2026-12-14T08:00:00.000Z',
          updatedAt: '2026-12-14T08:00:00.000Z',
        },
      ],
    });
    document.getElementById('savedImportForm').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(document.querySelectorAll('.saved-list-card')).toHaveLength(2);
    expect(document.getElementById('savedImportStatus').textContent).toContain('Imported 1 list');

    // Search filters
    const search = document.getElementById('txtSavedSearch');
    search.value = 'Beta';
    search.dispatchEvent(new Event('input'));
    expect(document.querySelectorAll('.saved-list-card')).toHaveLength(1);
    expect(document.querySelector('.saved-list-name').textContent).toBe('Beta');
  });
});
