/* js/modules/nominatim.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { apiService } from '../services/apiService.js';
import { parseGpsString, convertNmeaLat, convertNmeaLon } from '../utils/gpsUtils.js';

//*************************************************************************************************** */

export function initNominatim() {
  logger.info('Initializing Nominatim Module');

  const form = document.getElementById('nominatim-search-form');
  if (!form) {
    logger.error('Nominatim search form not found in DOM');
    return;
  }

  const gpsStringInput = document.getElementById('search-gps-string');
  const gpsCoord1Input = document.getElementById('search-gps-coord1');
  const gpsCoord2Input = document.getElementById('search-gps-coord2');
  const latlonInput = document.getElementById('search-latlon');
  const latInput = document.getElementById('search-lat');
  const lonInput = document.getElementById('search-lon');

  // --- Helper: Convert coord1/coord2 → lat/lon ---
  function updateLatLonFromGpsCoords() {
    const raw1 = gpsCoord1Input.value.trim();
    const raw2 = gpsCoord2Input.value.trim();

    if (raw1.includes(',')) {
      const lat = convertNmeaLat(raw1);
      latInput.value = lat !== null ? lat : '';
    } else {
      latInput.value = '';
    }

    if (raw2.includes(',')) {
      const lon = convertNmeaLon(raw2);
      lonInput.value = lon !== null ? lon : '';
    } else {
      lonInput.value = '';
    }

    updateLatLonString();   // <-- ensure latlon updates too
  }

    // --- NEW: lat/lon → latlon auto-update ---
  function updateLatLonString() {
    const latVal = latInput.value.trim();
    const lonVal = lonInput.value.trim();

    const latFinal = latVal !== '' ? latVal : '0.0';
    const lonFinal = lonVal !== '' ? lonVal : '0.0';

    latlonInput.value = `lat=${latFinal}&lon=${lonFinal}`;
  }

  // --- GPS COORD1 → LAT (keyboard or JS) ---
  gpsCoord1Input.addEventListener('input', updateLatLonFromGpsCoords);

  // --- GPS COORD2 → LON (keyboard or JS) ---
  gpsCoord2Input.addEventListener('input', updateLatLonFromGpsCoords);

  // --- GPS STRING PARSING ---
  gpsStringInput.addEventListener('input', () => {
    const raw = gpsStringInput.value.trim();

    const { coord1, coord2 } = parseGpsString(raw);

    gpsCoord1Input.value = coord1;
    gpsCoord2Input.value = coord2;

    // Convert immediately (works for JS updates too)
    updateLatLonFromGpsCoords();
  });

  // Regex: lat=(+-)?digits.digits & lon=(+-)?digits.digits
  const latlonRegex = /^lat=[+-]?\d+\.\d+&lon=[+-]?\d+\.\d+$/;

  latlonInput.addEventListener('input', () => {
    const value = latlonInput.value.trim();

    if (value === '') {
      // Reset placeholder when empty
      latlonInput.placeholder = latlonInput.dataset.placeholderBackup;
      return;
    }

    if (!latlonRegex.test(value)) {
      latlonInput.placeholder = 'ERROR: format is lat=x.yyy&lon=x.yy';
    } else {
      latlonInput.placeholder = latlonInput.dataset.placeholderBackup;
    }
  });

    // --- NEW: lat/lon → latlon (keyboard or JS) ---
  latInput.addEventListener('input', updateLatLonString);
  lonInput.addEventListener('input', updateLatLonString);

  // Render an empty result card as the default initial state
  renderResults([]);
  
  logger.info('Search button set to Nominatim search');
  
  document.getElementById('search-button')
    .addEventListener('click', async () => {
    await handleSearch();
  });

}

//******************************************************************************************************************************* */


async function handleSearch() {
  logger.info('Nominatim search submission initiated');
  try {
    // 1. Collect Configuration
    const config = {
      protocol: domUtils.getValue('nominatim-protocol'),
      hostname: domUtils.getValue('nominatim-hostname')
    };

    // 2. Collect Search Parameters
    const latlon = domUtils.getValue('search-latlon');

    let params = {};

    if (latlon) {
      params.q = latlon;
    }
    params.extratags = '1'
    params.format = 'json';

    logger.debug('Search configuration collected', { config, params });

    // 3. Call Service
    const results = await apiService.searchNominatim(config, params);

    // 4. Render Results
    renderResults(results);

  } catch (error) {
    logger.error('Nominatim search failed', error);
    showError('Search failed. Please check your connection and configuration.');
  }
}

function renderResults(results) {
  const container = document.getElementById('search-results-container');
  if (!container) return;

  // --- NEW: Update records count ---
  const recordsSpan = document.getElementById('stat-records-count');
  if (recordsSpan) {
    const count = Array.isArray(results) ? results.length : 0;
    recordsSpan.textContent = count;
  }

  if (!results || results.length === 0) {
    container.innerHTML = '';
    const emptyCard = createResultCard({});
    container.appendChild(emptyCard);
    return;
  }

  logger.info(`Rendered ${Object.keys(results).length} results`);
  container.innerHTML = '';

  const card = createResultCard(results);
  container.appendChild(card);
}

function createResultCard(item) {
  const template = document.getElementById('nominatim-result-template');
  if (!template) {
    logger.error('Nominatim result template not found');
    return document.createElement('div');
  }

  const col = document.createElement('div');
  col.className = 'col-12';

  const cardContent = template.content.cloneNode(true);

  const setText = (selector, value) => {
    const el = cardContent.querySelector(selector);
    if (el) el.textContent = value || '';
  };

  const setTextarea = (selector, value) => {
    const el = cardContent.querySelector(selector);
    if (el) el.value = value || '';
  };

  setText('.result-display-name', item.display_name);
  setText('.result-place-id', item.place_id);
  setText('.result-osm-type', item.osm_type);
  setText('.result-osm-id', item.osm_id);
  setText('.result-lat', item.lat);
  setText('.result-lon', item.lon);
  setText('.result-class', item.class);
  setText('.result-type', item.type);
  setText('.result-place-rank', item.place_rank);
  setText('.result-importance', item.importance);
  setText('.result-addresstype', item.addresstype);
  setText('.result-name', item.name);

  if (item.address) {
    setText('.result-house-number', item.address.house_number);
    setText('.result-road', item.address.road);
    setText('.result-hamlet', item.address.hamlet);
    setText('.result-county', item.address.county);
    setText('.result-state', item.address.state);
    setText('.result-iso3166', item.address['ISO3166-2-lvl4']);
    setText('.result-postcode', item.address.postcode);
    setText('.result-country', item.address.country);
    setText('.result-country-code', item.address.country_code);
  }

  setTextarea('.result-extratags', item.extratags ? JSON.stringify(item.extratags, null, 2) : '');
  setTextarea('.result-boundingbox', item.boundingbox ? JSON.stringify(item.boundingbox, null, 2) : '');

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