/* js/modules/gps.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { apiService } from '../services/apiService.js';
import { configService, ServiceType } from '../services/configService.js';
import { gpsSearchForm as legacyGpsSearchForm } from './gps-search-form.js';
import { getGpsQueryLimit, gpsSearchFormBuilder } from './gps-search-form-builder.js';
import { gpsSearchResults } from './gps-search-results.js?v=2';
import { gpsFormCollapse } from './gps-form-collapse.js';

const GPS_SEARCH_FORM_IMPLEMENTATION = 'builder';
const gpsSearchForm = GPS_SEARCH_FORM_IMPLEMENTATION === 'legacy'
  ? legacyGpsSearchForm
  : gpsSearchFormBuilder;

/**
 * GPS Search Module
 * Orchestrates the GPS search functionality by coordinating modular
 * search form and results components. This module delegates to:
 * - gpsSearchForm: Handles all search form UI and query history
 * - gpsSearchResults: Handles all search results display and pagination
 * - gpsFormCollapse: Handles form collapse/expand functionality
 *
 * These components can be independently replaced without affecting the
 * overall functionality or the main GPS module orchestration logic.
 */
export function initGpsSearch() {
  logger.info('Initializing GPS Search Module');

  gpsSearchForm.mount(document.getElementById('gps-search-form-host'));
  populateStateDropdown('state');

  // Initialize modular components
  gpsSearchForm.init(generateSQL, handleSearch);
  gpsSearchResults.init();
  gpsFormCollapse.init();

  // Bind search button
  document.getElementById('search-button')
    .addEventListener('click', async () => {
      const activeTabId = domUtils.getActiveTabId()
      if (activeTabId == "gps-tab") {
        await handleSearch();
      } else if (activeTabId !== "feature-tab") {
        logger.error(`Search clicked, tabID is ${activeTabId} - but this is for gps-tab`);
      }
  });

}

/**
 * Handle the search operation
 * Collects configuration, calls the API service, and renders results
 * Also collapses the search form to show more results
 */
async function handleSearch() {
  document.querySelectorAll('#gps-search-results-container .gps-search-error')
    .forEach(error => error.remove());

  let sql;
  try {
    sql = gpsSearchForm.getQuery();
  } catch (error) {
    logger.error('Unable to generate GPS search SQL', error);
    showError(error.message);
    return;
  }

  // Collapse immediately so the results area has more room while the search runs.
  gpsFormCollapse.forceCollapse();
  try {
    logger.info('GPS search submission initiated');

    let sqlhost = configService.getServiceUrl(ServiceType.PGAPI)
    gpsSearchForm.saveQueryToHistory(sql);
    logger.debug('GPS Search configuration collected', { sqlhost, sql });

    const countSql = createCountQuery(sql);
    const countResults = await apiService.searchGpsDatabase(sqlhost, countSql);
    if (countResults?.error) {
      throw new Error(`GPS count query failed: ${countResults.error.text}`);
    }

    const totalRecordCount = getTotalRecordCount(countResults);
    const searchResults = await apiService.searchGpsDatabase(sqlhost, sql);
    if (searchResults?.error) {
      throw new Error(`GPS search query failed: ${searchResults.error.text}`);
    }
    if (!searchResults || !Array.isArray(searchResults.rows)) {
      throw new Error('GPS search response did not contain a rows array');
    }

    gpsSearchResults.render({
      ...searchResults,
      TotalRecordCount: totalRecordCount
    });

  } catch (error) {
    logger.error('GPS search failed', error);
    showError('GPS Search failed. Please check your connection and configuration.');
  }
}

function createCountQuery(sql) {
  const query = sql.trim().replace(/;\s*$/, '');
  const queryWithoutLimit = query.replace(
    /\s+(?:LIMIT\s+\d+(?:\s+OFFSET\s+\d+)?|OFFSET\s+\d+(?:\s+LIMIT\s+\d+)?)\s*$/i,
    ''
  );
  const selectAllPattern = /^\s*SELECT\s+\*\s+FROM\b/i;

  if (selectAllPattern.test(queryWithoutLimit)) {
    return queryWithoutLimit.replace(
      /^\s*SELECT\s+\*/i,
      'SELECT COUNT(*) AS "TotalRecordCount"'
    );
  }

  return `SELECT COUNT(*) AS "TotalRecordCount" FROM (${queryWithoutLimit}) AS gps_search_count`;
}

function getTotalRecordCount(countResults) {
  const countRow = countResults?.rows?.[0];
  const countValue = countRow?.TotalRecordCount
    ?? countRow?.totalrecordcount
    ?? countRow?.count;
  const countText = String(countValue ?? '').trim();

  if (!/^\d+$/.test(countText)) {
    throw new Error('GPS count query response did not contain a valid TotalRecordCount');
  }

  return countText;
}

/**
 * Generate SQL from form inputs
 */
function generateSQL() {
  const prefix = '';

  const dateCompare = document.getElementById("nmea_compare").value;
  const dateValue   = document.getElementById("nmea_date").value;
  const timeValue   = document.getElementById("nmea_time").value;

  const locCompare  = document.getElementById("nmea_location_compare").value;
  const stateValue  = document.getElementById("state").value;
  const townValue   = document.getElementById("town").value.trim();
  const postValue   = document.getElementById("postcode").value.trim();

  const speedCompare = document.getElementById("nmea_speed_compare").value;
  const speedValue   = document.getElementById("speed").value;

  const nothingSelected =
    !dateValue &&
    !timeValue &&
    !stateValue &&
    !townValue &&
    !postValue &&
    !speedValue;

  if (nothingSelected) {
    showGpsPopup("Please select at least one search option.");
    return;
  }

  const opMap = {
    eq: "=",
    lte: "<=",
    gte: ">="
  };

  const locOpMap = {
    eq: "=",
    like: "LIKE"
  };

  let conditions = [];

  if (dateValue) {
    conditions.push(`${prefix}nmea_date ${opMap[dateCompare]} '${dateValue}'`);
  }
  if (timeValue) {
    conditions.push(`${prefix}nmea_time ${opMap[dateCompare]} '${timeValue}'`);
  }

  if (stateValue) {
    conditions.push(`${prefix}state ${locOpMap[locCompare]} '${stateValue}'`);
  }

  if (townValue !== "") {
    const townSQL = locCompare === "like"
      ? `${prefix}town LIKE '%${townValue}%'`
      : `${prefix}town = '${townValue}'`;
    conditions.push(townSQL);
  }

  if (postValue !== "") {
    conditions.push(`${prefix}postcode ${locOpMap[locCompare]} '${postValue}'`);
  }

  if (speedValue !== "") {
    conditions.push(`${prefix}speed_mph ${opMap[speedCompare]} ${speedValue}`);
  }

  let sql = "SELECT * FROM nmea_enriched_view ";
  if (conditions.length > 0) {
    sql += "\nWHERE " + conditions.join("  AND ");
  }
  const limit = getGpsQueryLimit();
  if (limit !== -1) sql += ` LIMIT ${limit}`;

  gpsSearchForm.setQuery(sql);
}

/**
 * Show GPS-specific popup/modal
 */
function showGpsPopup(message) {
  const modalDiv = document.createElement("div");
  modalDiv.className = "modal fade";
  modalDiv.id = "gpsDynamicModal";
  modalDiv.tabIndex = -1;
  modalDiv.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title">GPS Query</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body">${message}</div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-bs-dismiss="modal">OK</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modalDiv);

  const modal = new bootstrap.Modal(modalDiv);
  modal.show();

  modalDiv.addEventListener("hidden.bs.modal", () => modalDiv.remove());
}

/**
 * Show error message
 */
function showError(message) {
  const container = document.getElementById('gps-search-results-container');
  if (container) {
    const errorColumn = document.createElement('div');
    errorColumn.className = 'col-12 gps-search-error';

    const alert = document.createElement('div');
    alert.className = 'alert alert-danger mt-3';
    alert.setAttribute('role', 'alert');
    alert.textContent = message;

    errorColumn.appendChild(alert);
    container.prepend(errorColumn);
  }
}

/**
 * Populates the state dropdown with US state options
 * The full state name is used as the value, and the abbreviation as the display text
 */
function populateStateDropdown(selectId) {
  const states = [
    { abbr: 'FL', name: 'Florida' },
    { abbr: 'GA', name: 'Georgia' },
    { abbr: 'SC', name: 'South Carolina' },
    { abbr: 'NC', name: 'North Carolina' },
    { abbr: 'VA', name: 'Virginia' },
    { abbr: 'DE', name: 'Delaware' },
    { abbr: 'DC', name: 'District of Columbia' },
    { abbr: 'MD', name: 'Maryland' },
    { abbr: 'NJ', name: 'New Jersey' },
    { abbr: 'NY', name: 'New York' },
    { abbr: 'CT', name: 'Connecticut' },
    { abbr: 'MA', name: 'Massachusetts' },
    { abbr: 'NH', name: 'New Hampshire' },
    { abbr: 'ME', name: 'Maine' },
    { abbr: 'PA', name: 'Pennsylvania' },
    { abbr: 'RI', name: 'Rhode Island' }
  ];

  const selectElement = document.getElementById(selectId);

  if (!selectElement) {
    console.error(`Element with ID "${selectId}" not found.`);
    return;
  }

  selectElement.innerHTML = '<option value="">Select</option>';

  states.forEach(state => {
    const option = document.createElement('option');
    option.value = state.name;
    option.textContent = state.abbr;
    selectElement.appendChild(option);
  });
}
