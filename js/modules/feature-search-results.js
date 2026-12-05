import { logger } from '../utils/logger.js';
import {
  createBrowserFileLink,
  createFileLink,
  loadGpsResultsConfiguration,
  rewriteFilename
} from './gps-search-results.js';
import { showLinkPopup } from './link-popup.js';

const PAGE_SIZES = new Set([100, 500, 1000, 1500]);
const COLUMN_COUNT = 12;
const recordCountFormatter = new Intl.NumberFormat('en-US');

export function formatGpsPoint(latitude, longitude) {
  if (latitude == null || longitude == null) return '';
  return `lat=${latitude}&lon=${longitude}`;
}

export function getPathBasename(path) {
  if (typeof path !== 'string' || !path.trim()) return '';
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? '';
}

export function createNmeaPopupSections(result) {
  return [
    {
      name: 'Feature',
      fields: [
        { name: 'Display Name', value: result.display_name },
        { name: 'Detected Name', value: result.detected_name },
        { name: 'Frame #', value: result.source_frame_number },
        { name: 'Storage', value: result.storage_state },
        { name: 'NMEA Match', value: result.nmea_match_method },
        { name: 'Delta ms', value: result.nmea_time_delta_ms }
      ]
    },
    {
      name: 'Classification',
      fields: [
        { name: 'Model name', value: result.model_name },
        { name: 'Model version', value: result.model_version },
        { name: 'Model type', value: result.model_type },
        { name: 'Inference status', value: result.inference_status }
      ]
    },
    {
      name: 'Location',
      fields: [
        { name: 'Speed', value: result.speed_mph },
        { name: 'State', value: result.state },
        { name: 'Town', value: result.town },
        { name: 'County', value: result.county },
        { name: 'Postcode', value: result.postcode },
        { name: 'Road', value: result.road }
      ]
    }
  ];
}

function compareValues(left, right) {
  if (left == null && right == null) return 0;
  if (left == null) return -1;
  if (right == null) return 1;
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber;
  }
  return String(left).localeCompare(String(right), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

export function createFrameResultRenderer(
  documentObject = globalThis.document,
  popup = showLinkPopup
) {
  let currentResults = null;
  let currentPage = 1;
  let sortConfig = { column: null, direction: 1 };

  function getElements() {
    return {
      table: documentObject.getElementById('feature-search-table'),
      tbody: documentObject.querySelector('#feature-search-table tbody'),
      pageSize: documentObject.getElementById('feature-page-size'),
      pageStatus: documentObject.getElementById('feature-page-status'),
      previous: documentObject.getElementById('feature-previous-page'),
      next: documentObject.getElementById('feature-next-page')
    };
  }

  function getPageSize() {
    const { pageSize } = getElements();
    const value = Number(pageSize?.value ?? 100);
    return PAGE_SIZES.has(value) ? value : 100;
  }

  function updatePagination(rowCount) {
    const { pageSize, pageStatus, previous, next } = getElements();
    const pageCount = Math.max(1, Math.ceil(rowCount / getPageSize()));
    currentPage = Math.min(currentPage, pageCount);
    if (pageStatus) pageStatus.textContent = `Page ${currentPage} of ${pageCount}`;
    if (previous) previous.disabled = currentPage <= 1;
    if (next) next.disabled = currentPage >= pageCount;
    if (pageSize) pageSize.disabled = rowCount === 0;
  }

  function setRecordCount(count, totalCount = count) {
    const element = documentObject.getElementById('stat-records-count');
    if (!element) return;
    element.textContent =
      `${recordCountFormatter.format(BigInt(count))} of `
      + `${recordCountFormatter.format(BigInt(totalCount))}`;
  }

  function getSortedRows(rows) {
    const sortedRows = [...rows];
    if (!sortConfig.column) return sortedRows;
    sortedRows.sort((left, right) =>
      compareValues(left?.[sortConfig.column], right?.[sortConfig.column])
        * sortConfig.direction
    );
    return sortedRows;
  }

  function createPathContent(originalPath, configuration) {
    if (typeof originalPath !== 'string' || !originalPath.trim()) return '';
    const basename = getPathBasename(originalPath);
    const transformedPath = rewriteFilename(
      originalPath,
      configuration.filenameRewriteRules
    );
    if (!transformedPath) return basename;
    const link = createFileLink(transformedPath, documentObject);
    if (!link) return basename;
    link.textContent = basename;
    link.className = 'gps-filename-link';
    return link;
  }

  function createImagePathContent(originalPath, configuration) {
    if (typeof originalPath !== 'string' || !originalPath.trim()) return '';
    const basename = getPathBasename(originalPath);
    const transformedPath = rewriteFilename(
      originalPath,
      configuration.filenameRewriteRules
    );
    const browserTarget = transformedPath || originalPath;
    const link = createBrowserFileLink(
      browserTarget,
      basename,
      documentObject
    );
    return link ?? basename;
  }

  function appendCell(row, value, fullPath) {
    const cell = documentObject.createElement('td');
    if (fullPath !== undefined) cell.dataset.fullPath = fullPath ?? '';
    if (value?.nodeType === 1) {
      cell.appendChild(value);
    } else {
      cell.textContent = value ?? '';
    }
    row.appendChild(cell);
  }

  function createNmeaIdContent(result) {
    const id = result.nmea_id ?? result.id;
    if (id == null) return '';
    const link = documentObject.createElement('a');
    link.href = '#';
    link.className = 'feature-nmea-detail-link';
    link.textContent = String(id);
    link.addEventListener('click', event => {
      event.preventDefault();
      popup({
        title: `NMEA Record ${id}`,
        mode: 'sections',
        sections: createNmeaPopupSections(result)
      });
    });
    return link;
  }

  function createRow(result, configuration) {
    const row = documentObject.createElement('tr');
    row.dataset.featureResult = JSON.stringify(result);

    appendCell(row, createNmeaIdContent(result));
    appendCell(row, result.nmea_date);
    appendCell(row, result.nmea_time);
    appendCell(
      row,
      formatGpsPoint(result.latitude, result.longitude)
    );
    appendCell(row, result.elevation_feet);
    appendCell(
      row,
      createPathContent(result.full_path, configuration),
      result.full_path ?? ''
    );
    appendCell(
      row,
      createImagePathContent(result.storage_path, configuration),
      result.storage_path ?? ''
    );
    appendCell(row, result.video_frame_id);
    appendCell(row, result.video_offset_ms);
    appendCell(row, result.feature_name);
    appendCell(row, result.category);
    appendCell(row, result.confidence);
    return row;
  }

  function renderEmpty(tbody, totalRecordCount = 0) {
    setRecordCount(0, totalRecordCount);
    const row = documentObject.createElement('tr');
    const cell = documentObject.createElement('td');
    cell.colSpan = COLUMN_COUNT;
    cell.textContent = 'No feature-search results';
    row.appendChild(cell);
    tbody.replaceChildren(row);
    updatePagination(0);
  }

  function renderPage() {
    const { tbody } = getElements();
    if (!tbody) return;
    if (!currentResults?.rows?.length) {
      renderEmpty(tbody, currentResults?.TotalRecordCount ?? 0);
      return;
    }

    const configuration = loadGpsResultsConfiguration();
    const rows = getSortedRows(currentResults.rows);
    const pageStart = (currentPage - 1) * getPageSize();
    const fragment = documentObject.createDocumentFragment();
    rows.slice(pageStart, pageStart + getPageSize()).forEach(result => {
      fragment.appendChild(createRow(result, configuration));
    });
    tbody.replaceChildren(fragment);
    updatePagination(rows.length);
  }

  return {
    beginSearch() {
      const { tbody } = getElements();
      if (!tbody) return;
      const row = documentObject.createElement('tr');
      const cell = documentObject.createElement('td');
      cell.colSpan = COLUMN_COUNT;
      cell.textContent = 'Searching…';
      row.appendChild(cell);
      tbody.replaceChildren(row);
      updatePagination(0);
    },

    init() {
      const { table, pageSize, previous, next, tbody } = getElements();
      if (!table || !tbody) return;

      table.querySelectorAll('th[data-sort]').forEach(header => {
        header.addEventListener('click', () => {
          const column = header.dataset.sort;
          sortConfig = sortConfig.column === column
            ? { column, direction: sortConfig.direction * -1 }
            : { column, direction: 1 };
          currentPage = 1;
          table.querySelectorAll('th[data-sort]').forEach(item => {
            item.removeAttribute('aria-sort');
          });
          header.setAttribute(
            'aria-sort',
            sortConfig.direction === 1 ? 'ascending' : 'descending'
          );
          renderPage();
        });
      });
      pageSize?.addEventListener('change', () => {
        currentPage = 1;
        renderPage();
      });
      previous?.addEventListener('click', () => {
        currentPage = Math.max(1, currentPage - 1);
        renderPage();
      });
      next?.addEventListener('click', () => {
        currentPage += 1;
        renderPage();
      });
      renderEmpty(tbody);
    },

    render(results) {
      const { tbody } = getElements();
      if (!tbody) return;
      if (!results || !Array.isArray(results.rows)) {
        logger.error('Feature Search response did not contain a rows array');
        renderEmpty(tbody, results?.TotalRecordCount ?? 0);
        return;
      }
      currentResults = results;
      currentPage = 1;
      setRecordCount(
        results.rows.length,
        results.TotalRecordCount ?? results.rows.length
      );
      renderPage();
    },

    showError(message) {
      const container = documentObject.getElementById(
        'feature-search-results-container'
      );
      if (!container) return;
      container.querySelectorAll('.feature-search-error')
        .forEach(element => element.remove());
      const wrapper = documentObject.createElement('div');
      wrapper.className = 'col-12 feature-search-error';
      const alert = documentObject.createElement('div');
      alert.className = 'alert alert-danger mt-3';
      alert.setAttribute('role', 'alert');
      alert.textContent = message;
      wrapper.appendChild(alert);
      container.prepend(wrapper);
    }
  };
}

export const featureSearchResults = createFrameResultRenderer();
