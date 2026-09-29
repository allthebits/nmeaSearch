/* js/modules/gps.js */

import { logger } from '../utils/logger.js';

/**
 * Module for handling GPS Search functionality (Tab 2).
 * Placeholder for future implementation.
 */
export function initGpsSearch() {
  logger.info('Initializing GPS Search Module');
  // Future logic for Tab 2 goes here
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
