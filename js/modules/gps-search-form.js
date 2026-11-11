/* js/modules/gps-search-form.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { localStorageService } from '../services/localStorageService.js';
import { gpsQueryHistory } from './gps-query-history.js';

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
    document.getElementById('gps-clear-all-button')
      ?.addEventListener('click', () => this.clear());
  },

  mount(host) {
    const template = document.getElementById('gps-legacy-form-template');
    if (!host || !template) {
      throw new Error('Legacy GPS search form template or host was not found');
    }
    host.replaceChildren(template.content.cloneNode(true));
  },

  /**
   * Bind form inputs to local storage for persistence
   */
  bindFormInputs() {
    localStorageService.bindInputs('gps', ['gps-query-limit']);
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
    gpsQueryHistory.init({
      onSelect: query => this.setQuery(query),
      getCurrentQuery: () => this.getQuery(),
      onClearCurrent: () => this.setQuery('')
    });
  },

  /**
   * Save a query to history
   * @param {string} gpsQuery - The GPS query to save
   */
  saveQueryToHistory(gpsQuery) {
    gpsQueryHistory.saveQueryToHistory(gpsQuery);
  },

  /**
   * Get query history from local storage
   * @returns {Array} Array of query history items
   */
  getQueryHistory() {
    return gpsQueryHistory.getQueryHistory();
  },

  /**
   * Render the query history dropdown
   * @param {Array} history - Array of query history items
   */
  renderQueryHistory(history) {
    gpsQueryHistory.renderQueryHistory(history);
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
      document.getElementById('gps-query-limit').value = '2000';
      localStorageService.removeItem('gps.gps-query-limit');
      [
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
      ].forEach(id => localStorageService.removeItem(`gps.${id}`));
    }
    gpsQueryHistory.clearSelection();
  }
};
