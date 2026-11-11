/* js/modules/gps-search-results.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { configService, ServiceType } from '../services/configService.js';
import { bootstrap } from '../utils/bootstrap-helper.js';

const GPS_SORTABLE_COLUMNS = new Set(['date', 'time', 'speed', 'class', 'road', 'county']);
const GPS_PAGE_SIZES = new Set([100, 500, 1000, 1500]);

/**
 * GPS Search Results Module
 * Handles all search results display, sorting, pagination, and interactions
 * Can be replaced with alternative implementations without affecting the main module
 */
export const gpsSearchResults = {
  currentResults: null,
  currentPage: 1,
  sortConfig: { column: null, direction: 1 },

  /**
   * Initialize the search results component
   */
  init() {
    logger.info('Initializing GPS Search Results Component');
    this.initializePagination();
    this.initializeTableSorting();
    window.addEventListener('resize', () => this.refreshTableBodyScroll());
  },

  /**
   * Render search results
   * @param {Object} results - Search results object with count and rows properties
   */
  render(results) {
    const table = document.getElementById('gps-search-table');
    if (!table) return;

    const tbody = table.querySelector('tbody');
    if (!tbody) return;

    if (!results || results.count < 1) {
      this.currentPage = 1;
      this.renderEmpty(tbody, results?.TotalRecordCount ?? results?.count ?? 0);
      this.updatePagination(0);
      return;
    }

    domUtils.setRecordCount(results.count, results.TotalRecordCount ?? results.count);

    this.currentResults = results;
    const sortedResults = this.getSortedResults(results.rows);
    const pageSize = this.getPageSize();
    const pageCount = Math.max(1, Math.ceil(sortedResults.length / pageSize));
    this.currentPage = Math.min(this.currentPage, pageCount);
    const pageStart = (this.currentPage - 1) * pageSize;
    const pageResults = sortedResults.slice(pageStart, pageStart + pageSize);

    const fragment = this.createResultsFragment(pageResults);
    tbody.replaceChildren(fragment);
    this.updateTableBodyScroll(tbody);
    this.updatePagination(sortedResults.length);
    logger.info(`Rendered ${results.count} results from DB Query`);
  },

  /**
   * Render empty results state
   * @param {HTMLTableSectionElement} tbody - Table body element
   */
  renderEmpty(tbody, totalRecordCount = 0) {
    domUtils.setRecordCount(0, totalRecordCount);

    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 16;
    cell.textContent = 'No results found';
    row.appendChild(cell);

    tbody.replaceChildren(row);
    this.updateTableBodyScroll(tbody);
  },

  /**
   * Get sorted results based on current sort configuration
   * @param {Array} results - Array of result rows
   * @returns {Array} Sorted results
   */
  getSortedResults(results) {
    const rows = [...results];
    if (!this.sortConfig.column) return rows;

    rows.sort((left, right) => {
      const comparison = this.sortConfig.column === 'datetime'
        ? this.compareDateTime(left, right)
        : this.sortConfig.column === 'speed'
          ? this.compareSpeed(left, right)
          : this.compareText(left[this.sortConfig.column], right[this.sortConfig.column]);
      return comparison * this.sortConfig.direction;
    });

    return rows;
  },

  /**
   * Create a DOM fragment of result rows
   * @param {Array} results - Array of result rows
   * @returns {DocumentFragment} Fragment containing result rows
   */
  createResultsFragment(results) {
    const fragment = document.createDocumentFragment();
    results.forEach(result => fragment.appendChild(this.createResultRow(result)));
    return fragment;
  },

  /**
   * Create a table row for a single result
   * @param {Object} result - Single result row
   * @returns {HTMLTableRowElement} Table row element
   */
  createResultRow(result) {
    const row = document.createElement('tr');
    const date = this.formatDate(result.nmea_date);
    const speed = result.speed_mph != null ? String(Number(result.speed_mph).toFixed(2)) : '';
    const cells = [
      result.id,
      date,
      result.nmea_time,
      this.createExtraTagsCell(result.extratags),
      this.createGpsLink(
        'LocalNom',
        ServiceType.NOMINATIM,
        result.latitude,
        result.longitude,
        'Reverse geocode using local Nominatim instance'
      ),
      this.createGpsLink(
        'Geofabrik',
        ServiceType.GEOFABRIK,
        result.latitude,
        result.longitude,
        'Reverse geocode using Geofabrik'
      ),
      this.createGpsLink(
        'GMaps',
        ServiceType.GMAPS,
        result.latitude,
        result.longitude,
        'Open in Google Maps'
      ),
      speed,
      result.elevation_feet,
      result.class,
      result.road,
      result.town,
      result.state,
      result.county,
      result.postcode,
      result.full_path
    ];

    cells.forEach(value => this.appendResultCell(row, value));
    return row;
  },

  /**
   * Format date string
   * @param {string} value - Date value to format
   * @returns {string} Formatted date string
   */
  formatDate(value) {
    const formattedDate = value != null
      ? value.replace(/-/g, (match, index) => index === 7 ? '/' : '-')
      : '';
    return formattedDate.length <= 1 ? '' : formattedDate.slice(0, 10);
  },

  /**
   * Create a link element for GPS data
   * @param {string} title - Link text
   * @param {ServiceType} serviceType - Type of geocoding service
   * @param {number} latitude - Latitude coordinate
   * @param {number} longitude - Longitude coordinate
   * @param {string} tooltipText - Tooltip text
   * @returns {HTMLAnchorElement} Link element
   */
  createGpsLink(title, serviceType, latitude, longitude, tooltipText) {
    const link = document.createElement('a');
    link.href = configService.getReverseGeocodeUrl(serviceType, latitude, longitude);
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = title;
    link.dataset.bsToggle = 'tooltip';
    link.dataset.bsPlacement = 'top';
    link.title = tooltipText;
    bootstrap.Tooltip.getOrCreateInstance(link);
    return link;
  },

  /**
   * Create a cell for extra tags data
   * @param {Object} extratags - Extra tags object
   * @returns {string|HTMLAnchorElement} Cell content
   */
  createExtraTagsCell(extratags) {
    if (!extratags || Object.keys(extratags).length === 0) return 'FALSE';

    const link = document.createElement('a');
    link.href = '#';
    link.textContent = 'TRUE';
    link.style.cursor = 'pointer';
    link.addEventListener('click', event => {
      event.preventDefault();
      this.showExtraTagsModal(extratags);
    });
    return link;
  },

  /**
   * Append a cell to a table row
   * @param {HTMLTableRowElement} row - Table row
   * @param {*} value - Cell value (string, HTMLElement, etc.)
   */
  appendResultCell(row, value) {
    const cell = document.createElement('td');
    if (value instanceof HTMLElement) {
      cell.appendChild(value);
      if (value.textContent.trim() === 'TRUE') {
        cell.classList.add('has-extra');
      }
    } else {
      cell.textContent = value ?? '';
    }
    row.appendChild(cell);
  },

  /**
   * Show modal with extra tags data
   * @param {Object} extratags - Extra tags object
   */
  showExtraTagsModal(extratags) {
    const modalEl = document.getElementById('extraTagsModal');
    const contentEl = document.getElementById('extraTagsContent');
    
    if (!modalEl || !contentEl) {
      logger.error('Extra tags modal elements not found');
      return;
    }

    contentEl.textContent = JSON.stringify(extratags, null, 2);
    const modal = new bootstrap.Modal(modalEl);
    modal.show();
  },

  /**
   * Initialize pagination controls
   */
  initializePagination() {
    const pageSizeSelect = document.getElementById('gps-page-size');
    const previousButton = document.getElementById('gps-previous-page');
    const nextButton = document.getElementById('gps-next-page');

    if (!pageSizeSelect || !previousButton || !nextButton) {
      logger.error('GPS pagination controls not found in DOM');
      return;
    }

    pageSizeSelect.addEventListener('change', () => {
      const selectedSize = Number(pageSizeSelect.value);
      if (!GPS_PAGE_SIZES.has(selectedSize)) {
        logger.error(`Unsupported GPS results page size: ${pageSizeSelect.value}`);
        return;
      }

      this.currentPage = 1;
      if (this.currentResults) this.render(this.currentResults);
    });

    previousButton.addEventListener('click', () => {
      if (this.currentPage <= 1) return;
      this.currentPage -= 1;
      if (this.currentResults) this.render(this.currentResults);
    });

    nextButton.addEventListener('click', () => {
      if (!this.currentResults) return;
      const pageCount = Math.ceil(this.currentResults.rows.length / this.getPageSize());
      if (this.currentPage >= pageCount) return;
      this.currentPage += 1;
      this.render(this.currentResults);
    });
  },

  /**
   * Get the current page size
   * @returns {number} Current page size
   */
  getPageSize() {
    const pageSize = Number(document.getElementById('gps-page-size')?.value);
    return GPS_PAGE_SIZES.has(pageSize) ? pageSize : 100;
  },

  /**
   * Update pagination display
   * @param {number} totalRows - Total number of result rows
   */
  updatePagination(totalRows) {
    const pageSize = this.getPageSize();
    const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
    const pageStatus = document.getElementById('gps-page-status');
    const previousButton = document.getElementById('gps-previous-page');
    const nextButton = document.getElementById('gps-next-page');

    if (!pageStatus || !previousButton || !nextButton) return;

    const firstRow = totalRows === 0 ? 0 : (this.currentPage - 1) * pageSize + 1;
    const lastRow = Math.min(this.currentPage * pageSize, totalRows);
    pageStatus.textContent = totalRows === 0
      ? 'No results'
      : `Showing ${firstRow}-${lastRow} of ${totalRows}`;
    previousButton.disabled = this.currentPage <= 1;
    nextButton.disabled = this.currentPage >= pageCount;
  },

  /**
   * Initialize table column sorting
   */
  initializeTableSorting() {
    const table = document.getElementById('gps-search-table');
    if (!table) return;

    table.querySelectorAll('thead th[data-sort]').forEach(header => {
      const column = header.dataset.sort.toLowerCase();
      if (!GPS_SORTABLE_COLUMNS.has(column)) return;

      const sortColumn = column === 'date' || column === 'time' ? 'datetime' : column;
      header.tabIndex = 0;
      header.setAttribute('aria-label', `Sort by ${header.textContent.trim()}`);

      const sort = () => {
        this.sortConfig = {
          column: sortColumn,
          direction: this.sortConfig.column === sortColumn ? -this.sortConfig.direction : 1
        };
        this.currentPage = 1;
        this.updateSortHeaders(table);
        if (this.currentResults) this.render(this.currentResults);
      };

      header.addEventListener('click', sort);
      header.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        sort();
      });
    });
  },

  /**
   * Update sort indicators on table headers
   * @param {HTMLTableElement} table - Table element
   */
  updateSortHeaders(table) {
    table.querySelectorAll('thead th[data-sort]').forEach(header => {
      const column = header.dataset.sort.toLowerCase();
      const sortColumn = column === 'date' || column === 'time' ? 'datetime' : column;
      if (!GPS_SORTABLE_COLUMNS.has(column) || sortColumn !== this.sortConfig.column) {
        header.removeAttribute('aria-sort');
        return;
      }

      header.setAttribute('aria-sort', this.sortConfig.direction === 1 ? 'ascending' : 'descending');
    });
  },

  /**
   * Compare two datetime values
   * @param {Object} left - Left result row
   * @param {Object} right - Right result row
   * @returns {number} Comparison result
   */
  compareDateTime(left, right) {
    const leftDateTime = `${left.nmea_date ?? ''} ${left.nmea_time ?? ''}`;
    const rightDateTime = `${right.nmea_date ?? ''} ${right.nmea_time ?? ''}`;
    return this.compareText(leftDateTime, rightDateTime);
  },

  /**
   * Compare two speed values
   * @param {Object} left - Left result row
   * @param {Object} right - Right result row
   * @returns {number} Comparison result
   */
  compareSpeed(left, right) {
    const leftSpeed = Number(left.speed_mph);
    const rightSpeed = Number(right.speed_mph);
    const leftHasSpeed = left.speed_mph !== null && left.speed_mph !== '' && Number.isFinite(leftSpeed);
    const rightHasSpeed = right.speed_mph !== null && right.speed_mph !== '' && Number.isFinite(rightSpeed);

    if (!leftHasSpeed || !rightHasSpeed) {
      return leftHasSpeed === rightHasSpeed ? 0 : leftHasSpeed ? -1 : 1;
    }

    return leftSpeed - rightSpeed;
  },

  /**
   * Compare two text values
   * @param {*} left - Left value
   * @param {*} right - Right value
   * @returns {number} Comparison result
   */
  compareText(left, right) {
    return String(left ?? '').localeCompare(String(right ?? ''), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  },

  /**
   * Update table body scroll indicator
   * @param {HTMLTableSectionElement} tbody - Table body element
   */
  updateTableBodyScroll(tbody) {
    tbody.classList.toggle('has-overflow', tbody.scrollHeight > tbody.clientHeight);
  },

  /**
   * Refresh table body scroll status
   */
  refreshTableBodyScroll() {
    const tbody = document.querySelector('#gps-search-table tbody');
    if (tbody) this.updateTableBodyScroll(tbody);
  },

  /**
   * Clear all results
   */
  clear() {
    const table = document.getElementById('gps-search-table');
    if (table) {
      const tbody = table.querySelector('tbody');
      if (tbody) {
        this.renderEmpty(tbody);
      }
    }
    this.currentResults = null;
    this.currentPage = 1;
    this.sortConfig = { column: null, direction: 1 };
  }
};
