import { bootstrap } from '../utils/bootstrap-helper.js';
import { logger } from '../utils/logger.js';

const EMPTY_VALUE = '—';

function displayValue(value) {
  if (value == null || String(value).trim() === '') return EMPTY_VALUE;
  return String(value);
}

export function renderPopupSections(
  sections,
  documentObject = globalThis.document
) {
  const fragment = documentObject.createDocumentFragment();
  for (const section of sections) {
    const details = documentObject.createElement('details');
    details.className = 'link-popup-section';

    const summary = documentObject.createElement('summary');
    summary.textContent = section.name;
    details.appendChild(summary);

    const definitionList = documentObject.createElement('dl');
    definitionList.className = 'row mb-0 link-popup-fields';
    for (const field of section.fields) {
      const name = documentObject.createElement('dt');
      name.className = 'col-5 col-md-4 text-end';
      name.textContent = field.name;
      const value = documentObject.createElement('dd');
      value.className = 'col-7 col-md-8';
      value.textContent = displayValue(field.value);
      definitionList.append(name, value);
    }
    details.appendChild(definitionList);
    fragment.appendChild(details);
  }
  return fragment;
}

export function showLinkPopup(
  {
    title,
    mode = 'raw',
    content = '',
    sections = []
  },
  {
    documentObject = globalThis.document,
    bootstrapObject = bootstrap
  } = {}
) {
  const modal = documentObject.getElementById('linkPopupModal');
  const titleElement = documentObject.getElementById('linkPopupTitle');
  const body = documentObject.getElementById('linkPopupContent');
  const expandAll = documentObject.getElementById('linkPopupExpandAll');
  const separator = documentObject.querySelector?.(
    '.link-popup-title-separator'
  );
  if (!modal || !titleElement || !body || !expandAll) {
    logger.error('Reusable link popup elements not found');
    return false;
  }

  titleElement.textContent = title;
  body.replaceChildren();
  if (mode === 'sections') {
    body.appendChild(renderPopupSections(sections, documentObject));
    expandAll.hidden = false;
    if (separator) separator.hidden = false;
    expandAll.onclick = () => {
      body.querySelectorAll('details.link-popup-section')
        .forEach(section => {
          section.open = true;
        });
    };
  } else {
    const raw = documentObject.createElement('pre');
    raw.className = 'bg-light p-3 rounded mb-0';
    raw.textContent = String(content);
    body.appendChild(raw);
    expandAll.hidden = true;
    if (separator) separator.hidden = true;
    expandAll.onclick = null;
  }

  if (!bootstrapObject.Modal) {
    logger.error('Bootstrap Modal is unavailable');
    return false;
  }
  bootstrapObject.Modal.getOrCreateInstance(modal).show();
  return true;
}
