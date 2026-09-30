/* js/utils/gpsUtils.js */

/**
 * Convert NMEA Latitude (DDMM.MMMM,N/S) to Decimal Degrees
 * Example: "4257.8828,N" → 42.9647133
 */
export function convertNmeaLat(nmeaLatStr) {
  if (!nmeaLatStr || !nmeaLatStr.includes(',')) return null;

  const [raw, hemi] = nmeaLatStr.split(',').map(s => s.trim());
  if (!raw || !hemi) return null;

  // Latitude uses 2 degree digits
  const degrees = parseFloat(raw.slice(0, 2));
  const minutes = parseFloat(raw.slice(2));

  if (isNaN(degrees) || isNaN(minutes)) return null;

  let decimal = degrees + (minutes / 60);

  // South is negative
  if (hemi.toUpperCase() === 'S') decimal = -decimal;

  return decimal;
}

/**
 * Convert NMEA Longitude (DDDMM.MMMM,E/W) to Decimal Degrees
 * Example: "7051.6060,W" → -70.8601
 */
export function convertNmeaLon(nmeaLonStr) {
  if (!nmeaLonStr || !nmeaLonStr.includes(',')) return null;

  const [raw, hemi] = nmeaLonStr.split(',').map(s => s.trim());
  if (!raw || !hemi) return null;

  // Minutes are always the last 7 characters (MM.MMMM)
  const minutesStr = raw.slice(-7);
  const degreesStr = raw.slice(0, raw.length - 7);

  const degrees = parseFloat(degreesStr);
  const minutes = parseFloat(minutesStr);

  if (isNaN(degrees) || isNaN(minutes)) return null;

  let decimal = degrees + (minutes / 60);

  if (hemi.toUpperCase() === 'W') decimal = -decimal;

  return decimal;
}

/**
 * Parse a combined GPS string like:
 *   "https://www.google.com/maps/@27.8109477,-82.648792,15.25z?entry=ttu&g_ep=EgoyMDI2MDkyNy4xIKXMDSoASAFQAw%3D%3D"
 * into lat and lon strings.
 */
export function parseGoogleMapsString(url) {
  if (typeof url !== "string") {
    throw new Error("URL must be a string");
  }

  const prefix = "https://www.google.com/maps/";

  if (!url.startsWith(prefix)) {
    throw new Error(`URL must start with ${prefix}   url was: ${url}`);
  }
  const atIndex = url.indexOf("@");
  if (atIndex === -1) {
    throw new Error("Google Maps URL does not contain '@' coordinate section");
  }

  // Extract substring after '@'
  const coordPart = url.substring(atIndex + 1);

  // Coordinates are before the next comma group: lat,lon,zoom
  const parts = coordPart.split(",");

  if (parts.length < 2) {
    throw new Error("Google Maps URL does not contain valid lat/lon values");
  }

  const lat = parseFloat(parts[0]);
  const lon = parseFloat(parts[1]);

  if (isNaN(lat) || isNaN(lon)) {
    throw new Error("Latitude or longitude could not be parsed");
  }

  return { lat, lon };
}


/**
 * Parse a combined GPS string like:
 *   "4257.8828,N,7051.6060,W"
 * into coord1 and coord2 strings.
 */
export function parseGpsString(gpsString) {
  if (!gpsString || !gpsString.includes(',')) {
    return { coord1: '', coord2: '' };
  }

  const parts = gpsString.split(',').map(s => s.trim());

  let coord1 = '';
  let coord2 = '';

  if (parts.length >= 2) {
    coord1 = `${parts[0]},${parts[1]}`;
  }

  if (parts.length >= 4) {
    coord2 = `${parts[2]},${parts[3]}`;
  }

  return { coord1, coord2 };
}

/**
 * Convert parsed GPS coord1/coord2 into decimal lat/lon.
 */
export function convertGpsCoords(coord1, coord2) {
  return {
    lat: convertNmeaLat(coord1),
    lon: convertNmeaLon(coord2)
  };
}
