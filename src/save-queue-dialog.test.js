// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { initSaveQueueDialog } from './save-queue-dialog.js';
import { loadSavedLists } from './saved-lists.js';

function mountSaveDialogDom() {
  document.body.innerHTML = `
    <a id="linkSavedLists" href="./saved.html">
      <span>Saved</span>
      <span id="savedListsCount" hidden>0</span>
    </a>
    <button id="btnSaveQueue" type="button">Save</button>
    <dialog id="saveQueueDialog" closedby="any" aria-labelledby="saveQueueTitle">
      <h1 id="saveQueueTitle">Save Video Queue</h1>
      <button id="btnCloseSaveDialog" type="button">✕</button>
      <form id="saveQueueForm">
        <input id="txtSaveListName" type="text" autofocus />
        <p id="saveQueueHint"></p>
        <button id="btnCancelSaveQueue" type="button">Cancel</button>
        <button id="btnConfirmSaveQueue" type="submit">Save list</button>
      </form>
    </dialog>
  `;

  const dialog = document.getElementById('saveQueueDialog');
  if (typeof dialog.showModal !== 'function') {
    dialog.showModal = () => {
      dialog.setAttribute('open', '');
    };
  }
  if (typeof dialog.close !== 'function') {
    dialog.close = (returnValue = '') => {
      dialog.returnValue = returnValue;
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
  }
}

describe('save-queue-dialog', () => {
  beforeEach(() => {
    localStorage.clear();
    mountSaveDialogDom();
  });

  it('auto-focuses the list name input whenever the save prompt opens', () => {
    initSaveQueueDialog({ getQueueText: () => 'https://youtu.be/dQw4w9WgXcQ' });

    const nameInput = document.getElementById('txtSaveListName');
    const focusSpy = vi.spyOn(nameInput, 'focus');

    document.getElementById('btnSaveQueue').click();

    expect(document.getElementById('saveQueueDialog').open).toBe(true);
    expect(focusSpy).toHaveBeenCalled();
    expect(document.activeElement).toBe(nameInput);
  });

  it('saves valid queue links with custom or default name and updates the top-bar badge', () => {
    const onSaved = vi.fn();
    initSaveQueueDialog({
      getQueueText: () => 'https://youtu.be/dQw4w9WgXcQ\nhttps://youtu.be/jNQXAC9IVRw',
      onSaved,
    });

    document.getElementById('btnSaveQueue').click();
    const nameInput = document.getElementById('txtSaveListName');
    nameInput.value = 'Road Trip';
    document.getElementById('saveQueueForm').dispatchEvent(new Event('submit', { cancelable: true }));

    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(loadSavedLists()).toHaveLength(1);
    expect(loadSavedLists()[0].name).toBe('Road Trip');
    expect(document.getElementById('savedListsCount').textContent).toBe('1');
    expect(document.getElementById('savedListsCount').hidden).toBe(false);

    // Blank name falls back to date/count default
    document.getElementById('btnSaveQueue').click();
    document.getElementById('saveQueueForm').dispatchEvent(new Event('submit', { cancelable: true }));
    expect(loadSavedLists()).toHaveLength(2);
    expect(loadSavedLists()[0].name).toContain('2 links');
    expect(document.getElementById('savedListsCount').textContent).toBe('2');
  });

  it('disables submit when queue has no valid links', () => {
    initSaveQueueDialog({ getQueueText: () => 'not a youtube link' });

    document.getElementById('btnSaveQueue').click();
    expect(document.getElementById('btnConfirmSaveQueue').disabled).toBe(true);
    expect(document.getElementById('saveQueueHint').textContent).toContain('Add at least one valid YouTube link');
  });
});
