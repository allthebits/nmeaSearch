import { logger } from '../utils/logger.js';
import { localStorageService } from '../services/localStorageService.js';
import { bootstrap } from '../utils/bootstrap-helper.js';
import { gpsQueryHistory } from './gps-query-history.js';
import { normalizeCoordinateInput } from '../utils/gpsUtils.js';

const DATE_OPERATORS = [
  ['eq', '='],
  ['lt', '<'],
  ['lte', '<='],
  ['gte', '>='],
  ['gt', '>']
];

const TEXT_OPERATORS = [
  ['eq', 'Equals'],
  ['ne', 'Not Equals'],
  ['contains', 'Contains'],
  ['starts', 'Starts With'],
  ['ends', 'Ends With']
];

export function getGpsQueryLimit() {
  const limitValue = document.getElementById('gps-query-limit')?.value ?? '2000';
  const limit = Number(limitValue);
  if (!Number.isInteger(limit) || (limit !== -1 && limit < 1)) {
    throw new Error('GPS query limit must be -1 or a positive whole number');
  }
  return limit;
}

const FILTERS = {
  date: { label: 'Date', field: 'nmea_date', inputId: 'nmea_date', compareId: 'nmea_compare', type: 'date', group: 'when' },
  time: { label: 'Time', field: 'nmea_time', inputId: 'nmea_time', compareId: 'gps-time-compare', type: 'time', group: 'when' },
  state: { label: 'State', field: 'state', inputId: 'state', compareId: 'gps-state-compare', type: 'state', group: 'where' },
  town: { label: 'Town', field: 'town', inputId: 'town', compareId: 'gps-town-compare', type: 'text', group: 'where', maxLength: 16 },
  county: { label: 'County', field: 'county', inputId: 'gps-county', compareId: 'gps-county-compare', type: 'text', group: 'where' },
  postcode: { label: 'Postcode', field: 'postcode', inputId: 'postcode', compareId: 'gps-postcode-compare', type: 'text', group: 'where', maxLength: 6 },
  speed: { label: 'Speed', field: 'speed_mph', inputId: 'speed', compareId: 'nmea_speed_compare', type: 'number', group: 'movement' },
  elevation: { label: 'Elevation (ft)', field: 'elevation_feet', inputId: 'gps-elevation', compareId: 'gps-elevation-compare', type: 'number', group: 'movement' },
  road: { label: 'Road', field: 'road', inputId: 'gps-road', compareId: 'gps-road-compare', type: 'text', group: 'address' },
  class: { label: 'Class', field: 'class', inputId: 'gps-class', compareId: 'gps-class-compare', type: 'text', group: 'address' },
  type: { label: 'Type', field: 'type', inputId: 'gps-type', compareId: 'gps-type-compare', type: 'text', group: 'address' },
  id: { label: 'Record ID', field: 'id', inputId: 'gps-record-id', compareId: 'gps-record-id-compare', type: 'number', group: 'more' },
  osmId: { label: 'OSM ID', field: 'osm_id', inputId: 'gps-osm-id', compareId: 'gps-osm-id-compare', type: 'number', group: 'more' },
  osmType: { label: 'OSM Type', field: 'osm_type', inputId: 'gps-osm-type', compareId: 'gps-osm-type-compare', type: 'text', group: 'more' },
  latitude: { label: 'Latitude', field: 'latitude', inputId: 'gps-latitude', compareId: 'gps-latitude-compare', type: 'number', group: 'more' },
  longitude: { label: 'Longitude', field: 'longitude', inputId: 'gps-longitude', compareId: 'gps-longitude-compare', type: 'number', group: 'more' }
};

const FORM_INPUT_IDS = [
  ...Object.values(FILTERS).flatMap(filter => [filter.inputId, filter.compareId]),
  'gps-latitude-longitude',
  'gps-meters-within'
];
const EXTRA_TAGS_STORAGE_KEY = 'gps.extraTags';

function renderComparator(filter) {
  const operators = filter.type === 'text' || filter.type === 'state'
    ? TEXT_OPERATORS
    : DATE_OPERATORS;
  return `
    <select class="form-select form-select-sm gps-filter-compare" id="${filter.compareId}" aria-label="${filter.label} comparison">
      ${operators.map(([value, label]) => `<option value="${value}"${value === 'eq' ? ' selected' : ''}>${label}</option>`).join('')}
    </select>
  `;
}

function renderInput(filter) {
  if (filter.type === 'state') {
    return `<select class="form-select form-select-sm gps-filter-value" id="${filter.inputId}" aria-label="${filter.label}"><option value="">All states</option></select>`;
  }

  const inputType = filter.type === 'date' || filter.type === 'time'
    ? filter.type
    : filter.type === 'number' ? 'number' : 'text';
  const step = filter.type === 'time' ? ' step="1"' : filter.type === 'number' ? ' step="any"' : '';
  const maxLength = filter.maxLength ? ` maxlength="${filter.maxLength}"` : '';
  const placeholder = filter.type === 'text' ? ` placeholder="${filter.label}"` : '';
  return `<input class="form-control form-control-sm gps-filter-value" id="${filter.inputId}" type="${inputType}"${step}${maxLength}${placeholder} aria-label="${filter.label}">`;
}

function renderFilter(key) {
  const filter = FILTERS[key];
  return `
    <div class="gps-filter">
      <label class="form-label small mb-1" for="${filter.inputId}">${filter.label}</label>
      <div class="gps-filter-controls">
        ${renderComparator(filter)}
        ${renderInput(filter)}
      </div>
    </div>
  `;
}

function renderSection(title, keys, className = '') {
  return `
    <section class="gps-query-section ${className}">
      <h3 class="gps-query-section-title">${title}</h3>
      <div class="gps-filter-grid">${keys.map(renderFilter).join('')}</div>
    </section>
  `;
}

export const gpsSearchFormBuilder = {
  host: null,
  form: null,
  queryOverride: null,

  mount(host) {
    if (!host) throw new Error('GPS search form host was not found');
    this.host = host;
    host.innerHTML = `
      <form id="gps-query-builder-form" class="gps-query-builder" novalidate>
        <div class="gps-query-sections">
          ${renderSection('WHEN', ['date', 'time'], 'gps-query-when')}
          ${renderSection('WHERE', ['state', 'town', 'county', 'postcode'], 'gps-query-where')}
          ${renderSection('MOVEMENT', ['speed', 'elevation'], 'gps-query-movement')}
          ${renderSection('ADDRESS', ['road', 'class', 'type'], 'gps-query-address')}
        </div>
        <details class="gps-more-filters mt-2">
          <summary>More Filters</summary>
          ${renderSection('ADVANCED FILTERS', ['id', 'osmId', 'osmType', 'latitude', 'longitude'])}
          <section class="gps-query-section">
            <h3 class="gps-query-section-title">OSM ATTRIBUTES</h3>
            <p class="small mb-1">Extra tags: all added conditions must match. Values are exact and case-sensitive.</p>
            <div class="gps-extra-tags-list"></div>
            <button type="button" class="btn btn-outline-secondary btn-sm mt-1 gps-add-extra-tag">Add tag condition</button>
          </section>
        </details>
        <details class="gps-filter-section gps-more-filters mt-2">
          <summary>GPS Filters</summary>
          <section class="gps-query-section gps-coordinate-section">
            <h3 class="gps-query-section-title">COORDINATES</h3>
            <div class="gps-filter-grid gps-coordinate-grid">
              <div class="gps-filter">
                <label class="form-label small mb-1" for="gps-latitude-longitude">Latitude / Longitude</label>
                <input class="form-control form-control-sm gps-filter-value" id="gps-latitude-longitude"
                  type="text" maxlength="40" placeholder="44.289844, -71.273251"
                  aria-label="Latitude and longitude">
              </div>
              <div class="gps-filter">
                <label class="form-label small mb-1" for="gps-meters-within">Meters within</label>
                <input class="form-control form-control-sm gps-filter-value" id="gps-meters-within"
                  type="text" maxlength="6" inputmode="numeric" title="Number of Meters within the latitude and longitude"
                  aria-label="Meters within the latitude and longitude">
              </div>
            </div>
          </section>
        </details>
      </form>
    `;
    this.form = host.querySelector('#gps-query-builder-form');
  },

  init() {
    if (!this.form) throw new Error('GPS search form builder has not been mounted');

    logger.info('Initializing GPS Search Form Builder');
    this.migrateLegacyLocationComparator();
    localStorageService.bindInputs('gps', ['gps-query-limit']);
    localStorageService.bindInputs('gps', FORM_INPUT_IDS);
    document.getElementById('gps-latitude-longitude')
      ?.addEventListener('blur', event => {
        const input = event.target;
        if (!input.value.trim()) return;
        try {
          input.value = normalizeCoordinateInput(input.value).normalized;
          this.clearQueryOverride();
        } catch (error) {
          logger.error('Unable to parse GPS coordinate input', error);
          this.showModalMessage(error.message);
        }
      });
    this.restoreExtraTags();
    this.form.querySelector('.gps-add-extra-tag').addEventListener('click', () => {
      this.addExtraTag();
      this.saveExtraTags();
      this.clearQueryOverride();
    });
    this.form.querySelector('.gps-extra-tags-list').addEventListener('click', event => {
      const button = event.target.closest('.gps-remove-extra-tag');
      if (!button) return;
      button.closest('.gps-extra-tag').remove();
      if (!this.form.querySelector('.gps-extra-tag')) this.addExtraTag();
      this.saveExtraTags();
      this.clearQueryOverride();
    });
    this.form.querySelector('.gps-extra-tags-list').addEventListener('input', () => this.saveExtraTags());
    this.form.querySelector('.gps-extra-tags-list').addEventListener('change', event => {
      if (event.target.matches('.gps-extra-tag-mode')) {
        event.target.closest('.gps-extra-tag').querySelector('.gps-extra-tag-value').disabled = event.target.value === 'exists';
      }
      this.saveExtraTags();
    });
    this.form.addEventListener('input', () => this.clearQueryOverride());
    this.form.addEventListener('change', () => this.clearQueryOverride());

    gpsQueryHistory.init({
      onSelect: query => this.setQuery(query),
      getCurrentQuery: () => this.getQuery(),
      onClearCurrent: () => this.clearQueryOverride()
    });

    document.getElementById('gps-sql-button')
      ?.addEventListener('click', () => this.showGeneratedSQL());
    document.getElementById('gps-clear-all-button')
      ?.addEventListener('click', () => this.clear());
  },

  getQuery() {
    return this.queryOverride ?? this.generateSQL();
  },

  getFormValues() {
    return {
      ...Object.fromEntries(
        Object.entries(FILTERS).map(([key, filter]) => [
          key,
          {
            value: document.getElementById(filter.inputId)?.value ?? '',
            compare: document.getElementById(filter.compareId)?.value ?? 'eq'
          }
        ])
      ),
      extraTags: this.getExtraTags()
    };
  },

  addExtraTag({ key = '', mode = 'exists', value = '' } = {}) {
    const row = document.createElement('div');
    row.className = 'gps-extra-tag';
    row.innerHTML = `
      <input type="text" class="form-control form-control-sm gps-extra-tag-key" placeholder="Tag key (e.g. bridge)" aria-label="Extra tag key">
      <select class="form-select form-select-sm gps-extra-tag-mode" aria-label="Extra tag condition">
        <option value="exists">Key exists</option>
        <option value="equals">Value equals</option>
      </select>
      <input type="text" class="form-control form-control-sm gps-extra-tag-value" placeholder="Exact value" aria-label="Extra tag value">
      <button type="button" class="btn btn-outline-secondary btn-sm gps-remove-extra-tag" aria-label="Remove tag condition">Remove</button>
    `;
    row.querySelector('.gps-extra-tag-key').value = key;
    row.querySelector('.gps-extra-tag-mode').value = mode;
    const valueInput = row.querySelector('.gps-extra-tag-value');
    valueInput.value = value;
    valueInput.disabled = mode === 'exists';
    this.form.querySelector('.gps-extra-tags-list').appendChild(row);
  },

  getExtraTags() {
    return [...this.form.querySelectorAll('.gps-extra-tag')].map(row => ({
      key: row.querySelector('.gps-extra-tag-key').value,
      mode: row.querySelector('.gps-extra-tag-mode').value,
      value: row.querySelector('.gps-extra-tag-value').value
    }));
  },

  saveExtraTags() {
    localStorageService.setItem(EXTRA_TAGS_STORAGE_KEY, JSON.stringify(this.getExtraTags()));
  },

  restoreExtraTags() {
    const saved = localStorageService.getItem(EXTRA_TAGS_STORAGE_KEY);
    if (saved !== null) {
      let tags;
      try {
        tags = JSON.parse(saved);
        if (!Array.isArray(tags) || !tags.every(tag =>
          tag && typeof tag.key === 'string' && typeof tag.value === 'string' &&
          (tag.mode === 'exists' || tag.mode === 'equals')
        )) throw new Error('Invalid saved extra tag conditions');
      } catch (error) {
        logger.error('Unable to restore extra tag conditions', error);
        this.addExtraTag();
        return;
      }
      tags.forEach(tag => this.addExtraTag(tag));
    }
    if (!this.form.querySelector('.gps-extra-tag')) this.addExtraTag();
  },

  setQuery(query) {
    this.queryOverride = query;
  },

  clearQueryOverride() {
    this.queryOverride = null;
    gpsQueryHistory.clearSelection();
  },

  saveQueryToHistory(query) {
    gpsQueryHistory.saveQueryToHistory(query);
  },

  getQueryHistory() {
    return gpsQueryHistory.getQueryHistory();
  },

  renderQueryHistory(history) {
    gpsQueryHistory.renderQueryHistory(history);
  },

  clear() {
    this.form.reset();
    this.form.querySelector('.gps-extra-tags-list').replaceChildren();
    this.addExtraTag();
    document.getElementById('gps-query-limit').value = '2000';
    this.queryOverride = null;
    localStorageService.removeItem('gps.gps-query-limit');
    FORM_INPUT_IDS.forEach(id => localStorageService.removeItem(`gps.${id}`));
    localStorageService.removeItem(EXTRA_TAGS_STORAGE_KEY);
    localStorageService.removeItem('gps.gps-extra-tags');
    localStorageService.removeItem('gps.gps-extra-tags-compare');
    gpsQueryHistory.clearSelection();
  },

  migrateLegacyLocationComparator() {
    if (localStorageService.getItem('gps.nmea_location_compare') !== 'like') return;

    ['gps-state-compare', 'gps-town-compare', 'gps-county-compare', 'gps-postcode-compare']
      .forEach(id => {
        const key = `gps.${id}`;
        if (localStorageService.getItem(key) === null) {
          localStorageService.setItem(key, 'contains');
        }
      });
  },

  generateSQL() {
    const conditions = [];
    const combinedCoordinateInput = document.getElementById('gps-latitude-longitude')?.value.trim() ?? '';
    let combinedCoordinates = null;

    if (combinedCoordinateInput) {
      try {
        combinedCoordinates = normalizeCoordinateInput(combinedCoordinateInput);
      } catch (error) {
        throw new Error(`Invalid Latitude / Longitude: ${error.message}`);
      }
    }

    const metersInput = document.getElementById('gps-meters-within')?.value.trim() ?? '';
    let meters = null;
    if (metersInput) {
      if (!/^[1-9]\d*$/.test(metersInput)) {
        throw new Error('Meters within must be a positive whole number');
      }
      meters = Number(metersInput);
      if (!Number.isSafeInteger(meters)) {
        throw new Error('Meters within must be a positive whole number');
      }
    }

    let standaloneCoordinateUsed = false;

    for (const filter of Object.values(FILTERS)) {
      const value = document.getElementById(filter.inputId)?.value.trim();
      if (!value) continue;
      if (combinedCoordinates && (filter.inputId === 'gps-latitude' || filter.inputId === 'gps-longitude')) continue;
      if (filter.inputId === 'gps-latitude' || filter.inputId === 'gps-longitude') {
        standaloneCoordinateUsed = true;
      }

      const operator = document.getElementById(filter.compareId)?.value ?? 'eq';
      if (filter.type === 'text' || filter.type === 'state') {
        conditions.push(this.createTextCondition(filter.field, operator, value));
      } else if (filter.type === 'number') {
        if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value) || !Number.isFinite(Number(value))) {
          throw new Error(`${filter.label} must be a valid number`);
        }
        conditions.push(`${filter.field} ${this.getSqlOperator(operator)} ${value}`);
      } else {
        conditions.push(`${filter.field} ${this.getSqlOperator(operator)} '${this.escapeSqlText(value)}'`);
      }
    }

    if (meters !== null &&
        !standaloneCoordinateUsed &&
        !combinedCoordinates) {
      throw new Error('Meters within requires both latitude and longitude');
    }

    for (const tag of this.getExtraTags()) {
      const key = tag.key.trim();
      if (!key) {
        if (tag.mode === 'equals' && tag.value !== '') {
          throw new Error('Enter a key for each extra tag condition');
        }
        continue;
      }
      if (tag.mode === 'exists') {
        conditions.push(`extratags ? ${this.sqlEscapeString(key)}`);
      } else if (tag.mode === 'equals') {
        conditions.push(`extratags @> ${this.sqlEscapeString(JSON.stringify({ [key]: tag.value }))}`);
      } else {
        throw new Error(`Unsupported extra tag condition: ${tag.mode}`);
      }
    }

    if (combinedCoordinates) {
      if (combinedCoordinates.latitude !== null && combinedCoordinates.longitude !== null) {
        if (meters !== null) {
          conditions.push(
            `ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(${combinedCoordinates.longitude}, ${combinedCoordinates.latitude}), 4326)::geography, ${meters})`
          );
        } else {
          conditions.push(`latitude = ${combinedCoordinates.latitude}`);
          conditions.push(`longitude = ${combinedCoordinates.longitude}`);
        }
      } else if (combinedCoordinates.latitude !== null) {
        conditions.push(`latitude = ${combinedCoordinates.latitude}`);
      } else if (combinedCoordinates.longitude !== null) {
        conditions.push(`longitude = ${combinedCoordinates.longitude}`);
      }
    }

    const sql = 'SELECT * FROM nmea_enriched_view';
    const limit = getGpsQueryLimit();
    return `${sql}${conditions.length ? `\nWHERE ${conditions.join('\n  AND ')}` : ''}${limit === -1 ? '' : `\nLIMIT ${limit}`}`;
  },

  createTextCondition(field, operator, value) {
    const escapedValue = this.escapeSqlText(value);
    const expression = operator === 'contains' || operator === 'starts' || operator === 'ends'
      ? `${field} ILIKE '${operator === 'starts' ? '' : '%'}${escapedValue}${operator === 'ends' ? '' : '%'}'`
      : `${field} ${this.getSqlOperator(operator)} '${escapedValue}'`;
    return expression;
  },

  getSqlOperator(operator) {
    const operators = {
      eq: '=',
      ne: '<>',
      lt: '<',
      lte: '<=',
      gte: '>=',
      gt: '>'
    };
    const sqlOperator = operators[operator];
    if (!sqlOperator) throw new Error(`Unsupported comparison operator: ${operator}`);
    return sqlOperator;
  },

  escapeSqlText(value) {
    return value.replace(/'/g, "''");
  },

  sqlEscapeString(value) {
    if (!value.includes('\\')) return `'${this.escapeSqlText(value)}'`;

    // Dollar quoting preserves backslashes regardless of standard_conforming_strings.
    let delimiter = '$tag$';
    let suffix = 0;
    while (value.includes(delimiter)) delimiter = `$tag${++suffix}$`;
    return `${delimiter}${value}${delimiter}`;
  },

  showGeneratedSQL() {
    let sql;
    try {
      sql = this.getQuery();
    } catch (error) {
      logger.error('Unable to generate GPS search SQL', error);
      this.showModalMessage(error.message);
      return;
    }

    const modalElement = document.createElement('div');
    modalElement.className = 'modal fade';
    modalElement.tabIndex = -1;
    modalElement.setAttribute('aria-labelledby', 'gps-generated-sql-title');
    modalElement.setAttribute('aria-hidden', 'true');
    modalElement.innerHTML = `
      <div class="modal-dialog modal-lg modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title fs-5" id="gps-generated-sql-title">Generated SQL</h2>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body">
            <textarea class="form-control gps-generated-sql-textarea" aria-label="Generated SQL"></textarea>
            <div class="gps-generated-sql-status small mt-2" role="status" aria-live="polite"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline-secondary gps-copy-sql-button">Copy SQL</button>
            <button type="button" class="btn btn-primary" data-bs-dismiss="modal">Close</button>
          </div>
        </div>
      </div>
    `;

    const textarea = modalElement.querySelector('.gps-generated-sql-textarea');
    textarea.value = sql;
    document.body.appendChild(modalElement);

    if (!bootstrap.Modal) {
      modalElement.remove();
      throw new Error('Bootstrap Modal is unavailable');
    }

    const modal = new bootstrap.Modal(modalElement);
    modalElement.querySelector('.gps-copy-sql-button')
      .addEventListener('click', () => this.copySQL(textarea, modalElement));
    modalElement.addEventListener('hidden.bs.modal', () => {
      modal.dispose();
      modalElement.remove();
    }, { once: true });
    modal.show();
    textarea.focus();
  },

  async copySQL(textarea, modalElement) {
    const status = modalElement.querySelector('.gps-generated-sql-status');
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable in this browser context');
      }
      await navigator.clipboard.writeText(textarea.value);
      status.textContent = 'SQL copied to clipboard.';
    } catch (error) {
      logger.error('Unable to copy generated GPS SQL', error);
      status.textContent = 'Unable to copy SQL. Select the text and copy it manually.';
      status.classList.add('text-danger');
    }
  },

  showModalMessage(message) {
    if (!bootstrap.Modal) {
      throw new Error('Bootstrap Modal is unavailable');
    }

    const modalElement = document.createElement('div');
    modalElement.className = 'modal fade';
    modalElement.tabIndex = -1;
    modalElement.innerHTML = `
      <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content">
          <div class="modal-header">
            <h2 class="modal-title fs-5">Unable to Generate SQL</h2>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body"></div>
          <div class="modal-footer">
            <button type="button" class="btn btn-primary" data-bs-dismiss="modal">Close</button>
          </div>
        </div>
      </div>
    `;
    modalElement.querySelector('.modal-body').textContent = message;
    document.body.appendChild(modalElement);
    const modal = new bootstrap.Modal(modalElement);
    modalElement.addEventListener('hidden.bs.modal', () => {
      modal.dispose();
      modalElement.remove();
    }, { once: true });
    modal.show();
  }
};
