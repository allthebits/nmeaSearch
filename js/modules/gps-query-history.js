import { logger } from '../utils/logger.js';
import { localStorageService } from '../services/localStorageService.js';

const GPS_QUERY_HISTORY_KEY = 'gps.queryHistory';
const GPS_QUERY_HISTORY_LIMIT = 50;

export const gpsQueryHistory = {
  historySelect: null,
  deleteButton: null,
  onSelect: null,
  getCurrentQuery: null,
  onClearCurrent: null,

  init({ onSelect, getCurrentQuery, onClearCurrent } = {}) {
    this.historySelect = document.getElementById('gps-query-history');
    this.deleteButton = document.getElementById('delete-gps-query-history');
    this.onSelect = onSelect;
    this.getCurrentQuery = getCurrentQuery;
    this.onClearCurrent = onClearCurrent;

    if (!this.historySelect || !this.deleteButton) {
      logger.error('GPS query history controls not found in DOM');
      return;
    }

    this.historySelect.addEventListener('change', () => {
      this.deleteButton.disabled = this.historySelect.value === '';
      const selectedEntry = this.getQueryHistory().find(
        entry => String(entry.id) === this.historySelect.value
      );
      if (selectedEntry) this.onSelect?.(selectedEntry.gps_query);
    });

    this.deleteButton.addEventListener('click', () => {
      const selectedId = Number(this.historySelect.value);
      if (!Number.isInteger(selectedId)) return;

      const savedHistory = this.getQueryHistory();
      const selectedEntry = savedHistory.find(entry => entry.id === selectedId);
      const currentQuery = this.getCurrentQuery?.();
      if (selectedEntry && currentQuery?.trim() === selectedEntry.gps_query.trim()) {
        this.onClearCurrent?.();
      }

      const history = savedHistory.filter(entry => entry.id !== selectedId);
      localStorageService.setItem(GPS_QUERY_HISTORY_KEY, JSON.stringify(history));
      this.renderQueryHistory(history);
    });

    this.renderQueryHistory(this.getQueryHistory());
  },

  saveQueryToHistory(gpsQuery) {
    const queryKey = gpsQuery.trim();
    const historyByQuery = new Map();

    this.getQueryHistory().forEach(item => {
      const existingQueryKey = item.gps_query.trim();
      if (!historyByQuery.has(existingQueryKey)) {
        historyByQuery.set(existingQueryKey, item);
      }
    });

    const history = [...historyByQuery.values()];
    if (queryKey && !historyByQuery.has(queryKey)) {
      const lastId = history.reduce((maxId, item) => {
        return Number.isInteger(item?.id) ? Math.max(maxId, item.id) : maxId;
      }, 0);

      history.push({
        id: lastId + 1,
        gps_query: gpsQuery,
        createdAt: new Date().toISOString()
      });
    }

    if (history.length > GPS_QUERY_HISTORY_LIMIT) {
      history.splice(0, history.length - GPS_QUERY_HISTORY_LIMIT);
    }

    localStorageService.setItem(GPS_QUERY_HISTORY_KEY, JSON.stringify(history));
    this.renderQueryHistory(history);
  },

  getQueryHistory() {
    const storedHistory = localStorageService.getItem(GPS_QUERY_HISTORY_KEY);
    if (storedHistory === null) return [];

    try {
      const parsedHistory = JSON.parse(storedHistory);
      if (!Array.isArray(parsedHistory)) {
        throw new TypeError('GPS query history must be an array');
      }
      return parsedHistory.filter(item =>
        Number.isInteger(item?.id) && typeof item.gps_query === 'string'
      );
    } catch (error) {
      logger.error('Unable to parse GPS query history; starting a new history', error);
      return [];
    }
  },

  renderQueryHistory(history) {
    if (!this.historySelect) return;

    if (this.deleteButton) this.deleteButton.disabled = true;
    this.historySelect.replaceChildren(new Option('Select a saved query', ''));

    [...history].reverse().forEach(entry => {
      const timestamp = new Date(entry.createdAt);
      const timeLabel = Number.isNaN(timestamp.getTime())
        ? `Query ${entry.id}`
        : timestamp.toLocaleString();
      const queryLabel = entry.gps_query.replace(/\s+/g, ' ').trim();
      const truncatedQuery = queryLabel.length > 80
        ? `${queryLabel.slice(0, 77)}...`
        : queryLabel;
      const option = new Option(`#${entry.id} - ${timeLabel} - ${truncatedQuery}`, entry.id);
      option.title = entry.gps_query;
      this.historySelect.add(option);
    });
  },

  clearSelection() {
    if (!this.historySelect) return;
    this.historySelect.value = '';
    if (this.deleteButton) this.deleteButton.disabled = true;
  }
};
