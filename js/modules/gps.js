/* js/modules/gps.js */

import { logger } from '../utils/logger.js';

/**
 * Module for handling GPS Search functionality (Tab 2).
 * Placeholder for future implementation.
 */
export function initGpsSearch() {
  logger.info('Initializing GPS Search Module');
  const gpsSqlButton = document.getElementById("gps-sql-button")
  
  gpsSqlButton.addEventListener("click",generateSQL);
}

async function handleSearch() {
  try {
    logger.info('GPS search submission initiated');

    // 1. Collect Configuration
    const config = {
      hostname: domUtils.getValue('video-hostname'),
      username: domUtils.getValue('video-username'),
      password: domUtils.getValue('video-password'),
      port: domUtils.getValue('video-port')
    };

    // 2. Collect Search Parameters
    //const lat = domUtils.getValue('search-lat');

    let params = {};

    logger.debug('GPS Search configuration collected', { config, params });

    // 3. Call Service
    const results = await apiService.searchGpsDatabase(config, params);

    // 4. Render Results
    renderResults(results);

  } catch (error) {
    logger.error('GPS search failed', error);
    showError('GPS Search failed. Please check your connection and configuration.');
  }
}

function renderResults(results) {
  const container = document.getElementById('gps-search-results-container');
  if (!container) return;

  if (!results || results.length === 0) {
    container.innerHTML = ''; // Clear placeholder
    const emptyCard = createResultCard({});
    container.appendChild(emptyCard);
    return;
  }

  logger.info(`Rendered ${results.length} results`);
  container.innerHTML = ''; // Clear placeholder

}

/**
 * Creates a Bootstrap card for a single result using the HTML template
 * @param {object} item 
 * @returns {HTMLElement}
 */
function createResultCard(item) {
  const template = document.getElementById('gps-result-template');
  if (!template) {
    logger.error('GPS result template not found');
    return document.createElement('div');
  }

  const col = document.createElement('div');
  col.className = 'col-12';

  // Clone the template content
  const cardContent = template.content.cloneNode(true);

  col.appendChild(cardContent);
  return col;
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
  const prefix = 'e.';   // prefix for all field names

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
    conditions.push(`${prefix}speed ${opMap[speedCompare]} ${speedValue}`);
  }

  // --- Final SQL ---
  let sql = "SELECT e.*, f.full_path FROM nmea_enriched e LEFT JOIN file_reference f ON e.file_ref_id = f.id";
  if (conditions.length > 0) {
    sql += "\nWHERE " + conditions.join("  AND ");
  }
  sql += ";";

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
