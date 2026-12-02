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
        'Accept': 'application/json'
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

      const resultObj = await this.fetchJson(url.toString());
      return { resultObj, url: url.toString() };
    },

    /**
     * Search GPS database via POST request to an API service.
     * @param {string} apiUrl - URL of the API service
     * @param {string} sqlQuery - SQL query to execute
     * @returns {Promise<Object>} - Either the query result or an error object
     */
    async searchGpsDatabase(apiUrl, sqlQuery) {
      const requestBody = { "sql": sqlQuery };

      try {
        logger.debug(`Executing GPS Database Query: ${sqlQuery}`, { apiUrl });

        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          let errorMessage = `HTTP Error: ${response.status} ${response.statusText}`;

          // Try to get the error message from response body
          try {
            const errorBody = await response.text();
            // Strip common HTML markup like &lt;, &gt;, &amp;
            const strippedError = errorBody
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&amp;/g, '&');
            errorMessage = strippedError.trim();
          } catch (bodyError) {
            // If we can't read the body, use empty string
            errorMessage += ' (empty response body)';
          }

          logger.error(
            `GPS Database Query failed with status ${response.status}`,
            { sqlQuery, errorMessage, responseStatus: response.status }
          );

          return {
            error: {
              status: response.status,
              text: errorMessage
            }
          };
        }

        const resultObj = await response.json();

        logger.info(
          `GPS Database Query successful (${resultObj.count} rows)`,
          { sqlQuery, rowCount: resultObj.count }
        );

        return resultObj;
      } catch (error) {
        logger.error(`GPS Database API Fetch failed`, { apiUrl, sqlQuery, error });

        const errorMessage = error.message || 'Unknown error occurred';

        return {
          error: {
            status: 0,
            text: `Fetch error: ${errorMessage}`
          }
        };
      }
    }
};
