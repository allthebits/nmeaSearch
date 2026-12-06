/**
 * Centralized configuration service for the application.
 * Provides access to external service URLs and application settings.
 */

/**
 * Enum for supported external services.
 * @enum {string}
 */
export const ServiceType = Object.freeze({
  NOMINATIM: 'nominatim',
  GEOFABRIK: 'geofabrik',
  GMAPS: 'gmaps',
  PGAPI: 'pgapi'
});

export const APP_VERSION = '1.2.6';

const resolveOrigin = (origin, defaultOrigin) =>
  origin.startsWith('${') ? defaultOrigin : origin.replace(/\/+$/, '');

const nominatimOrigin = resolveOrigin(
  '${NOMINATIM_ORIGIN}',
  'http://192.168.0.115:8080'
);
const pgApiOrigin = resolveOrigin(
  '${PGAPI_ORIGIN}',
  'http://192.168.0.115:3000'
);

export const configService = {
  urls: {
    [ServiceType.NOMINATIM]: `${nominatimOrigin}/reverse`,
    [ServiceType.GEOFABRIK]: 'https://nominatim.openstreetmap.org/reverse',
    [ServiceType.GMAPS]: 'https://maps.googleapis.com/maps/api',
    [ServiceType.PGAPI]: `${pgApiOrigin}/api/query/nmea`,
  },

  /**
   * Retrieves a specific service URL.
   * @param {string} service - The name of the service (nominatim, geofabrik, googleMaps)
   * @returns {string|undefined}
   */
  getServiceUrl(service) {
    return this.urls[service];
  },
  getServiceProtocol(service) {
    const url = this.urls[service];
    if (!url) return null;
    return new URL(url).protocol.replace(':', '');
  },
  getServiceHostname(service) {
    const url = this.urls[service];
    if (!url) return null;
    return new URL(url).hostname;
  },
  getServiceHostnamePort(service) {
    const url = this.urls[service];
    if (!url) return null;
    const u = new URL(url);
    // If the URL has an explicit port, include it
    return u.port ? `${u.hostname}:${u.port}` : u.hostname;
  },
  getServiceHost(service) {
    const url = this.urls[service];
    if (!url) return null;

    const u = new URL(url);

    // Return everything AFTER protocol://
    return url.replace(`${u.protocol}//`, '');
  },

  /**
   * Generates a service-specific URL for reverse geocoding.
   * @param {ServiceType} service - The service to use.
   * @param {number} lat - Latitude.
   * @param {number} lon - Longitude.
   * @returns {string} The constructed URL.
   */
  getReverseGeocodeUrl(service, lat, lon) {
    const baseUrl = this.getServiceUrl(service);
    if (!baseUrl) {
      throw new Error(`URL for service ${service} not found.`);
    }

    switch (service) {
      case ServiceType.NOMINATIM:
      case ServiceType.GEOFABRIK:
        // Both use similar query params for reverse geocoding
        return `${baseUrl}?lat=${lat}&lon=${lon}&format=json&extratags=1`;
      
      case ServiceType.GMAPS:
        // Google Maps reverse geocode endpoint
        return `https://www.google.com/maps?q=${lat},${lon}`;
      
      default:
        throw new Error(`No URL generation logic for service: ${service}`);
    }
  }
};