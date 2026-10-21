/* js/modules/nominatim.js */

import { logger } from '../utils/logger.js';
import { domUtils } from '../utils/domUtils.js';
import { localStorageService } from '../services/localStorageService.js';
import { apiService } from '../services/apiService.js';
import { parseGpsString, convertNmeaLat, convertNmeaLon, parseGoogleMapsString } from '../utils/gpsUtils.js';
import { configService, ServiceType } from '../services/configService.js';

//*************************************************************************************************** */

export function initNominatim() {
  logger.info('Initializing Nominatim Module');

  const form = document.getElementById('nominatim-search-form');
  if (!form) {
    logger.error('Nominatim search form not found in DOM');
    return;
  }

  const gpsStringInput = document.getElementById('search-gps-string');
  const latlonInput = document.getElementById('search-latlon');
  const googleSearchInput = document.getElementById('search-google');

  // --- GPS STRING PARSING ---
  gpsStringInput.addEventListener('input', () => {
    const raw = gpsStringInput.value.trim();
    const { coord1, coord2 } = parseGpsString(raw);

    let latVal = '';
    let lonVal = '';

    if (coord1 && coord1.includes(',')) {
      const lat = convertNmeaLat(coord1);
      if (lat !== null) latVal = lat;
    }

    if (coord2 && coord2.includes(',')) {
      const lon = convertNmeaLon(coord2);
      if (lon !== null) lonVal = lon;
    }

    const latFinal = latVal !== '' ? latVal : '0.0';
    const lonFinal = lonVal !== '' ? lonVal : '0.0';
    latlonInput.value = `lat=${latFinal}&lon=${lonFinal}`;
    latlonInput.dispatchEvent(new Event('input', { bubbles: true }));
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

    googleSearchInput.addEventListener('paste', (event) => {
      const pastedText = event.clipboardData.getData('text').trim();
      if (pastedText) {
        try {
          const { lat, lon } = parseGoogleMapsString(pastedText);
          latlonInput.value = `lat=${lat}&lon=${lon}`;
          latlonInput.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (error) {
          logger.error('Failed to parse Google Maps string from paste', error);
        }
      }
    });

  // Render an empty result card as the default initial state
  renderResults([]);
  
  logger.info('Search button set to Nominatim search');
  
  document.getElementById('search-button')
    .addEventListener('click', async () => {
      const activeTabId = domUtils.getActiveTabId()
      if (activeTabId == "nominatim-tab") {
        await handleSearch();
      } else {
        logger.error(`Search clicked, tabID is ${activeTabId} - but this is for nominatim-tab`);
      }
  });

  localStorageService.bindInputs('nominatim', [
    'search-latlon',
    'search-gps-string',
    'search-google'
  ]);

}

//******************************************************************************************************************************* */


async function handleSearch() {
  logger.info('Nominatim search submission initiated');
  try {
    // 1. Collect Configuration
    const config = {
      protocol: configService.getServiceProtocol(ServiceType.NOMINATIM),
      hostname: configService.getServiceHostnamePort(ServiceType.NOMINATIM)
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
    const { resultObj, url } = await apiService.searchNominatim(config, params);

    // 4. Update Links
    const nominatimUrlEl = document.getElementById('nominatim-url');
    if (nominatimUrlEl) {
      nominatimUrlEl.href = url;
    }

    // Construct Google Maps URL
    // Google Maps search URL format: https://www.google.com/maps/search/?api=1&query=lat,lon
    // We need to extract lat and lon from the url or params. 
    // Since we have the url from apiService, let's try to parse it or use the latlon.
    const urlObj = new URL(url);
    const lat = urlObj.searchParams.get('lat');
    const lon = urlObj.searchParams.get('lon');
    
    const googleUrlEl = document.getElementById('google-url');
    if (googleUrlEl && lat && lon) {
      googleUrlEl.href = `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
    }

    const geofabrikUrlEl = document.getElementById('geofabrik-url');
    if (geofabrikUrlEl && lat && lon) {
      geofabrikUrlEl.href = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&extratags=1`;
    }

    // 5. Render Results
    renderResults(resultObj);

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