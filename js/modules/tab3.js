/* js/modules/tab3.js */

import { logger } from '../utils/logger.js';
import { localStorageService } from '../services/localStorageService.js';

export const APP_MANAGEMENT_CONFIGURATION_KEY = 'appManagement.configuration';
export const APP_MANAGEMENT_UNDO_KEY = 'appManagement.undoConfiguration';
export const APP_MANAGEMENT_UNDO_LIMIT = 20;

export function hashAppManagementRow(name, value) {
  const text = `${String(name ?? '')}\n${String(value ?? '')}`;
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `h${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function createAppManagementId(existingRows = []) {
  const existingIds = new Set(existingRows.map(row => row.id));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let id;
    if (globalThis.crypto?.randomUUID) {
      id = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    } else {
      const random = `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
      id = random.slice(0, 20);
    }
    if (!existingIds.has(id)) return id;
  }
  throw new Error('Unable to generate a unique App Management row ID');
}

export function normalizeAppManagementRow(row) {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.id !== 'string' || row.id.length < 1 || row.id.length > 20) return null;
  if (typeof row.name !== 'string' || row.name.length > 20) return null;
  if (typeof row.value !== 'string' || row.value.length > 40) return null;
  if (row.itemHash !== undefined && typeof row.itemHash !== 'string') return null;

  return {
    id: row.id,
    name: row.name,
    value: row.value,
    itemHash: typeof row.itemHash === 'string'
      ? row.itemHash
      : hashAppManagementRow(row.name, row.value)
  };
}

export function serializeAppManagementRows(rows) {
  return rows.map(row => ({
    id: row.id,
    name: row.name,
    value: row.value,
    itemHash: row.itemHash
  }));
}

export function appManagementRowsEqual(left, right) {
  const leftSerialized = serializeAppManagementRows(left);
  const rightSerialized = serializeAppManagementRows(right);
  return JSON.stringify(leftSerialized) === JSON.stringify(rightSerialized);
}

export function limitUndoEntries(entries) {
  return entries.slice(-APP_MANAGEMENT_UNDO_LIMIT);
}

export function restoreUndoEntry(rows, entry) {
  if (!entry?.row) return rows;
  const row = normalizeAppManagementRow(entry.row);
  if (!row) return rows;

  if (rows.some(existing => existing.id === row.id)) return rows;
  const restored = [...rows];
  const index = Number.isInteger(entry.index)
    ? Math.max(0, Math.min(entry.index, restored.length))
    : restored.length;
  restored.splice(index, 0, { ...row, count: index + 1, selected: false });
  return restored;
}

export const appManagement = {
  rows: [],
  savedRows: [],
  undoEntries: [],
  body: null,
  addButton: null,
  deleteButton: null,
  undoButton: null,
  saveButton: null,
  status: null,

  init() {
    this.body = document.getElementById('app-management-body');
    this.addButton = document.getElementById('app-management-add');
    this.deleteButton = document.getElementById('app-management-delete');
    this.undoButton = document.getElementById('app-management-undo');
    this.saveButton = document.getElementById('app-management-save');
    this.status = document.getElementById('app-management-status');

    if (!this.body || !this.addButton || !this.deleteButton ||
        !this.undoButton || !this.saveButton) {
      logger.warn('App Management controls were not found');
      return;
    }

    this.savedRows = this.loadConfiguration();
    this.rows = this.savedRows.map(row => ({
      ...row,
      count: 0,
      selected: false
    }));
    this.undoEntries = this.loadUndoEntries();
    this.recalculateCounts();
    this.render();

    this.addButton.addEventListener('click', () => this.addRow());
    this.deleteButton.addEventListener('click', () => this.deleteSelected());
    this.undoButton.addEventListener('click', () => this.undo());
    this.saveButton.addEventListener('click', () => this.save());
  },

  loadConfiguration() {
    const saved = localStorageService.getItem(APP_MANAGEMENT_CONFIGURATION_KEY);
    if (saved === null) return [];

    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError('App Management configuration must be an array');
      return parsed.map(normalizeAppManagementRow).filter(Boolean);
    } catch (error) {
      logger.error('Unable to load App Management configuration', error);
      this.setStatus('Saved configuration contains invalid data and was ignored.', true);
      return [];
    }
  },

  loadUndoEntries() {
    const saved = localStorageService.getItem(APP_MANAGEMENT_UNDO_KEY);
    if (saved === null) return [];

    try {
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError('App Management undo configuration must be an array');
      return limitUndoEntries(parsed.filter(entry =>
        entry && typeof entry.deletedAt === 'string' &&
        Number.isInteger(entry.index) &&
        normalizeAppManagementRow(entry.row)
      ).map(entry => ({
        ...entry,
        row: normalizeAppManagementRow(entry.row)
      })));
    } catch (error) {
      logger.error('Unable to load App Management undo configuration', error);
      this.setStatus('Saved undo data contains invalid entries and was ignored.', true);
      return [];
    }
  },

  render() {
    this.body.replaceChildren();
    this.rows.forEach((row, index) => {
      const tableRow = document.createElement('tr');
      tableRow.dataset.rowId = row.id;
      tableRow.innerHTML = `
        <td class="app-management-count">${index + 1}</td>
        <td><input class="form-check-input app-management-select" type="checkbox" aria-label="Select row ${index + 1}"${row.selected ? ' checked' : ''}></td>
        <td><input class="form-control form-control-sm app-management-id" type="text" maxlength="20" value="" readonly aria-label="Configuration ID"></td>
        <td><input class="form-control form-control-sm app-management-name" type="text" maxlength="20" value="" aria-label="Configuration name"></td>
        <td><input class="form-control form-control-sm app-management-value" type="text" maxlength="40" value="" aria-label="Configuration value"></td>
      `;

      tableRow.querySelector('.app-management-id').value = row.id;
      tableRow.querySelector('.app-management-name').value = row.name;
      tableRow.querySelector('.app-management-value').value = row.value;

      const checkbox = tableRow.querySelector('.app-management-select');
      checkbox.addEventListener('change', () => {
        const current = this.rows.find(item => item.id === row.id);
        if (current) current.selected = checkbox.checked;
        this.updateButtonStates();
      });

      tableRow.querySelector('.app-management-name').addEventListener('input', event => {
        const current = this.rows.find(item => item.id === row.id);
        if (!current) return;
        current.name = event.target.value.slice(0, 20);
        this.updateButtonStates();
      });
      tableRow.querySelector('.app-management-value').addEventListener('input', event => {
        const current = this.rows.find(item => item.id === row.id);
        if (!current) return;
        current.value = event.target.value.slice(0, 40);
        this.updateButtonStates();
      });

      tableRow.querySelector('.app-management-name').addEventListener('blur', () => this.hashRow(row.id));
      tableRow.querySelector('.app-management-value').addEventListener('blur', () => this.hashRow(row.id));

      this.body.appendChild(tableRow);
    });
    this.recalculateCounts();
    this.updateButtonStates();
  },

  recalculateCounts() {
    this.rows.forEach((row, index) => {
      row.count = index + 1;
    });
  },

  hashRow(id) {
    const row = this.rows.find(item => item.id === id);
    if (!row) return;
    row.itemHash = hashAppManagementRow(row.name, row.value);
    this.updateButtonStates();
  },

  addRow() {
    const row = {
      id: createAppManagementId(this.rows),
      name: '',
      value: '',
      itemHash: hashAppManagementRow('', ''),
      count: this.rows.length + 1,
      selected: false
    };
    this.rows.push(row);
    this.recalculateCounts();
    this.render();
    this.setStatus(`Added row ${row.count}. Unsaved changes are available.`);
  },

  deleteSelected() {
    const selectedIndexes = this.rows
      .map((row, index) => ({ row, index }))
      .filter(item => item.row.selected);
    if (selectedIndexes.length === 0) return;

    if (!window.confirm(`Delete ${selectedIndexes.length} selected App Management row(s)?`)) return;

    const entries = selectedIndexes
      .map(({ row, index }) => ({
        row: serializeAppManagementRows([row])[0],
        deletedAt: new Date().toISOString(),
        index
      }))
      .sort((left, right) => right.index - left.index);

    const selectedIds = new Set(selectedIndexes.map(item => item.row.id));
    this.rows = this.rows.filter(row => !selectedIds.has(row.id));
    this.undoEntries = limitUndoEntries([...this.undoEntries, ...entries]);

    if (!localStorageService.setItem(APP_MANAGEMENT_UNDO_KEY, JSON.stringify(this.undoEntries))) {
      this.setStatus('Rows were deleted in memory, but undo data could not be saved.', true);
    } else {
      this.setStatus(`Deleted ${entries.length} row(s). Undo is available.`);
    }

    this.recalculateCounts();
    this.render();
  },

  undo() {
    if (this.undoEntries.length === 0) return;
    const entry = this.undoEntries.pop();
    this.rows = restoreUndoEntry(this.rows, entry);
    this.recalculateCounts();

    if (!localStorageService.setItem(APP_MANAGEMENT_UNDO_KEY, JSON.stringify(this.undoEntries))) {
      this.setStatus('Row restored in memory, but undo data could not be saved.', true);
    } else {
      this.setStatus('Restored the most recent deleted row.');
    }
    this.render();
  },

  save() {
    const serialized = serializeAppManagementRows(this.rows);
    if (!localStorageService.setItem(APP_MANAGEMENT_CONFIGURATION_KEY, JSON.stringify(serialized))) {
      this.setStatus('Unable to save App Management configuration.', true);
      this.updateButtonStates();
      return;
    }

    this.savedRows = serialized.map(normalizeAppManagementRow).filter(Boolean);
    this.rows = this.savedRows.map(row => ({
      ...row,
      count: 0,
      selected: false
    }));
    this.recalculateCounts();
    this.render();
    this.setStatus('App Management configuration saved.');
  },

  updateButtonStates() {
    if (this.saveButton) {
      this.saveButton.disabled = appManagementRowsEqual(this.rows, this.savedRows);
    }
    if (this.deleteButton) {
      this.deleteButton.disabled = !this.rows.some(row => row.selected);
    }
    if (this.undoButton) {
      this.undoButton.disabled = this.undoEntries.length === 0;
    }
  },

  setStatus(message, isError = false) {
    if (!this.status) return;
    this.status.textContent = message;
    this.status.classList.toggle('text-danger', isError);
    this.status.classList.toggle('text-secondary', !isError);
  }
};

export function initTab3() {
  logger.info('Initializing App Management Module');
  appManagement.init();
}
