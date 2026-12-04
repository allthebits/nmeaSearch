/* js/main.js */

import { initNominatim } from './modules/nominatim.js';
import { initGpsSearch } from './modules/gps.js?v=2';
import { initFeatureSearch } from './modules/feature-search.js';
import { initTab3 } from './modules/tab3.js';
import { logger } from './utils/logger.js';
import { APP_VERSION } from './services/configService.js?v=2';

/**
 * The main entry point for the NMEA Search Application.
 * Orchestrates the initialization of all feature modules.
 */
document.addEventListener('DOMContentLoaded', () => {
  logger.info('Application initialization sequence started...');
  document.getElementById('app-version').textContent = APP_VERSION;

  try {
    // Initialize Feature Modules
    initNominatim();
    initGpsSearch();
    initFeatureSearch();
    initTab3();

    document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach(el => {
      new bootstrap.Tooltip(el);
    });

    logger.info('All modules initialized successfully.');
  } catch (error) {
    logger.error('Critical failure during application initialization', error);
    document.getElementById('stat-status').innerHTML = 
      '<span class="text-secondary">Status:</span> <span class="badge bg-danger">Error</span>';
  }
});
