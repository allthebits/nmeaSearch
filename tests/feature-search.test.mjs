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
  renderFeatureMockData
} = await import('../js/modules/feature-search.js');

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
