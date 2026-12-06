import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.localStorage = {
  getItem: () => null
};
globalThis.window = {
  localStorage: globalThis.localStorage
};
globalThis.document = {
  getElementById: () => null,
  querySelector: () => null
};

const {
  createFrameResultRenderer,
  createNmeaPopupSections,
  formatGpsPoint,
  getPathBasename
} = await import('../js/modules/feature-search-results.js');
const {
  renderPopupSections,
  showLinkPopup
} = await import('../js/modules/link-popup.js');
const {
  FEATURE_MOCK_DATA_001
} = await import('../js/mocks/feature-mock-data-001.js');
const {
  createFeatureFacetOptions,
  executeFeatureSearch,
  formatSearchTime,
  renderFeatureMockData,
  runFeatureSearchLifecycle
} = await import('../js/modules/feature-search.js');
const {
  createFeatureSearchCountSql,
  createFeatureSearchSql,
  getTotalRecordCount,
  normalizeFeatureSearchFilters
} = await import('../js/modules/feature-search-query.js');

function createClassList() {
  const values = new Set();
  return {
    add: value => values.add(value),
    remove: value => values.delete(value),
    contains: value => values.has(value),
    toggle: value => {
      if (values.has(value)) {
        values.delete(value);
        return false;
      }
      values.add(value);
      return true;
    }
  };
}

function createNode(tagName = 'div') {
  const children = [];
  const node = {
    tagName: tagName.toUpperCase(),
    nodeType: 1,
    children,
    dataset: {},
    classList: createClassList(),
    attributes: new Map(),
    listeners: new Map(),
    textContent: '',
    value: '100',
    disabled: false,
    addEventListener(name, handler) {
      this.listeners.set(name, handler);
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    append(...newChildren) {
      children.push(...newChildren);
    },
    replaceChildren(...newChildren) {
      const expanded = newChildren.flatMap(child =>
        child.tagName === 'FRAGMENT' ? child.children : [child]
      );
      children.splice(0, children.length, ...expanded);
    },
    prepend(child) {
      children.unshift(child);
    },
    removeAttribute(name) {
      this.attributes.delete(name);
    },
    setAttribute(name, value) {
      this.attributes.set(name, value);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };
  return node;
}

function createDocument() {
  const elements = {
    'feature-search-table': createNode('table'),
    'feature-page-size': createNode('select'),
    'feature-page-status': createNode('span'),
    'feature-previous-page': createNode('button'),
    'feature-next-page': createNode('button'),
    'feature-search-results-container': createNode('div'),
    'stat-records-count': createNode('span')
  };
  const tbody = createNode('tbody');
  elements['feature-search-table'].querySelector = selector =>
    selector === 'tbody' ? tbody : null;

  return {
    elements,
    tbody,
    getElementById(id) {
      return this.elements[id] ?? null;
    },
    querySelector(selector) {
      if (selector === '#feature-search-table tbody') return this.tbody;
      return null;
    },
    querySelectorAll() {
      return [];
    },
    createElement: tagName => createNode(tagName),
    createDocumentFragment: () => createNode('fragment')
  };
}

test('renders frame results and retains the complete database row', () => {
  const documentObject = createDocument();
  const popupCalls = [];
  const renderer = createFrameResultRenderer(
    documentObject,
    options => popupCalls.push(options)
  );
  const result = {
    nmea_id: 41,
    nmea_date: '2026-07-04',
    nmea_time: '12:30:00',
    latitude: 30.1,
    longitude: -81.2,
    full_path: '/travel/source.map',
    video_frame_id: 9,
    storage_path: '/travel/frame.jpg',
    feature_name: 'person',
    category: 'person',
    confidence: 0.91,
    custom_future_field: 'preserved'
  };

  renderer.render({
    rows: [result],
    count: 1,
    TotalRecordCount: 1
  });

  assert.equal(documentObject.tbody.children.length, 1);
  assert.equal(
    JSON.parse(documentObject.tbody.children[0].dataset.featureResult)
      .custom_future_field,
    'preserved'
  );
  assert.equal(
    String(documentObject.tbody.children[0].children[0].textContent),
    ''
  );
  const nmeaLink = documentObject.tbody.children[0].children[0].children[0];
  assert.equal(nmeaLink.textContent, '41');
  assert.equal(
    documentObject.tbody.children[0].children[3].textContent,
    'lat=30.1&lon=-81.2'
  );
  assert.equal(
    documentObject.tbody.children[0].children[5].dataset.fullPath,
    '/travel/source.map'
  );
  assert.equal(
    documentObject.tbody.children[0].children[5].textContent,
    'source.map'
  );
  assert.equal(
    documentObject.tbody.children[0].children[6].dataset.fullPath,
    '/travel/frame.jpg'
  );
  const jpgLink = documentObject.tbody.children[0].children[6].children[0];
  assert.equal(jpgLink.target, '_blank');
  assert.equal(jpgLink.rel, 'noopener noreferrer');
  assert.match(jpgLink.href, /^file:/);
  assert.equal(
    documentObject.tbody.children[0].children[9].textContent,
    'person'
  );
  assert.equal(documentObject.tbody.children[0].children.length, 12);
  assert.equal(documentObject.elements['stat-records-count'].textContent, '1 of 1');
  nmeaLink.listeners.get('click')({ preventDefault() {} });
  assert.equal(popupCalls[0].title, 'NMEA Record 41');
  assert.equal(popupCalls[0].mode, 'sections');
});

test('uses JPGRewriteRegex for the JPG URL target', () => {
  const originalGetItem = window.localStorage.getItem;
  window.localStorage.getItem = key => {
    if (key === 'nmeaSearch:JPGRewriteRegex') {
      return String.raw`^/->http://192.168.81.119:8888/->i`;
    }
    return null;
  };

  try {
    const documentObject = createDocument();
    const renderer = createFrameResultRenderer(documentObject);
    const storagePath =
      '/mnt/wsl/media/Travel-Videos-Frames/frame_00006000.jpg';

    renderer.render({
      rows: [{
        nmea_id: 41,
        storage_path: storagePath
      }],
      count: 1,
      TotalRecordCount: 1
    });

    const jpgCell = documentObject.tbody.children[0].children[6];
    assert.equal(jpgCell.dataset.fullPath, storagePath);
    assert.equal(
      jpgCell.children[0].href,
      `http://192.168.81.119:8888${storagePath}`
    );
  } finally {
    window.localStorage.getItem = originalGetItem;
  }
});

test('renders an empty state without making a query', () => {
  const documentObject = createDocument();
  const renderer = createFrameResultRenderer(documentObject);

  renderer.init();

  assert.equal(documentObject.tbody.children.length, 1);
  assert.equal(
    documentObject.tbody.children[0].children[0].textContent,
    'No feature-search results'
  );
  assert.equal(documentObject.elements['feature-next-page'].disabled, true);
});

test('renders the searching state immediately', () => {
  const documentObject = createDocument();
  const renderer = createFrameResultRenderer(documentObject);

  renderer.beginSearch();

  assert.equal(documentObject.tbody.children.length, 1);
  assert.equal(
    documentObject.tbody.children[0].children[0].textContent,
    'Searching…'
  );
});

test('shows frame-result errors through the existing alert pattern', () => {
  const documentObject = createDocument();
  const renderer = createFrameResultRenderer(documentObject);

  renderer.showError('Feature Search failed.');

  const errorWrapper =
    documentObject.elements['feature-search-results-container'].children[0];
  assert.match(errorWrapper.className, /feature-search-error/);
  assert.equal(errorWrapper.children[0].textContent, 'Feature Search failed.');
});

test('formats GPS points and cross-platform basenames', () => {
  assert.equal(formatGpsPoint('30.100000', '-81.200000'),
    'lat=30.100000&lon=-81.200000');
  assert.equal(formatGpsPoint('30.1', null), '');
  assert.equal(getPathBasename('/demo/trip/source.map'), 'source.map');
  assert.equal(getPathBasename('C:\\demo\\trip\\frame.jpg'), 'frame.jpg');
});

test('creates the prescribed NMEA popup sections in stable order', () => {
  const sections = createNmeaPopupSections({
    display_name: 'Person',
    detected_name: 'pedestrian',
    source_frame_number: 42,
    storage_state: 'stored',
    nmea_match_method: 'nearest',
    nmea_time_delta_ms: 25,
    model_name: 'demo.pt',
    model_version: '1',
    model_type: 'yolo',
    inference_status: 'completed',
    speed_mph: 35,
    state: 'Florida',
    town: 'Demo',
    county: 'Example',
    postcode: '00001',
    road: 'Example Road'
  });

  assert.deepEqual(sections.map(section => section.name), [
    'Feature',
    'Classification',
    'Location'
  ]);
  assert.equal(sections[0].fields.length, 6);
  assert.equal(sections[1].fields.length, 4);
  assert.equal(sections[2].fields.length, 6);
  assert.equal(sections[2].fields[5].name, 'Road');
});

test('renders collapsed popup sections', () => {
  const popupDocument = {
    createDocumentFragment: () => createNode('fragment'),
    createElement: tagName => createNode(tagName)
  };
  const fragment = renderPopupSections([
    {
      name: 'Feature',
      fields: [{ name: 'Display Name', value: null }]
    }
  ], popupDocument);
  const details = fragment.children[0];

  assert.equal(details.open, undefined);
  assert.equal(details.children[0].textContent, 'Feature');
  assert.equal(details.children[1].children[1].textContent, '—');
});

test('section popup expands all sections and raw mode reuses the same modal', () => {
  const modal = createNode();
  const title = createNode();
  const body = createNode();
  const expandAll = createNode('button');
  expandAll.hidden = true;
  const modalDocument = {
    getElementById(id) {
      return {
        linkPopupModal: modal,
        linkPopupTitle: title,
        linkPopupContent: body,
        linkPopupExpandAll: expandAll
      }[id] ?? null;
    },
    createDocumentFragment: () => createNode('fragment'),
    createElement: tagName => createNode(tagName),
    querySelectorAll() {
      return [];
    }
  };
  let shown = 0;
  const bootstrapObject = {
    Modal: {
      getOrCreateInstance() {
        return { show: () => { shown += 1; } };
      }
    }
  };

  showLinkPopup({
    title: 'NMEA Record 1',
    mode: 'sections',
    sections: [
      { name: 'Feature', fields: [] },
      { name: 'Location', fields: [] }
    ]
  }, {
    documentObject: modalDocument,
    bootstrapObject
  });

  assert.equal(title.textContent, 'NMEA Record 1');
  assert.equal(expandAll.hidden, false);
  body.querySelectorAll = () => body.children[0].children;
  expandAll.onclick();
  assert.ok(body.children[0].children.every(section => section.open));

  showLinkPopup({
    title: 'Extra Tags',
    mode: 'raw',
    content: '{\n  "bridge": "yes"\n}'
  }, {
    documentObject: modalDocument,
    bootstrapObject
  });

  assert.equal(title.textContent, 'Extra Tags');
  assert.equal(expandAll.hidden, true);
  assert.match(body.children[0].textContent, /bridge/);
  assert.equal(shown, 2);
});

test('mock dataset is isolated and renders without an API call', () => {
  let rendered;
  renderFeatureMockData({
    render(results) {
      rendered = results;
    }
  });

  assert.equal(rendered, FEATURE_MOCK_DATA_001);
  assert.equal(rendered.count, rendered.rows.length);
  assert.equal(rendered.TotalRecordCount, rendered.rows.length);
  assert.ok(rendered.rows.length > 100);
  assert.ok(rendered.rows.some(row => row.full_path.includes('\\')));
  assert.ok(rendered.rows.some(row => row.latitude === null));
});

test('normalizes Feature, Category, and Confidence filters', () => {
  assert.deepEqual(
    normalizeFeatureSearchFilters({
      features: [' person ', '', 'person'],
      categories: ['transport', ''],
      confidence: '0.75'
    }),
    {
      features: ['person'],
      categories: ['transport'],
      confidence: 0.75
    }
  );
  assert.throws(
    () => normalizeFeatureSearchFilters({ confidence: '1.1' }),
    /between 0 and 1/
  );
  assert.throws(
    () => normalizeFeatureSearchFilters({}),
    /Select a Feature or Category, or enter Confidence/
  );
});

test('builds same-detection Feature and Category predicates safely', () => {
  const sql = createFeatureSearchSql({
    features: ["person", "driver's"],
    categories: ['transport', 'signage'],
    confidence: '0.8'
  }, 100);

  assert.match(sql, /match\.feature_name IN \('person', 'driver''s'\)/);
  assert.match(sql, /match\.category IN \('transport', 'signage'\)/);
  assert.match(sql, /match\.confidence >= 0\.8/);
  assert.match(sql, /^SELECT/);
  assert.match(sql, /FROM \(\s+SELECT DISTINCT ON \(match\.nmea_id\)/);
  assert.match(sql, /DISTINCT ON \(match\.nmea_id\)/);
  assert.match(
    sql,
    /ORDER BY match\.nmea_id, match\.confidence DESC, match\.frame_feature_id ASC/
  );
  assert.doesNotMatch(sql, /extracted_nmea_frame_result_view/);
  assert.doesNotMatch(sql, /JOIN LATERAL/);
  assert.match(sql, /LIMIT 100$/);
});

test('builds a distinct NMEA count query with shared filter predicates', () => {
  const sql = createFeatureSearchCountSql({
    features: ['person'],
    categories: ['transport'],
    confidence: '0.7'
  });

  assert.match(sql, /SELECT COUNT\(\*\) AS "TotalRecordCount"/);
  assert.match(sql, /SELECT DISTINCT match\.nmea_id/);
  assert.doesNotMatch(sql, /extracted_nmea_frame_result_view/);
  assert.doesNotMatch(sql, /EXISTS/);
  assert.match(sql, /match\.feature_name IN \('person'\)/);
  assert.match(sql, /match\.category IN \('transport'\)/);
  assert.match(sql, /match\.confidence >= 0\.7/);
});

test('validates count responses and unlimited result queries', () => {
  assert.equal(getTotalRecordCount({
    rows: [{ TotalRecordCount: '125' }]
  }), '125');
  assert.throws(
    () => getTotalRecordCount({ rows: [] }),
    /valid TotalRecordCount/
  );
  assert.doesNotMatch(
    createFeatureSearchSql({ features: ['person'] }, -1),
    /\nLIMIT /
  );
});

test('derives Feature and Category facet options without duplicates', () => {
  const rows = [
    { feature_name: 'person', display_name: 'Person', category: 'person' },
    { feature_name: 'car', display_name: 'Car', category: 'vehicle' },
    { feature_name: 'person', display_name: 'Person', category: 'person' },
    { feature_name: 'truck', display_name: 'Truck', category: null }
  ];

  assert.deepEqual(createFeatureFacetOptions(rows, 'feature'), [
    { value: 'car', label: 'Car' },
    { value: 'person', label: 'Person' },
    { value: 'truck', label: 'Truck' }
  ]);
  assert.deepEqual(createFeatureFacetOptions(rows, 'category'), [
    { value: 'person', label: 'person' },
    { value: 'vehicle', label: 'vehicle' }
  ]);
});

test('executes separate count and result requests and preserves total count', async () => {
  const requests = [];
  const rendererResults = [];
  const api = {
    async searchGpsDatabase(url, sql) {
      requests.push({ url, sql });
      return requests.length === 1
        ? { rows: [{ TotalRecordCount: 125 }], count: 1 }
        : { rows: [{ nmea_id: 700000 }], count: 1 };
    }
  };

  await executeFeatureSearch(
    {
      countSql: 'SELECT count',
      sql: 'SELECT result'
    },
    api,
    {
      render(results) {
        rendererResults.push(results);
      }
    }
  );

  assert.equal(requests.length, 2);
  assert.match(requests[0].url, /api\/query\/nmea$/);
  assert.equal(requests[0].sql, 'SELECT count');
  assert.equal(requests[1].sql, 'SELECT result');
  assert.equal(rendererResults[0].TotalRecordCount, '125');
  assert.deepEqual(rendererResults[0].rows, [{ nmea_id: 700000 }]);
});

test('formats search elapsed time in seconds through 90 seconds and minutes after', () => {
  assert.equal(formatSearchTime(0), '0s');
  assert.equal(formatSearchTime(12_400), '12s');
  assert.equal(formatSearchTime(90_000), '90s');
  assert.equal(formatSearchTime(90_400), '1m 30s');
  assert.equal(formatSearchTime(125_000), '2m 5s');
});

for (const scenario of [
  { name: 'zero results', run: async () => ({ rows: [] }) },
  { name: 'positive results', run: async () => ({ rows: [{ nmea_id: 1 }] }) },
  { name: 'UI error', run: async () => { throw new Error('UI failed'); } },
  { name: 'database error', run: async () => { throw new Error('Query failed'); } }
]) {
  test(`search lifecycle re-enables the button after ${scenario.name}`, async () => {
    const button = createNode('button');
    let searching = 0;
    let elapsed;
    const renderer = {
      beginSearch() {
        searching += 1;
      }
    };
    const times = [1000, 2350];
    const action = runFeatureSearchLifecycle(
      scenario.run,
      {
        button,
        renderer,
        now: () => times.shift(),
        updateSearchTime: value => { elapsed = value; }
      }
    );

    assert.equal(button.disabled, true);
    if (/error/.test(scenario.name)) {
      await assert.rejects(action);
    } else {
      await action;
    }

    assert.equal(searching, 1);
    assert.equal(button.disabled, false);
    assert.equal(elapsed, 1350);
  });
}
