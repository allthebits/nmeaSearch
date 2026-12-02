/* js/services/localStorageService.js */

import { logger } from '../utils/logger.js';

const STORAGE_PREFIX = 'nmeaSearch:';

function getStorageKey(key) {
  return `${STORAGE_PREFIX}${key}`;
}

export const localStorageService = {
  /**
   * Reads an application-scoped value from browser storage.
   * @param {string} key
   * @returns {string|null}
   */
  getItem: (key) => {
    try {
      return window.localStorage.getItem(getStorageKey(key));
    } catch (error) {
      logger.error(`Unable to read local storage key "${key}"`, error);
      return null;
    }
  },

  /**
   * Writes an application-scoped value to browser storage.
   * @param {string} key
   * @param {string} value
   */
  setItem: (key, value) => {
    try {
      window.localStorage.setItem(getStorageKey(key), String(value));
      return true;
    } catch (error) {
      logger.error(`Unable to save local storage key "${key}"`, error);
      return false;
    }
  },

  /**
   * Removes an application-scoped value from browser storage.
   * @param {string} key
   */
  removeItem: (key) => {
    try {
      window.localStorage.removeItem(getStorageKey(key));
    } catch (error) {
      logger.error(`Unable to remove local storage key "${key}"`, error);
    }
  },

  /**
   * Restores and persists input values under a module-specific namespace.
   * @param {string} namespace
   * @param {string[]} inputIds
   */
  bindInputs: (namespace, inputIds) => {
    inputIds.forEach((id) => {
      const input = document.getElementById(id);
      if (!input) {
        logger.warn(`Cannot bind local storage: input "${id}" was not found`);
        return;
      }

      const key = `${namespace}.${id}`;
      const savedValue = localStorageService.getItem(key);
      if (savedValue !== null) {
        input.value = savedValue;
      }

      const eventName = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(eventName, () => {
        localStorageService.setItem(key, input.value);
      });
    });
  }
};
