/* js/utils/domUtils.js */

/**
 * Shared DOM manipulation helpers to keep feature modules clean.
 */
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

  /**
   * Clears an element's content
   * @param {string} id 
   */
  clear: (id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  }
};
