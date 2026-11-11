/* js/modules/gps-search-form.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { localStorageService } from '../services/localStorageService.js';

const GPS_QUERY_HISTORY_KEY = 'gps.queryHistory';
const GPS_QUERY_HISTORY_LIMIT = 50;

/**
 * GPS Search Form Module
 * Handles all search form UI interactions and query history management
 * Can be replaced with alternative implementations without affecting the main module
 */
export const gpsSearchForm = {
  /**
   * Initialize the search form component
   * @param {Function} onGenerateSQL - Callback when Generate SQL is clicked
   * @param {Function} onSearch - Callback when Search is submitted
   */
  init(onGenerateSQL, onSearch) {
    logger.info('Initializing GPS Search Form Component');
    
    this.onGenerateSQL = onGenerateSQL;
    this.onSearch = onSearch;

    const gpsSqlButton = document.getElementById('gps-sql-button');
    if (gpsSqlButton) {
      gpsSqlButton.addEventListener('click', () => this.onGenerateSQL?.());
    }

    this.initializeQueryHistory();
    this.bindFormInputs();
  },

  /**
   * Bind form inputs to local storage for persistence
   */
  bindFormInputs() {
    localStorageService.bindInputs('gps', [
      'nmea_compare',
      'nmea_date',
      'nmea_time',
      'nmea_location_compare',
      'state',
      'town',
      'postcode',
      'nmea_speed_compare',
      'speed',
      'gps_query'
    ]);
  },

  /**
   * Initialize query history dropdown and controls
   */
  initializeQueryHistory() {
    const historySelect = document.getElementById('gps-query-history');
    const queryInput = document.getElementById('gps_query');
    const deleteButton = document.getElementById('delete-gps-query-history');

    if (!historySelect || !queryInput || !deleteButton) {
      logger.error('GPS query history controls not found in DOM');
      return;
    }

    historySelect.addEventListener('change', () => {
      deleteButton.disabled = historySelect.value === '';
      const selectedEntry = this.getQueryHistory().find(
        entry => String(entry.id) === historySelect.value
      );
      if (!selectedEntry) return;

      queryInput.value = selectedEntry.gps_query;
      queryInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    deleteButton.addEventListener('click', () => {
      const selectedId = Number(historySelect.value);
      if (!Number.isInteger(selectedId)) return;

      const savedHistory = this.getQueryHistory();
      const selectedEntry = savedHistory.find(entry => entry.id === selectedId);
      if (selectedEntry && queryInput.value.trim() === selectedEntry.gps_query.trim()) {
        queryInput.value = '';
        queryInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      const history = savedHistory.filter(entry => entry.id !== selectedId);
      localStorageService.setItem(GPS_QUERY_HISTORY_KEY, JSON.stringify(history));
      this.renderQueryHistory(history);
    });

    this.renderQueryHistory(this.getQueryHistory());
  },

  /**
   * Save a query to history
   * @param {string} gpsQuery - The GPS query to save
   */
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
    const queryAlreadySaved = historyByQuery.has(queryKey);

    if (queryKey && !queryAlreadySaved) {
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

  /**
   * Get query history from local storage
   * @returns {Array} Array of query history items
   */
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

  /**
   * Render the query history dropdown
   * @param {Array} history - Array of query history items
   */
  renderQueryHistory(history) {
    const historySelect = document.getElementById('gps-query-history');
    if (!historySelect) return;

    const deleteButton = document.getElementById('delete-gps-query-history');
    if (deleteButton) deleteButton.disabled = true;
    
    historySelect.replaceChildren(new Option('Select a saved query', ''));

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
      historySelect.add(option);
    });
  },

  /**
   * Get the current query value from the form
   * @returns {string} The GPS query text
   */
  getQuery() {
    return domUtils.getValue('gps_query');
  },

  /**
   * Set the query value in the form
   * @param {string} query - The GPS query text to set
   */
  setQuery(query) {
    const queryInput = document.getElementById('gps_query');
    if (queryInput) {
      queryInput.value = query;
      queryInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  },

  /**
   * Get form field values
   * @returns {Object} Object containing form field values
   */
  getFormValues() {
    return {
      nmea_compare: domUtils.getValue('nmea_compare'),
      nmea_date: domUtils.getValue('nmea_date'),
      nmea_time: domUtils.getValue('nmea_time'),
      nmea_location_compare: domUtils.getValue('nmea_location_compare'),
      state: domUtils.getValue('state'),
      town: domUtils.getValue('town'),
      postcode: domUtils.getValue('postcode'),
      nmea_speed_compare: domUtils.getValue('nmea_speed_compare'),
      speed: domUtils.getValue('speed'),
      gps_query: domUtils.getValue('gps_query')
    };
  },

  /**
   * Clear the form
   */
  clear() {
    const form = document.getElementById('nmea-search-form');
    if (form) {
      form.reset();
      localStorageService.bindInputs('gps', [
        'nmea_compare',
        'nmea_date',
        'nmea_time',
        'nmea_location_compare',
        'state',
        'town',
        'postcode',
        'nmea_speed_compare',
        'speed',
        'gps_query'
      ]);
    }
  }
};
