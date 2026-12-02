/* js/utils/gpsUtils.js */

/**
 * Convert NMEA Latitude (DDMM.MMMM,N/S) to Decimal Degrees.
 * Example: "4257.8828,N" -> 42.96471333333333
 */
export function convertNmeaLat(nmeaLatStr) {
  if (!nmeaLatStr || !nmeaLatStr.includes(',')) return null;

  const [raw, hemiRaw] = nmeaLatStr.split(',').map(value => value.trim());
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;

  const hemisphere = hemiRaw?.toUpperCase();
  if (hemisphere !== 'N' && hemisphere !== 'S') return null;
  if (raw.length < 3) return null;

  const degrees = Number(raw.slice(0, 2));
  const minutes = Number(raw.slice(2));
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || minutes >= 60) return null;

  const decimal = degrees + (minutes / 60);
  const result = hemisphere === 'S' ? -decimal : decimal;
  return validateCoordinate(result, 'latitude');
}

/**
 * Convert NMEA Longitude (DDDMM.MMMM,E/W) to Decimal Degrees.
 * Example: "7051.6060,W" -> -70.8601
 */
export function convertNmeaLon(nmeaLonStr) {
  if (!nmeaLonStr || !nmeaLonStr.includes(',')) return null;

  const [raw, hemiRaw] = nmeaLonStr.split(',').map(value => value.trim());
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;

  const hemisphere = hemiRaw?.toUpperCase();
  if (hemisphere !== 'E' && hemisphere !== 'W') return null;
  const integerPart = raw.split('.')[0];
  if (integerPart.length < 4) return null;

  const degreeDigits = integerPart.length - 2;
  const degrees = Number(integerPart.slice(0, degreeDigits));
  const minutes = Number(`${integerPart.slice(degreeDigits)}.${raw.split('.')[1] ?? '0'}`);
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || minutes >= 60) return null;

  const decimal = degrees + (minutes / 60);
  const result = hemisphere === 'W' ? -decimal : decimal;
  return validateCoordinate(result, 'longitude');
}

export function validateCoordinate(value, type) {
  if (!Number.isFinite(value)) throw new Error(`Invalid ${type} coordinate`);
  const limits = type === 'latitude'
    ? [-90, 90]
    : [-180, 180];
  if (value < limits[0] || value > limits[1]) {
    throw new Error(`${type === 'latitude' ? 'Latitude' : 'Longitude'} must be between ${limits[0]} and ${limits[1]}`);
  }
  return value;
}

export function cleanCoordinateInput(input) {
  if (typeof input !== 'string') throw new Error('Coordinate input must be text');

  let cleaned = input.trim();
  if (!cleaned) throw new Error('Enter a latitude or longitude coordinate');

  const googleAt = cleaned.match(/@(-?\d+(?:\.\d*)?)\s*,\s*(-?\d+(?:\.\d*)?)/);
  if (googleAt) return `${googleAt[1]}, ${googleAt[2]}`;

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const url = new URL(cleaned);
      const lat = url.searchParams.get('lat');
      const lon = url.searchParams.get('lon');
      if (lat !== null && lon !== null) return `${lat}, ${lon}`;
    } catch {
      throw new Error('Invalid coordinate URL');
    }
  }

  return cleaned
    .replace(/[^\d\s,.\-+°°'\"NnSsEeWw]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectCoordinateFormat(input) {
  const cleaned = cleanCoordinateInput(input);
  if (/°|[MmSsDd]\s*\d?/.test(cleaned) && /[NSEW]/i.test(cleaned)) return 'dms';
  if (/^\d{3,}(?:\.\d+)?,\s*[NSns]\s*,\s*\d{3,}(?:\.\d+)?,\s*[EWew]$/i.test(cleaned)) return 'ddm';
  return 'dd';
}

function formatDecimal(value) {
  return value.toFixed(10).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

export function convertDmsToDecimalDegrees(dmsInput) {
  const parts = [...dmsInput.matchAll(/([+-]?\d+(?:\.\d+)?)\s*°\s*(\d+(?:\.\d+)?)\s*['′]\s*(\d+(?:\.\d+)?)\s*(?:["″]|$)\s*([NSEW])/gi)];
  if (parts.length === 0) throw new Error('Malformed DMS coordinate');

  return parts.map(match => {
    const degrees = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const explicitSign = match[1].startsWith('-');
    const hemisphere = match[4].toUpperCase();

    if (minutes >= 60 || seconds >= 60) throw new Error('Malformed DMS minutes or seconds');
    if (explicitSign && (hemisphere === 'N' || hemisphere === 'S' || hemisphere === 'E' || hemisphere === 'W')) {
      throw new Error('Contradictory sign and hemisphere in DMS coordinate');
    }

    let value = Math.abs(degrees) + (minutes / 60) + (seconds / 3600);
    if (hemisphere === 'S' || hemisphere === 'W') value = -value;
    if (hemisphere === 'N' && explicitSign) throw new Error('Contradictory sign and hemisphere in DMS coordinate');

    return validateCoordinate(value, hemisphere === 'N' || hemisphere === 'S' ? 'latitude' : 'longitude');
  });
}

export function convertDdmToDecimalDegrees(ddmInput) {
  const parts = ddmInput.split(',').map(value => value.trim());
  if (parts.length !== 4) throw new Error('Malformed Degrees and Decimal Minutes coordinate');

  const [latitudeRaw, latitudeHemisphere, longitudeRaw, longitudeHemisphere] = parts;
  const latitude = convertNmeaLat(`${latitudeRaw},${latitudeHemisphere}`);
  const longitude = convertNmeaLon(`${longitudeRaw},${longitudeHemisphere}`);
  if (latitude === null || longitude === null) throw new Error('Malformed Degrees and Decimal Minutes coordinate');
  return { latitude, longitude };
}

export function parseDecimalDegrees(input) {
  const cleaned = cleanCoordinateInput(input);
  if (cleaned.startsWith(',')) {
    const longitudeText = cleaned.slice(1).trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(longitudeText)) {
      throw new Error('Malformed longitude-only coordinate');
    }
    const longitude = validateCoordinate(Number(longitudeText), 'longitude');
    return { latitude: null, longitude, normalized: `,${formatDecimal(longitude)}` };
  }

  const parts = cleaned.split(',').map(value => value.trim());
  if (parts.length === 1) {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(parts[0])) throw new Error('Malformed decimal coordinate');
    const latitude = validateCoordinate(Number(parts[0]), 'latitude');
    return { latitude, longitude: null, normalized: formatDecimal(latitude) };
  }

  if (parts.length !== 2) throw new Error('Malformed decimal coordinate pair');
  if (!parts[0] || !parts[1]) throw new Error('Malformed decimal coordinate pair');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(parts[0]) ||
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(parts[1])) {
    throw new Error('Malformed decimal coordinate pair');
  }

  const latitude = validateCoordinate(Number(parts[0]), 'latitude');
  const longitude = validateCoordinate(Number(parts[1]), 'longitude');
  return {
    latitude,
    longitude,
    normalized: `${formatDecimal(latitude)}, ${formatDecimal(longitude)}`
  };
}

export function normalizeCoordinateInput(input) {
  const cleaned = cleanCoordinateInput(input);
  const format = detectCoordinateFormat(cleaned);

  if (format === 'dms') {
    const coordinates = convertDmsToDecimalDegrees(cleaned);
    if (coordinates.length === 1) {
      const hemisphereMatch = cleaned.match(/([NSEW])\s*$/i);
      const hemisphere = hemisphereMatch?.[1]?.toUpperCase();
      if (hemisphere === 'N' || hemisphere === 'S') {
        const latitude = coordinates[0];
        return { latitude, longitude: null, normalized: formatDecimal(latitude) };
      }
      if (hemisphere === 'E' || hemisphere === 'W') {
        const longitude = coordinates[0];
        return {
          latitude: null,
          longitude,
          normalized: `,${formatDecimal(longitude)}`
        };
      }
    }
    if (coordinates.length === 2) {
      const [latitude, longitude] = coordinates;
      return {
        latitude,
        longitude,
        normalized: `${formatDecimal(latitude)}, ${formatDecimal(longitude)}`
      };
    }
    throw new Error('Enter one valid coordinate or a latitude and longitude pair');
  }

  if (format === 'ddm') {
    const converted = convertDdmToDecimalDegrees(cleaned);
    return {
      latitude: converted.latitude,
      longitude: converted.longitude,
      normalized: `${formatDecimal(converted.latitude)}, ${formatDecimal(converted.longitude)}`
    };
  }

  return parseDecimalDegrees(cleaned);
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
