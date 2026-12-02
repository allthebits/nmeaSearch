/* js/modules/gps-form-collapse.js */

import { logger } from '../utils/logger.js';

/**
 * GPS Search Form Collapse/Expand Module
 * Manages the collapsible search form, expanding results area when collapsed
 */
export const gpsFormCollapse = {
  isCollapsed: false,
  toggleButton: null,
  formBody: null,
  formCard: null,

  /**
   * Initialize collapse/expand functionality
   */
  init() {
    logger.info('Initializing GPS Form Collapse/Expand Module');

    this.toggleButton = document.getElementById('gps-form-toggle');
    this.formBody = document.getElementById('gps-form-body');
    this.formCard = document.getElementById('gps-form-card');

    if (!this.toggleButton || !this.formBody) {
      logger.error('GPS form collapse controls not found in DOM');
      return;
    }

    this.setupToggleButton();
  },

  /**
   * Setup toggle button click handler
   */
  setupToggleButton() {
    this.toggleButton.addEventListener('click', (e) => {
      e.preventDefault();
      this.toggle();
    });
  },

  /**
   * Toggle form collapsed state
   */
  toggle() {
    if (this.isCollapsed) {
      this.expand();
    } else {
      this.collapse();
    }
  },

  /**
   * Collapse the search form
   */
  collapse() {
    if (this.isCollapsed) return;

    this.isCollapsed = true;
    this.formBody.classList.add('collapsed');
    this.toggleButton.classList.add('collapsed');
    this.toggleButton.setAttribute('aria-expanded', 'false');
    this.toggleButton.setAttribute('aria-label', 'Expand search form');
    this.toggleButton.querySelector('span').textContent = '▼';
    this.toggleButton.title = 'Expand search form';

    logger.debug('GPS form collapsed');
  },

  /**
   * Expand the search form
   */
  expand() {
    if (!this.isCollapsed) return;

    this.isCollapsed = false;
    this.formBody.classList.remove('collapsed');
    this.toggleButton.classList.remove('collapsed');
    this.toggleButton.setAttribute('aria-expanded', 'true');
    this.toggleButton.setAttribute('aria-label', 'Collapse search form');
    this.toggleButton.querySelector('span').textContent = '▲';
    this.toggleButton.title = 'Collapse search form';

    logger.debug('GPS form expanded');
  },

  /**
   * Force collapse (called after search)
   */
  forceCollapse() {
    this.isCollapsed = false;
    this.collapse();
  },

  /**
   * Get current collapsed state
   */
  getIsCollapsed() {
    return this.isCollapsed;
  }
};
