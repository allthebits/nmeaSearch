import { logger } from '../utils/logger.js';
import { featureSearchResults } from './feature-search-results.js';
import { FEATURE_MOCK_DATA_001 } from '../mocks/feature-mock-data-001.js';

function setSearchButtonState() {
  const activeFeatureTab = document.getElementById('feature-tab')
    ?.classList.contains('active');
  const searchButton = document.getElementById('search-button');
  if (!searchButton) return;
  searchButton.disabled = Boolean(activeFeatureTab);
  searchButton.title = activeFeatureTab
    ? 'Feature Search execution will be added by a future specification'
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

export function initFeatureSearch() {
  const pane = document.getElementById('feature-pane');
  if (!pane) throw new Error('Feature Search pane was not found');

  logger.info('Initializing Feature Search Module');
  featureSearchResults.init();
  initializeCollapse();

  document.querySelectorAll('#nmeaTabs [data-bs-toggle="tab"]')
    .forEach(tab => {
      tab.addEventListener('shown.bs.tab', setSearchButtonState);
    });
  document.getElementById('feature-clear-all-button')
    ?.addEventListener('click', () => {
      document.getElementById('feature-query-limit').value = '2000';
      const history = document.getElementById('feature-query-history');
      if (history) history.value = '';
    });
  document.getElementById('feature-mock-data-button')
    ?.addEventListener('click', () => {
      logger.info('Rendering Feature-Mock-Data-001');
      renderFeatureMockData();
    });

  setSearchButtonState();
}
