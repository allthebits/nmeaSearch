/* js/utils/domUtils.js */

/**
 * Shared DOM manipulation helpers to keep feature modules clean.
 */
const recordCountFormatter = new Intl.NumberFormat('en-US');

export const domUtils = {
  /**
   * Gets value from a specific input field by ID
   * @param {string} id 
   * @returns {string}
   */
  getValue: (id) => {
    const el = document.getElementById(id);
    return el ? el.value : '';
  },

  /**
   * Sets text content of an element
   * @param {string} id 
   * @param {string} text 
   */
  setText: (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  },

  setRecordCount: (count, totalCount = count) => {
    const el = document.getElementById('stat-records-count');
    if (el) {
      el.textContent = `${recordCountFormatter.format(BigInt(count))} of ${recordCountFormatter.format(BigInt(totalCount))}`;
    }
  },

  /**
   * Clears an element's content
   * @param {string} id 
   */
  clear: (id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  },

  getActiveTabId: () => {
    // Find the nav-link that has the 'active' class
    const activeLink = document.querySelector('.nav-tabs .nav-link.active');
    return activeLink ? activeLink.getAttribute('id') : null;
  }
  
};
