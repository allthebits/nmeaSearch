/**
 * Example: Alternative GPS Search Results Implementation
 * 
 * This file demonstrates how to create an alternative implementation of the
 * GPS search results component using a different display format (e.g., cards
 * instead of a table). It provides the same public API as the original but
 * with a completely different internal implementation.
 * 
 * To use this instead of the default results display, update js/modules/gps.js:
 * 
 *   // Instead of:
 *   import { gpsSearchResults } from './gps-search-results.js';
 *   
 *   // Use:
 *   import { gpsSearchResultsCards as gpsSearchResults } from './gps-search-results-cards.js';
 * 
 * The rest of the code remains unchanged!
 */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { configService, ServiceType } from '../services/configService.js';

/**
 * Alternative GPS Search Results Implementation - Card Layout
 * 
 * This example shows results displayed as cards instead of a table.
 * It maintains the same public API as the original table-based component
 * but renders results completely differently.
 */
export const gpsSearchResultsCards = {
  currentResults: null,
  currentPage: 1,
  pageSize: 10, // Cards per page
  
  /**
   * Initialize the card-based results component
   */
  init() {
    logger.info('Initializing Card-Based GPS Search Results Component');
    this.setupPagination();
  },

  /**
   * Render search results as cards
   * API-compatible with original gpsSearchResults.render()
   */
  render(results) {
    const container = document.getElementById('gps-search-results-container');
    if (!container) return;

    if (!results || results.count < 1) {
      this.renderEmpty(container, results?.TotalRecordCount ?? results?.count ?? 0);
      return;
    }

    domUtils.setRecordCount(results.count, results.TotalRecordCount ?? results.count);

    this.currentResults = results;
    this.currentPage = 1;
    
    this.renderResultsPage(container, results.rows);
  },

  /**
   * Render empty state
   */
  renderEmpty(container, totalRecordCount = 0) {
    domUtils.setRecordCount(0, totalRecordCount);
    container.innerHTML = `
      <div class="col-12">
        <div class="alert alert-info" role="alert">
          No results found
        </div>
      </div>
    `;
  },

  /**
   * Render current page of results as cards
   */
  renderResultsPage(container, allResults) {
    const pageStart = (this.currentPage - 1) * this.pageSize;
    const pageEnd = pageStart + this.pageSize;
    const pageResults = allResults.slice(pageStart, pageEnd);

    let html = '';
    pageResults.forEach(result => {
      html += this.createResultCard(result);
    });

    container.innerHTML = html;
    this.updateCardPagination(allResults.length);
  },

  /**
   * Create HTML for a single result card
   */
  createResultCard(result) {
    const date = this.formatDate(result.nmea_date);
    const speed = result.speed_mph 
      ? Number(result.speed_mph).toFixed(2)
      : 'N/A';
    const hasTags = result.extratags && Object.keys(result.extratags).length > 0;

    return `
      <div class="col-md-6 col-lg-4 mb-3">
        <div class="card h-100">
          <div class="card-header bg-light">
            <span class="badge bg-secondary">#${result.id}</span>
            <small class="text-muted ms-2">${date} ${result.nmea_time}</small>
          </div>
          <div class="card-body">
            <div class="mb-2">
              <strong>Location</strong><br>
              <small class="text-muted">
                ${result.town || 'Unknown'}, 
                ${result.state || 'Unknown'} 
                ${result.postcode || ''}
              </small>
            </div>
            <div class="mb-2">
              <strong>Speed:</strong> ${speed} mph<br>
              <strong>Class:</strong> ${result.class || 'N/A'}<br>
              <strong>Road:</strong> ${result.road || 'N/A'}
            </div>
            <div class="mb-2">
              <small class="text-muted">
                County: ${result.county || 'N/A'}
              </small>
            </div>
            ${hasTags ? `
              <div class="mb-2">
                <button class="btn btn-sm btn-outline-secondary" 
                        data-tags='${JSON.stringify(result.extratags)}'
                        onclick="showTags(this)">
                  View Extra Tags
                </button>
              </div>
            ` : ''}
          </div>
          <div class="card-footer bg-white">
            <a href="${configService.getReverseGeocodeUrl(ServiceType.GMAPS, result.latitude, result.longitude)}"
               target="_blank" rel="noopener" class="btn btn-sm btn-primary">
              Maps
            </a>
            <a href="${configService.getReverseGeocodeUrl(ServiceType.NOMINATIM, result.latitude, result.longitude)}"
               target="_blank" rel="noopener" class="btn btn-sm btn-secondary">
              Nominatim
            </a>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * Format date (matches original implementation)
   */
  formatDate(value) {
    if (!value) return '';
    const formatted = value.replace(/-/g, (match, index) => index === 7 ? '/' : '-');
    return formatted.length <= 1 ? '' : formatted.slice(0, 10);
  },

  /**
   * Setup pagination controls
   */
  setupPagination() {
    // Pagination implemented in HTML or dynamically created
  },

  /**
   * Update pagination display
   */
  updateCardPagination(totalRows) {
    const pageCount = Math.ceil(totalRows / this.pageSize);
    const pageStatus = document.getElementById('gps-page-status');
    
    if (pageStatus) {
      const firstRow = totalRows === 0 ? 0 : (this.currentPage - 1) * this.pageSize + 1;
      const lastRow = Math.min(this.currentPage * this.pageSize, totalRows);
      pageStatus.textContent = totalRows === 0
        ? 'No results'
        : `Showing ${firstRow}-${lastRow} of ${totalRows}`;
    }

    // Enable/disable pagination buttons
    const prevBtn = document.getElementById('gps-previous-page');
    const nextBtn = document.getElementById('gps-next-page');
    
    if (prevBtn) prevBtn.disabled = this.currentPage <= 1;
    if (nextBtn) nextBtn.disabled = this.currentPage >= pageCount;
  },

  /**
   * Stub methods for API compatibility
   * These are required by the API but may not be needed in card layout
   */
  
  renderEmpty(tbody) {
    // Card implementation doesn't use tbody
  },

  getSortedResults(results) {
    return results; // Cards don't sort in this example
  },

  createResultsFragment(results) {
    // Not used in card implementation
    return document.createDocumentFragment();
  },

  createResultRow(result) {
    // Not used in card implementation
    return document.createElement('tr');
  },

  createGpsLink(title, serviceType, latitude, longitude, tooltipText) {
    // Links are created inline in createResultCard
    const link = document.createElement('a');
    link.href = configService.getReverseGeocodeUrl(serviceType, latitude, longitude);
    link.target = '_blank';
    link.textContent = title;
    return link;
  },

  createExtraTagsCell(extratags) {
    // Extra tags are handled differently in cards
    return 'FALSE';
  },

  appendResultCell(row, value) {
    // Not used in card implementation
  },

  initializePagination() {
    const pageSizeSelect = document.getElementById('gps-page-size');
    const prevBtn = document.getElementById('gps-previous-page');
    const nextBtn = document.getElementById('gps-next-page');

    if (pageSizeSelect) {
      pageSizeSelect.addEventListener('change', () => {
        this.pageSize = Number(pageSizeSelect.value);
        this.currentPage = 1;
        if (this.currentResults) {
          this.render(this.currentResults);
        }
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (this.currentPage > 1) {
          this.currentPage--;
          if (this.currentResults) {
            this.renderResultsPage(
              document.getElementById('gps-search-results-container'),
              this.currentResults.rows
            );
          }
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        const maxPage = Math.ceil(this.currentResults.rows.length / this.pageSize);
        if (this.currentPage < maxPage) {
          this.currentPage++;
          if (this.currentResults) {
            this.renderResultsPage(
              document.getElementById('gps-search-results-container'),
              this.currentResults.rows
            );
          }
        }
      });
    }
  },

  initializeTableSorting() {
    // Cards don't use table sorting in this example
  },

  updateSortHeaders(table) {
    // Not applicable to cards
  },

  compareDateTime(left, right) {
    return 0;
  },

  compareSpeed(left, right) {
    return 0;
  },

  compareText(left, right) {
    return 0;
  },

  updateTableBodyScroll(tbody) {
    // Not applicable to cards
  },

  refreshTableBodyScroll() {
    // Not applicable to cards
  },

  showExtraTagsModal(extratags) {
    const modal = document.createElement('div');
    modal.className = 'modal fade';
    modal.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">Extra Tags</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
          </div>
          <div class="modal-body">
            <pre>${JSON.stringify(extratags, null, 2)}</pre>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    new bootstrap.Modal(modal).show();
  },

  clear() {
    const container = document.getElementById('gps-search-results-container');
    if (container) {
      container.innerHTML = '';
    }
    this.currentResults = null;
    this.currentPage = 1;
  }
};

/**
 * Usage Instructions:
 * 
 * 1. To use this card-based results component, modify js/modules/gps.js:
 * 
 *    OLD:
 *    import { gpsSearchResults } from './gps-search-results.js';
 *    
 *    NEW:
 *    import { gpsSearchResultsCards as gpsSearchResults } from './gps-search-results-cards.js';
 * 
 * 2. No other changes are needed in any other module
 * 
 * 3. The search form, SQL generation, and API calls all continue to work
 *    exactly as before - only the display format changes
 * 
 * Key Differences:
 * - Results displayed as Bootstrap cards in a grid
 * - Simpler UI, better for mobile devices
 * - No table sorting in this example (but could be added)
 * - Pagination through page buttons
 * - Inline action buttons for maps/nominatim links
 * 
 * This demonstrates the power of modularity:
 * - Same component interface (gpsSearchResults)
 * - Completely different implementation
 * - Zero changes needed in other modules
 */
