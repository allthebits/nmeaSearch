import { logger } from '../utils/logger.js';
import { bootstrap } from '../utils/bootstrap-helper.js';
import { apiService } from '../services/apiService.js';
import { configService, ServiceType } from '../services/configService.js';
import { localStorageService } from '../services/localStorageService.js';
import { featureSearchResults } from './feature-search-results.js';
import { FEATURE_MOCK_DATA_001 } from '../mocks/feature-mock-data-001.js';
import {
  createFeatureFacetSql,
  createFeatureSearchCountSql,
  createFeatureSearchSql,
  getTotalRecordCount
} from './feature-search-query.js';

const HISTORY_KEY = 'feature.queryHistory';
const MAX_HISTORY = 20;
let queryOverride = null;
let initializingFacets = false;
let featureSearchInProgress = false;

export function formatSearchTime(elapsedMilliseconds) {
  const nonnegativeMilliseconds = Math.max(0, elapsedMilliseconds);
  const elapsedSeconds = Math.round(nonnegativeMilliseconds / 1000);
  if (nonnegativeMilliseconds <= 90_000) {
    return `${elapsedSeconds}s`;
  }
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function setSearchTime(elapsedMilliseconds) {
  const element = document.getElementById('stat-search-time-value');
  if (element) {
    element.textContent = formatSearchTime(elapsedMilliseconds);
  }
}

export async function runFeatureSearchLifecycle(
  execute,
  {
    button = document.getElementById('search-button'),
    renderer = featureSearchResults,
    now = () => performance.now(),
    updateSearchTime = setSearchTime
  } = {}
) {
  const startedAt = now();
  featureSearchInProgress = true;
  if (button) button.disabled = true;
  renderer.beginSearch();
  try {
    return await execute();
  } finally {
    updateSearchTime(now() - startedAt);
    featureSearchInProgress = false;
    if (button) button.disabled = false;
  }
}

function setSearchButtonState() {
  const activeFeatureTab = document.getElementById('feature-tab')
    ?.classList.contains('active');
  const searchButton = document.getElementById('search-button');
  if (!searchButton) return;
  searchButton.disabled = featureSearchInProgress;
  searchButton.title = activeFeatureTab
    ? 'Run Feature Search'
    : 'Run the Query';
}

function initializeCollapse() {
  const toggle = document.getElementById('feature-form-toggle');
  const body = document.getElementById('feature-form-body');
  if (!toggle || !body) return;

  toggle.addEventListener('click', event => {
    event.preventDefault();
    const collapsed = body.classList.toggle('collapsed');
    toggle.classList.toggle('collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute(
      'aria-label',
      collapsed ? 'Expand search form' : 'Collapse search form'
    );
    toggle.title = collapsed ? 'Expand search form' : 'Collapse search form';
    toggle.querySelector('span').textContent = collapsed ? '▼' : '▲';
  });
}

export function renderFeatureMockData(renderer = featureSearchResults) {
  renderer.render(FEATURE_MOCK_DATA_001);
}

export function getFeatureSearchFilters(documentObject = globalThis.document) {
  const selectedValues = id =>
    [...(documentObject.getElementById(id)?.selectedOptions ?? [])]
      .map(option => option.value)
      .filter(Boolean);
  return {
    features: selectedValues('feature-names'),
    categories: selectedValues('feature-categories'),
    confidence: documentObject.getElementById('feature-confidence')?.value ?? ''
  };
}

export function getFeatureQueryLimit(documentObject = globalThis.document) {
  const value = Number(
    documentObject.getElementById('feature-query-limit')?.value ?? 2000
  );
  if (!Number.isInteger(value) || (value !== -1 && value < 1)) {
    throw new Error('Feature query limit must be -1 or a positive whole number');
  }
  return value;
}

function getQueries() {
  if (queryOverride) return queryOverride;
  const filters = getFeatureSearchFilters();
  return {
    sql: createFeatureSearchSql(filters, getFeatureQueryLimit()),
    countSql: createFeatureSearchCountSql(filters)
  };
}

function getHistory() {
  const stored = localStorageService.getItem(HISTORY_KEY);
  if (!stored) return [];
  try {
    const history = JSON.parse(stored);
    if (!Array.isArray(history)) return [];
    return history.filter(item =>
      item && typeof item.sql === 'string' && typeof item.countSql === 'string'
    );
  } catch (error) {
    logger.error('Unable to parse Feature Search query history', error);
    return [];
  }
}

function renderHistory() {
  const select = document.getElementById('feature-query-history');
  if (!select) return;
  const history = getHistory();
  select.replaceChildren();
  const prompt = document.createElement('option');
  prompt.value = '';
  prompt.textContent = 'Select a saved query';
  select.appendChild(prompt);
  history.forEach((entry, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = entry.sql.replace(/\s+/g, ' ').slice(0, 100);
    select.appendChild(option);
  });
  document.getElementById('delete-feature-query-history').disabled =
    !select.value;
}

function saveHistory(queries) {
  const history = getHistory();
  history.unshift(queries);
  localStorageService.setItem(
    HISTORY_KEY,
    JSON.stringify(history.slice(0, MAX_HISTORY))
  );
  renderHistory();
}

export function createFeatureFacetOptions(rows, kind) {
  const values = rows
    .map(row => kind === 'feature'
      ? {
        value: row.feature_name,
        label: row.display_name || row.feature_name
      }
      : { value: row.category, label: row.category })
    .filter(option => option.value)
    .sort((left, right) => left.label.localeCompare(right.label));
  const unique = [...new Map(
    values.map(option => [option.value, option])
  ).values()];
  return unique;
}

function populateFacetSelect(select, rows, kind) {
  const unique = createFeatureFacetOptions(rows, kind);
  if (!select) return;
  select.replaceChildren();
  for (const optionValue of unique) {
    const option = document.createElement('option');
    option.value = optionValue.value;
    option.textContent = optionValue.label;
    select.appendChild(option);
  }
  if (!unique.length) {
    const option = document.createElement('option');
    option.textContent = 'No values found';
    option.disabled = true;
    select.appendChild(option);
  }
}

export async function loadFeatureFacets(
  api = apiService,
  documentObject = globalThis.document
) {
  if (initializingFacets) return;
  initializingFacets = true;
  try {
    const apiUrl = configService.getServiceUrl(ServiceType.PGAPI);
    const result = await api.searchGpsDatabase(apiUrl, createFeatureFacetSql());
    if (result?.error) {
      throw new Error(`Feature facets failed: ${result.error.text}`);
    }
    if (!Array.isArray(result?.rows)) {
      throw new Error('Feature facet response did not contain a rows array');
    }
    populateFacetSelect(
      documentObject.getElementById('feature-names'),
      result.rows,
      'feature'
    );
    populateFacetSelect(
      documentObject.getElementById('feature-categories'),
      result.rows,
      'category'
    );
  } catch (error) {
    logger.error('Unable to load Feature Search facets', error);
    featureSearchResults.showError(
      'Feature Search facets failed to load. Check the PGAPI connection and permissions.'
    );
  } finally {
    initializingFacets = false;
  }
}

function showGeneratedSql(sql) {
  const modalElement = document.createElement('div');
  modalElement.className = 'modal fade';
  modalElement.tabIndex = -1;
  modalElement.innerHTML = `
    <div class="modal-dialog modal-lg modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header">
          <h2 class="modal-title fs-5">Generated Feature Search SQL</h2>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body">
          <textarea class="form-control" rows="16" aria-label="Generated Feature Search SQL"></textarea>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-bs-dismiss="modal">Close</button>
        </div>
      </div>
    </div>
  `;
  modalElement.querySelector('textarea').value = sql;
  document.body.appendChild(modalElement);
  if (!bootstrap.Modal) {
    modalElement.remove();
    throw new Error('Bootstrap Modal is unavailable');
  }
  const modal = new bootstrap.Modal(modalElement);
  modalElement.addEventListener('hidden.bs.modal', () => {
    modal.dispose();
    modalElement.remove();
  }, { once: true });
  modal.show();
}

export async function handleFeatureSearch(
  api = apiService,
  renderer = featureSearchResults,
  documentObject = globalThis.document,
  now = () => performance.now()
) {
  const container = documentObject.getElementById(
    'feature-search-results-container'
  );
  container?.querySelectorAll('.feature-search-error')
    .forEach(error => error.remove());

  try {
    await runFeatureSearchLifecycle(async () => {
      const queries = getQueries();
      await executeFeatureSearch(queries, api, renderer);
      saveHistory(queries);
    }, {
      button: documentObject.getElementById('search-button'),
      renderer,
      now
    });
  } catch (error) {
    logger.error('Feature Search failed', error);
    renderer.showError(
      error.message?.startsWith('Feature count query failed:')
        || error.message?.startsWith('Feature search query failed:')
        ? 'Feature Search failed. Please check your connection and configuration.'
        : error.message || 'Feature Search failed.'
    );
  }
}

export async function executeFeatureSearch(
  queries,
  api = apiService,
  renderer = featureSearchResults
) {
  const apiUrl = configService.getServiceUrl(ServiceType.PGAPI);
  const countResults = await api.searchGpsDatabase(apiUrl, queries.countSql);
  if (countResults?.error) {
    throw new Error(`Feature count query failed: ${countResults.error.text}`);
  }
  const totalRecordCount = getTotalRecordCount(countResults);
  const searchResults = await api.searchGpsDatabase(apiUrl, queries.sql);
  if (searchResults?.error) {
    throw new Error(`Feature search query failed: ${searchResults.error.text}`);
  }
  if (!Array.isArray(searchResults?.rows)) {
    throw new Error('Feature search response did not contain a rows array');
  }
  renderer.render({
    ...searchResults,
    TotalRecordCount: totalRecordCount
  });
  return searchResults;
}

export function initFeatureSearch() {
  const pane = document.getElementById('feature-pane');
  if (!pane) throw new Error('Feature Search pane was not found');

  logger.info('Initializing Feature Search Module');
  featureSearchResults.init();
  initializeCollapse();
  renderHistory();
  void loadFeatureFacets();

  document.querySelectorAll('#nmeaTabs [data-bs-toggle="tab"]')
    .forEach(tab => {
      tab.addEventListener('shown.bs.tab', setSearchButtonState);
    });
  document.getElementById('feature-clear-all-button')
    ?.addEventListener('click', () => {
      document.getElementById('feature-query-limit').value = '2000';
      document.getElementById('feature-names').selectedIndex = -1;
      document.getElementById('feature-categories').selectedIndex = -1;
      document.getElementById('feature-confidence').value = '';
      const history = document.getElementById('feature-query-history');
      if (history) history.value = '';
      queryOverride = null;
      featureSearchResults.render({
        rows: [],
        count: 0,
        TotalRecordCount: 0
      });
    });
  document.getElementById('feature-mock-data-button')
    ?.addEventListener('click', () => {
      logger.info('Rendering Feature-Mock-Data-001');
      renderFeatureMockData();
    });
  document.getElementById('feature-sql-button')
    ?.addEventListener('click', () => {
      try {
        showGeneratedSql(getQueries().sql);
      } catch (error) {
        logger.error('Unable to generate Feature Search SQL', error);
        featureSearchResults.showError(error.message);
      }
    });
  document.getElementById('feature-query-history')
    ?.addEventListener('change', event => {
      const index = Number(event.target.value);
      queryOverride = event.target.value !== '' && Number.isInteger(index)
        ? getHistory()[index] ?? null
        : null;
      document.getElementById('delete-feature-query-history').disabled =
        !event.target.value;
    });
  document.getElementById('delete-feature-query-history')
    ?.addEventListener('click', () => {
      const select = document.getElementById('feature-query-history');
      const index = Number(select.value);
      const history = getHistory();
      if (!Number.isInteger(index) || !history[index]) return;
      history.splice(index, 1);
      localStorageService.setItem(HISTORY_KEY, JSON.stringify(history));
      queryOverride = null;
      renderHistory();
    });
  for (const id of [
    'feature-names',
    'feature-categories',
    'feature-confidence',
    'feature-query-limit'
  ]) {
    document.getElementById(id)?.addEventListener('change', () => {
      queryOverride = null;
      const history = document.getElementById('feature-query-history');
      if (history) history.value = '';
    });
  }
  document.getElementById('search-button')
    ?.addEventListener('click', async () => {
      if (document.querySelector('.nav-tabs .nav-link.active')?.id
          === 'feature-tab') {
        await handleFeatureSearch();
      }
    });

  setSearchButtonState();
}
