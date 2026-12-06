import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = { bootstrap: {} };

const {
  FILENAME_REWRITE_SETTING,
  JPG_REWRITE_SETTING,
  APP_MANAGEMENT_CONFIGURATION_KEY,
  parseFilenameRewriteRules,
  rewriteFilename,
  getFilenameRewriteRules,
  getJpgRewriteRules,
  getFilenameOpenTarget,
  loadGpsResultsConfiguration,
  createFileLink,
  createBrowserFileLink
} = await import('../js/modules/gps-search-results.js');

function storageWith(values) {
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    }
  };
}

test('returns no rewrite rules for missing or malformed configuration', () => {
  assert.equal(parseFilenameRewriteRules(''), null);
  assert.equal(parseFilenameRewriteRules('missing-parts'), null);
  assert.equal(parseFilenameRewriteRules('[invalid->x->i'), null);
  assert.equal(getFilenameRewriteRules(storageWith({})), null);
  assert.equal(getFilenameRewriteRules(storageWith({
    [APP_MANAGEMENT_CONFIGURATION_KEY]: '{not-json'
  })), null);
});

test('reads direct and App Management FilenameRewriteRegex values', () => {
  const direct = storageWith({ [FILENAME_REWRITE_SETTING]: String.raw`\.map$->.MP4->i` });
  assert.equal(getFilenameRewriteRules(direct)?.length, 1);

  const managed = storageWith({
    [APP_MANAGEMENT_CONFIGURATION_KEY]: JSON.stringify([
      { name: FILENAME_REWRITE_SETTING, value: String.raw`\.map$->.MP4->i` }
    ])
  });
  assert.equal(getFilenameRewriteRules(managed)?.length, 1);
});

test('reads direct and App Management JPGRewriteRegex values', () => {
  const direct = storageWith({
    [JPG_REWRITE_SETTING]: String.raw`^/->http://192.168.81.119:8888/->i`
  });
  assert.equal(getJpgRewriteRules(direct)?.length, 1);

  const managed = storageWith({
    [APP_MANAGEMENT_CONFIGURATION_KEY]: JSON.stringify([
      {
        name: JPG_REWRITE_SETTING,
        value: String.raw`^/->http://192.168.81.119:8888/->i`
      }
    ])
  });
  assert.equal(getJpgRewriteRules(managed)?.length, 1);
});

test('loads result configuration immediately from current storage values', () => {
  const values = {
    [FILENAME_REWRITE_SETTING]: String.raw`\.map$->.MP4->i`,
    [JPG_REWRITE_SETTING]: String.raw`^/->http://192.168.81.119:8888/->i`,
    'RoadColDBFieldName': 'display_name'
  };
  const storage = storageWith(values);

  const initial = loadGpsResultsConfiguration(storage);
  assert.equal(initial.filenameRewriteRules?.length, 1);
  assert.equal(initial.jpgRewriteRules?.length, 1);
  assert.equal(initial.roadAddressFieldName, 'display_name');

  values[FILENAME_REWRITE_SETTING] = String.raw`/->\\->g`;
  values[JPG_REWRITE_SETTING] = String.raw`\.jpg$->.jpeg->i`;
  values['RoadColDBFieldName'] = 'full_address';

  const updated = loadGpsResultsConfiguration(storage);
  assert.equal(updated.filenameRewriteRules?.length, 1);
  assert.equal(updated.jpgRewriteRules?.length, 1);
  assert.equal(updated.roadAddressFieldName, 'full_address');
});

test('applies filename rules sequentially, including case-insensitive and global rules', () => {
  const value = String.raw`^/mnt/wsl/media->M:->i~\.map$->.MP4->i~/->\\->g`;
  const rules = parseFilenameRewriteRules(value);
  assert.equal(rules?.length, 3);
  assert.equal(
    rewriteFilename('/mnt/wsl/media/media/VIDEO.map', rules),
    String.raw`M:\media\VIDEO.MP4`
  );
});

test('rejects invalid regex flags and duplicate flags', () => {
  assert.equal(parseFilenameRewriteRules(String.raw`a->b->z`), null);
  assert.equal(parseFilenameRewriteRules(String.raw`a->b->ii`), null);
  assert.equal(parseFilenameRewriteRules(String.raw`[invalid->b->i`), null);
});

test('supports an empty replacement', () => {
  const rules = parseFilenameRewriteRules(String.raw`\.map$->->i`);
  assert.equal(rewriteFilename('/mnt/video.map', rules), '/mnt/video');
});

test('leaves a filename unchanged and plain when configuration or input is invalid', () => {
  assert.equal(getFilenameOpenTarget('', storageWith({})), '');
  assert.equal(getFilenameOpenTarget('   ', storageWith({})), '');
  assert.equal(getFilenameOpenTarget('/mnt/video.map', storageWith({})), '');
  assert.equal(rewriteFilename('/mnt/video.map', null), '');
});

test('creates an openfile link with an encoded Windows path', () => {
  const documentObject = {
    createElement(tagName) {
      assert.equal(tagName, 'a');
      return { href: '', textContent: '', title: '' };
    }
  };
  const link = createFileLink('M:\\Travel-Videos\\2023\\video.mp4', documentObject);
  assert.equal(link.href,
    'openfile:M%3A%5CTravel-Videos%5C2023%5Cvideo.mp4');
  assert.equal(link.textContent, 'M:\\Travel-Videos\\2023\\video.mp4');
  assert.equal(link.title, 'Open using Windows default application');
});

test('creates browser links for web and filesystem targets', () => {
  const documentObject = {
    createElement() {
      return { href: '', textContent: '', target: '', rel: '', title: '' };
    }
  };

  const webLink = createBrowserFileLink(
    'https://media.example.test/frame.jpg',
    'frame.jpg',
    documentObject
  );
  assert.equal(webLink.href, 'https://media.example.test/frame.jpg');
  assert.equal(webLink.textContent, 'frame.jpg');
  assert.equal(webLink.target, '_blank');
  assert.equal(webLink.rel, 'noopener noreferrer');

  const fileLink = createBrowserFileLink(
    'M:\\Travel-Videos-Frames\\frame.jpg',
    'frame.jpg',
    documentObject
  );
  assert.equal(
    fileLink.href,
    'file:///M:/Travel-Videos-Frames/frame.jpg'
  );
  assert.equal(fileLink.target, '_blank');

});
