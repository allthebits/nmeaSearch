/* js/modules/gps.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { localStorageService } from '../services/localStorageService.js';
import { apiService } from '../services/apiService.js';
import { configService, ServiceType } from '../services/configService.js';

const GPS_QUERY_HISTORY_KEY = 'gps.queryHistory';
const GPS_QUERY_HISTORY_LIMIT = 50;
const GPS_SORTABLE_COLUMNS = new Set(['date', 'time', 'speed', 'class', 'road', 'county']);
const GPS_PAGE_SIZES = new Set([100, 500, 1000, 1500]);

let currentGpsResults = null;
let gpsSort = { column: null, direction: 1 };
let gpsCurrentPage = 1;

/**
 * Module for handling GPS Search functionality (Tab 2).
 * Placeholder for future implementation.
 */
export function initGpsSearch() {
  logger.info('Initializing GPS Search Module');
  const gpsSqlButton = document.getElementById("gps-sql-button")
  gpsSqlButton.addEventListener("click",generateSQL);

  document.getElementById('search-button')
    .addEventListener('click', async () => {
      const activeTabId = domUtils.getActiveTabId()
      if (activeTabId == "gps-tab") {
        await handleSearch();
      } else {
        logger.error(`Search clicked, tabID is ${activeTabId} - but this is for gps-tab`);
      }
  });

  initializeGpsTableSorting();
  initializeGpsPagination();
  window.addEventListener('resize', refreshTableBodyScroll);
  populateStateDropdown('state');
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
  initializeGpsQueryHistory();
}

async function handleSearch() {
  try {
    logger.info('GPS search submission initiated');

    // 1. Collect Configuration

    let sqlhost = configService.getServiceUrl(ServiceType.PGAPI)
    let sql = domUtils.getValue('gps_query')

    saveGpsQueryHistory(sql);
    logger.debug('GPS Search configuration collected', { sqlhost, sql });

    // 3. Call Service
    const results = await apiService.searchGpsDatabase(sqlhost, sql);

    // 4. Render Results
    currentGpsResults = results;
    gpsCurrentPage = 1;
    renderResults(results);

  } catch (error) {
    logger.error('GPS search failed', error);
    showError('GPS Search failed. Please check your connection and configuration.');
  }
}

function saveGpsQueryHistory(gpsQuery) {
  const queryKey = gpsQuery.trim();
  const historyByQuery = new Map();

  getGpsQueryHistory().forEach(item => {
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
  renderGpsQueryHistory(history);
}

function getGpsQueryHistory() {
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
}

function initializeGpsQueryHistory() {
  const historySelect = document.getElementById('gps-query-history');
  const queryInput = document.getElementById('gps_query');
  const deleteButton = document.getElementById('delete-gps-query-history');
  if (!historySelect || !queryInput || !deleteButton) {
    logger.error('GPS query history controls not found in DOM');
    return;
  }

  historySelect.addEventListener('change', () => {
    deleteButton.disabled = historySelect.value === '';
    const selectedEntry = getGpsQueryHistory().find(
      entry => String(entry.id) === historySelect.value
    );
    if (!selectedEntry) return;

    queryInput.value = selectedEntry.gps_query;
    queryInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  deleteButton.addEventListener('click', () => {
    const selectedId = Number(historySelect.value);
    if (!Number.isInteger(selectedId)) return;

    const savedHistory = getGpsQueryHistory();
    const selectedEntry = savedHistory.find(entry => entry.id === selectedId);
    if (selectedEntry && queryInput.value.trim() === selectedEntry.gps_query.trim()) {
      queryInput.value = '';
      queryInput.dispatchEvent(new Event('input', { bubbles: true }));
    }

    const history = savedHistory.filter(entry => entry.id !== selectedId);
    localStorageService.setItem(GPS_QUERY_HISTORY_KEY, JSON.stringify(history));
    renderGpsQueryHistory(history);
  });

  renderGpsQueryHistory(getGpsQueryHistory());
}

function renderGpsQueryHistory(history) {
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
}

function renderResults(results) {
  const table = document.getElementById('gps-search-table');
  if (!table) return;

  const tbody = table.querySelector('tbody');
  if (!tbody) return;

  if (!results || results.count < 1) {
    gpsCurrentPage = 1;
    renderEmptyResults(tbody);
    updateGpsPagination(0);
    return;
  }

  domUtils.setText('stat-records-count', '' + results.count);

  const sortedResults = getSortedResults(results.rows);
  const pageSize = getGpsPageSize();
  const pageCount = Math.max(1, Math.ceil(sortedResults.length / pageSize));
  gpsCurrentPage = Math.min(gpsCurrentPage, pageCount);
  const pageStart = (gpsCurrentPage - 1) * pageSize;
  const pageResults = sortedResults.slice(pageStart, pageStart + pageSize);

  const fragment = createResultsFragment(pageResults);
  tbody.replaceChildren(fragment);
  updateTableBodyScroll(tbody);
  updateGpsPagination(sortedResults.length);
  logger.info(`Rendered ${results.length} results from DB Query`);
}

function renderEmptyResults(tbody) {
  domUtils.setText('stat-records-count', '0');

  const row = document.createElement('tr');
  const cell = document.createElement('td');
  cell.colSpan = 15;
  cell.textContent = 'No results found';
  row.appendChild(cell);

  tbody.replaceChildren(row);
  updateTableBodyScroll(tbody);
}

function getSortedResults(results) {
  const rows = [...results];
  if (!gpsSort.column) return rows;

  rows.sort((left, right) => {
    const comparison = gpsSort.column === 'datetime'
      ? compareDateTime(left, right)
      : gpsSort.column === 'speed'
        ? compareSpeed(left, right)
        : compareText(left[gpsSort.column], right[gpsSort.column]);
    return comparison * gpsSort.direction;
  });

  return rows;
}

function createResultsFragment(results) {
  const fragment = document.createDocumentFragment();
  results.forEach(result => fragment.appendChild(createResultRow(result)));
  return fragment;
}

function createResultRow(result) {
  const row = document.createElement('tr');
  const date = formatGpsDate(result.nmea_date);
  const speed = result.speed_mph != null ? String(Number(result.speed_mph).toFixed(2)) : '';
  const cells = [
    result.id,
    date,
    result.nmea_time,
    createExtraTagsCell(result.extratags),
    createGpsLink(
      'LocalNom',
      ServiceType.NOMINATIM,
      result.latitude,
      result.longitude,
      'Reverse geocode using local Nominatim instance'
    ),
    createGpsLink(
      'Geofabrik',
      ServiceType.GEOFABRIK,
      result.latitude,
      result.longitude,
      'Reverse geocode using Geofabrik'
    ),
    createGpsLink(
      'GMaps',
      ServiceType.GMAPS,
      result.latitude,
      result.longitude,
      'Open in Google Maps'
    ),
    speed,
    result.class,
    result.road,
    result.town,
    result.state,
    result.county,
    result.postcode,
    result.full_path
  ];

  cells.forEach(value => appendResultCell(row, value));
  return row;
}

function formatGpsDate(value) {
  const formattedDate = value != null
    ? value.replace(/-/g, (match, index) => index === 7 ? '/' : '-')
    : '';
  return formattedDate.length <= 1 ? '' : formattedDate.slice(0, 10);
}

function createGpsLink(title, serviceType, latitude, longitude, tooltipText) {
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
}

function createExtraTagsCell(extratags) {
  if (!extratags || Object.keys(extratags).length === 0) return 'FALSE';

  const link = document.createElement('a');
  link.href = '#';
  link.textContent = 'TRUE';
  link.style.cursor = 'pointer';
  link.addEventListener('click', event => {
    event.preventDefault();
    showExtraTagsModal(extratags);
  });
  return link;
}

function appendResultCell(row, value) {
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
}

function initializeGpsPagination() {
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

    gpsCurrentPage = 1;
    if (currentGpsResults) renderResults(currentGpsResults);
  });

  previousButton.addEventListener('click', () => {
    if (gpsCurrentPage <= 1) return;
    gpsCurrentPage -= 1;
    if (currentGpsResults) renderResults(currentGpsResults);
  });

  nextButton.addEventListener('click', () => {
    if (!currentGpsResults) return;
    const pageCount = Math.ceil(currentGpsResults.rows.length / getGpsPageSize());
    if (gpsCurrentPage >= pageCount) return;
    gpsCurrentPage += 1;
    renderResults(currentGpsResults);
  });
}

function getGpsPageSize() {
  const pageSize = Number(document.getElementById('gps-page-size')?.value);
  return GPS_PAGE_SIZES.has(pageSize) ? pageSize : 100;
}

function updateGpsPagination(totalRows) {
  const pageSize = getGpsPageSize();
  const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
  const pageStatus = document.getElementById('gps-page-status');
  const previousButton = document.getElementById('gps-previous-page');
  const nextButton = document.getElementById('gps-next-page');
  if (!pageStatus || !previousButton || !nextButton) return;

  const firstRow = totalRows === 0 ? 0 : (gpsCurrentPage - 1) * pageSize + 1;
  const lastRow = Math.min(gpsCurrentPage * pageSize, totalRows);
  pageStatus.textContent = totalRows === 0
    ? 'No results'
    : `Showing ${firstRow}-${lastRow} of ${totalRows}`;
  previousButton.disabled = gpsCurrentPage <= 1;
  nextButton.disabled = gpsCurrentPage >= pageCount;
}

function initializeGpsTableSorting() {
  const table = document.getElementById('gps-search-table');
  if (!table) return;

  table.querySelectorAll('thead th[data-sort]').forEach(header => {
    const column = header.dataset.sort.toLowerCase();
    if (!GPS_SORTABLE_COLUMNS.has(column)) return;

    const sortColumn = column === 'date' || column === 'time' ? 'datetime' : column;
    header.tabIndex = 0;
    header.setAttribute('aria-label', `Sort by ${header.textContent.trim()}`);

    const sort = () => {
      gpsSort = {
        column: sortColumn,
        direction: gpsSort.column === sortColumn ? -gpsSort.direction : 1
      };
      gpsCurrentPage = 1;
      updateGpsSortHeaders(table);
      if (currentGpsResults) renderResults(currentGpsResults);
    };

    header.addEventListener('click', sort);
    header.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      sort();
    });
  });
}

function updateGpsSortHeaders(table) {
  table.querySelectorAll('thead th[data-sort]').forEach(header => {
    const column = header.dataset.sort.toLowerCase();
    const sortColumn = column === 'date' || column === 'time' ? 'datetime' : column;
    if (!GPS_SORTABLE_COLUMNS.has(column) || sortColumn !== gpsSort.column) {
      header.removeAttribute('aria-sort');
      return;
    }

    header.setAttribute('aria-sort', gpsSort.direction === 1 ? 'ascending' : 'descending');
  });
}

function compareDateTime(left, right) {
  const leftDateTime = `${left.nmea_date ?? ''} ${left.nmea_time ?? ''}`;
  const rightDateTime = `${right.nmea_date ?? ''} ${right.nmea_time ?? ''}`;
  return compareText(leftDateTime, rightDateTime);
}

function compareSpeed(left, right) {
  const leftSpeed = Number(left.speed_mph);
  const rightSpeed = Number(right.speed_mph);
  const leftHasSpeed = left.speed_mph !== null && left.speed_mph !== '' && Number.isFinite(leftSpeed);
  const rightHasSpeed = right.speed_mph !== null && right.speed_mph !== '' && Number.isFinite(rightSpeed);

  if (!leftHasSpeed || !rightHasSpeed) {
    return leftHasSpeed === rightHasSpeed ? 0 : leftHasSpeed ? -1 : 1;
  }

  return leftSpeed - rightSpeed;
}

function compareText(left, right) {
  return String(left ?? '').localeCompare(String(right ?? ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function updateTableBodyScroll(tbody) {
  tbody.classList.toggle('has-overflow', tbody.scrollHeight > tbody.clientHeight);
}

function refreshTableBodyScroll() {
  const tbody = document.querySelector('#gps-search-table tbody');
  if (tbody) updateTableBodyScroll(tbody);
}

function showExtraTagsModal(extratags) {
  const modalEl = document.getElementById('extraTagsModal');
  const contentEl = document.getElementById('extraTagsContent');

  contentEl.textContent = JSON.stringify(extratags, null, 2);

  const modal = new bootstrap.Modal(modalEl);
  modal.show();
}

function showError(message) {
  const container = document.getElementById('search-results-container');
  if (container) {
    container.innerHTML = `
      <div class="col-12">
        <div class="alert alert-danger mt-3" role="alert">
          ${message}
        </div>
      </div>
    `;
  }
}

function generateSQL() {
  const prefix = '';   // prefix for all field names

  // --- Read form values ---
  const dateCompare = document.getElementById("nmea_compare").value;
  const dateValue   = document.getElementById("nmea_date").value;
  const timeValue   = document.getElementById("nmea_time").value;

  const locCompare  = document.getElementById("nmea_location_compare").value;
  const stateValue  = document.getElementById("state").value;
  const townValue   = document.getElementById("town").value.trim();
  const postValue   = document.getElementById("postcode").value.trim();

  const speedCompare = document.getElementById("nmea_speed_compare").value;
  const speedValue   = document.getElementById("speed").value;

  // --- Sanity check: if ALL fields are empty ---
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

  // --- Operator maps ---
  const opMap = {
    eq: "=",
    lte: "<=",
    gte: ">="
  };

  const locOpMap = {
    eq: "=",
    like: "LIKE"
  };

  // --- Build SQL conditions ---
  let conditions = [];

  // Date + Time
  if (dateValue) {
    conditions.push(`${prefix}nmea_date ${opMap[dateCompare]} '${dateValue}'`);
  }
  if (timeValue) {
    conditions.push(`${prefix}nmea_time ${opMap[dateCompare]} '${timeValue}'`);
  }

  // Location fields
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

  // Speed
  if (speedValue !== "") {
    conditions.push(`${prefix}speed_mph ${opMap[speedCompare]} ${speedValue}`);
  }

  // --- Final SQL ---
  let sql = "SELECT * FROM nmea_enriched_view ";
  if (conditions.length > 0) {
    sql += "\nWHERE " + conditions.join("  AND ");
  }
  sql += " LIMIT 1500";

  // --- Set textarea ---
  document.getElementById("gps_query").value = sql;
}


function showGpsPopup(message) {
  // Create modal container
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
 * Populates a select element with specific US state options.
 * The full name of the state is used as the 'value', 
 * and the abbreviation is used as the display text.
 * 
 * @param {string} selectId - The ID of the select element to populate.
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

  // Clear existing options and add the default "Select" option
  selectElement.innerHTML = '<option value="">Select</option>';

  // Create and append option tags
  states.forEach(state => {
    const option = document.createElement('option');
    option.value = state.name; // Full name as the value
    option.textContent = state.abbr; // Abbreviation as the text
    selectElement.appendChild(option);
  });
}

function sortTable(){
  document.querySelectorAll("#gps-search-table th").forEach(th => {
    th.addEventListener("click", () => {
      const table = th.closest("table");
      const tbody = table.querySelector("tbody");
      const rows = Array.from(tbody.querySelectorAll("tr"));
      const index = Array.from(th.parentNode.children).indexOf(th);
      const ascending = th.classList.toggle("asc");

      rows.sort((a, b) => {
        const A = a.children[index].innerText.trim();
        const B = b.children[index].innerText.trim();

        // Numeric sort if both values are numbers
        if (!isNaN(A) && !isNaN(B)) {
          return ascending ? A - B : B - A;
        }

        // Text sort
        return ascending
          ? A.localeCompare(B)
          : B.localeCompare(A);
      });

      rows.forEach(row => tbody.appendChild(row));
    });
  });
}