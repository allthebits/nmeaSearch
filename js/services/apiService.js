/* js/services/apiService.js */

import { logger } from '../utils/logger.js';

/**
 * Centralized service for all HTTP communication.
 * Encapsulates headers, error handling, and base configurations.
 */
export const apiService = {
  /**
   * Generic fetch wrapper with error handling and logging
   * @param {string} url 
   * @param {object} options 
   * @returns {Promise<any>}
   */
  async fetchJson(url, options = {}) {
    const defaultOptions = {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    };

    const mergedOptions = { ...defaultOptions, ...options };

    try {
      logger.debug(`Fetching: ${url}`, mergedOptions);
      const response = await fetch(url, mergedOptions);

      if (!response.ok) {
        throw new Error(`HTTP Error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      logger.error(`API Fetch failed for ${url}`, error);
      throw error;
    }
  },

  /**
   * Specialized method for Nominatim searches
   */
  async searchNominatim1(config, params) {
    const baseUrl = `${config.protocol}://${config.hostname}`;
    // Check if it's a reverse search (params containing lat/lon) or standard search
    const endpoint = (params.latlon) ? '/reverse' : '/search';
    const url = new URL(`${baseUrl}${endpoint}`);
    
    // Append search parameters
    Object.keys(params).forEach(key => {
      if (params[key]) {
        url.searchParams.append(key, params[key]);
      }
    });

    logger.info(`Calling Fetch JSON for URL  ${url}`);
    return this.fetchJson(url.toString());
  },

  /**
   * 
   * http://192.168.0.115:8080/reverse?lat=35.7&lon=-78.6382&extratags=1&format=json
   * 
   * @param {*} config 
   * @param {*} params 
   * @returns 
   */
  async searchNominatim(config, params) {
    const baseUrl = `${config.protocol}://${config.hostname}`;

    let lat = null;
    let lon = null;

    // --- CASE 1: params.latlon exists (lat=xx&lon=yy) ---
    if (params.latlon) {
      const parts = params.latlon.split('&');
      parts.forEach(p => {
        const [key, value] = p.split('=');
        if (key === 'lat') lat = value;
        if (key === 'lon') lon = value;
      });
    }

    // --- CASE 2: params.lat and params.lon exist ---
    if (params.lat) lat = params.lat;
    if (params.lon) lon = params.lon;

    // --- CASE 3: params.q contains lat=xx&lon=yy ---
    if (!lat && params.q && params.q.includes('lat=') && params.q.includes('lon=')) {
      const parts = params.q.split('&');
      parts.forEach(p => {
        const [key, value] = p.split('=');
        if (key === 'lat') lat = value;
        if (key === 'lon') lon = value;
      });
    }

    logger.info(`searchNominatim - lat = ${lat} and lon = ${lon}`);

    // --- Decide endpoint based on presence of lat/lon ---
    const endpoint = (lat && lon) ? '/reverse' : '/search';
    const url = new URL(`${baseUrl}${endpoint}`);

    // --- Append lat/lon if present ---
    if (lat && lon) {
      url.searchParams.append('lat', lat);
      url.searchParams.append('lon', lon);
    }

    // --- Append remaining params (except lat/lon/latlon) ---
    Object.keys(params).forEach(key => {
      if (key !== 'lat' && key !== 'lon' && key !== 'latlon' && key !== 'q' && params[key]) {
        url.searchParams.append(key, params[key]);
      }
    });

    logger.info(`Calling Fetch JSON for URL  ${url}`);

    return this.fetchJson(url.toString());
  }
};
