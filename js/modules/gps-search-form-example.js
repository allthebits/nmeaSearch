/**
 * Example: Alternative GPS Search Form Implementation
 * 
 * This file demonstrates how to create an alternative implementation of the
 * GPS search form component that provides the same public API but with
 * different internal implementation (e.g., using a different UI library,
 * API, or storage mechanism).
 * 
 * To use this instead of the default form, update js/modules/gps.js:
 * 
 *   // Instead of:
 *   import { gpsSearchForm } from './gps-search-form.js';
 *   
 *   // Use:
 *   import { gpsSearchFormAlternative as gpsSearchForm } from './gps-search-form-alternative.js';
 * 
 * The rest of the code remains unchanged!
 */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';

/**
 * Alternative GPS Search Form Implementation
 * This example shows a simplified version focusing on the core API
 */
export const gpsSearchFormAlternative = {
  // Internal state (not exposed to other modules)
  queryHistoryStorage: 'gps.queryHistory.alternative',
  maxHistoryItems: 50,

  /**
   * Initialize the alternative form implementation
   */
  init(onGenerateSQL, onSearch) {
    logger.info('Initializing Alternative GPS Search Form');
    
    this.onGenerateSQL = onGenerateSQL;
    this.onSearch = onSearch;

    // Example: You could bind to different UI elements or use a different approach
    const gpsSqlButton = document.getElementById('gps-sql-button');
    if (gpsSqlButton) {
      gpsSqlButton.addEventListener('click', () => this.onGenerateSQL?.());
    }

    this.initializeQueryHistory();
  },

  /**
   * Get the current query value
   */
  getQuery() {
    const queryInput = document.getElementById('gps_query');
    return queryInput ? queryInput.value : '';
  },

  /**
   * Set the query value
   */
  setQuery(query) {
    const queryInput = document.getElementById('gps_query');
    if (queryInput) {
      queryInput.value = query;
      queryInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  },

  /**
   * Get form field values as an object
   */
  getFormValues() {
    return {
      nmea_compare: this.getFieldValue('nmea_compare'),
      nmea_date: this.getFieldValue('nmea_date'),
      nmea_time: this.getFieldValue('nmea_time'),
      nmea_location_compare: this.getFieldValue('nmea_location_compare'),
      state: this.getFieldValue('state'),
      town: this.getFieldValue('town'),
      postcode: this.getFieldValue('postcode'),
      nmea_speed_compare: this.getFieldValue('nmea_speed_compare'),
      speed: this.getFieldValue('speed'),
      gps_query: this.getQuery()
    };
  },

  /**
   * Get a single field value
   */
  getFieldValue(fieldId) {
    const element = document.getElementById(fieldId);
    return element ? element.value : '';
  },

  /**
   * Save a query to history
   */
  saveQueryToHistory(query) {
    if (!query.trim()) return;

    const history = this.getQueryHistory();
    
    // Remove duplicates (keep most recent)
    const filtered = history.filter(item => item.gps_query.trim() !== query.trim());
    
    // Add new query
    const newId = filtered.length > 0 
      ? Math.max(...filtered.map(h => h.id)) + 1 
      : 1;
    
    filtered.push({
      id: newId,
      gps_query: query,
      createdAt: new Date().toISOString()
    });

    // Limit history size
    if (filtered.length > this.maxHistoryItems) {
      filtered.shift(); // Remove oldest
    }

    localStorage.setItem(this.queryHistoryStorage, JSON.stringify(filtered));
    this.renderQueryHistory(filtered);
  },

  /**
   * Get query history from storage
   */
  getQueryHistory() {
    try {
      const stored = localStorage.getItem(this.queryHistoryStorage);
      const history = stored ? JSON.parse(stored) : [];
      return Array.isArray(history) ? history : [];
    } catch (error) {
      logger.error('Failed to parse query history', error);
      return [];
    }
  },

  /**
   * Render query history in the dropdown
   */
  renderQueryHistory(history) {
    const select = document.getElementById('gps-query-history');
    if (!select) return;

    const deleteBtn = document.getElementById('delete-gps-query-history');
    if (deleteBtn) deleteBtn.disabled = true;

    // Clear and rebuild
    select.innerHTML = '<option value="">Select a saved query</option>';

    [...history].reverse().forEach(entry => {
      const date = new Date(entry.createdAt);
      const dateStr = date.toLocaleString();
      const queryPreview = entry.gps_query
        .replace(/\s+/g, ' ')
        .substring(0, 60);
      
      const option = document.createElement('option');
      option.value = entry.id;
      option.textContent = `#${entry.id} - ${dateStr}`;
      option.title = entry.gps_query;
      select.appendChild(option);
    });

    // Re-attach event listeners
    this.attachHistoryListeners();
  },

  /**
   * Initialize query history UI interactions
   */
  initializeQueryHistory() {
    this.renderQueryHistory(this.getQueryHistory());
    this.attachHistoryListeners();
  },

  /**
   * Attach event listeners to history controls
   */
  attachHistoryListeners() {
    const select = document.getElementById('gps-query-history');
    const deleteBtn = document.getElementById('delete-gps-query-history');

    if (!select || !deleteBtn) return;

    select.addEventListener('change', () => {
      deleteBtn.disabled = select.value === '';
      
      if (select.value) {
        const history = this.getQueryHistory();
        const selected = history.find(h => String(h.id) === select.value);
        if (selected) {
          this.setQuery(selected.gps_query);
        }
      }
    });

    deleteBtn.addEventListener('click', () => {
      const selectedId = Number(select.value);
      const history = this.getQueryHistory().filter(h => h.id !== selectedId);
      localStorage.setItem(this.queryHistoryStorage, JSON.stringify(history));
      this.renderQueryHistory(history);
    });
  },

  /**
   * Bind form inputs to storage (alternative implementation)
   */
  bindFormInputs() {
    // This alternative could use a different storage mechanism
    // or different fields. The important part is that the
    // external API remains the same.
    logger.info('Alternative: Form inputs binding initialized');
  },

  /**
   * Clear the form
   */
  clear() {
    const form = document.getElementById('nmea-search-form');
    if (form) {
      form.reset();
    }
  }
};

/**
 * Usage Instructions:
 * 
 * 1. To use this alternative form implementation, modify js/modules/gps.js:
 * 
 *    OLD:
 *    import { gpsSearchForm } from './gps-search-form.js';
 *    
 *    NEW:
 *    import { gpsSearchFormAlternative as gpsSearchForm } from './gps-search-form-alternative.js';
 * 
 * 2. No other changes are needed - the rest of the code works identically
 * 
 * 3. This demonstrates that as long as the public API is implemented,
 *    the internal implementation details can be completely different
 * 
 * Key Points:
 * - Same public methods as original
 * - Can use different storage (localStorage instead of localStorageService)
 * - Can use different UI patterns internally
 * - External code doesn't need to change
 */
