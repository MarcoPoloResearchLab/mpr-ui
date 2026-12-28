// @ts-check

import { bindInspector, sourceRoot } from './demo.js';
import { GALLERY_TEXT as TEXT } from './constants.js';
import { loadLibrary } from '../js/core/backendClient.js';
import { readLibrary, readLocation } from './video-library.js';
import { bindDrawer, videoDetails } from './video-details.js';
const THEME_CONFIG_ATTRIBUTE = 'theme-config';
const THEME_PREVIEW_SELECTOR = '#gallery-theme-preview';
const THEME_STORAGE_PREFIX = 'mpr-ui:gallery-theme:';

const THEME_MODE = Object.freeze({
  LIGHT: 'light',
  DARK: 'dark',
  SUNRISE: 'sunrise',
  FOREST: 'forest',
});

const COLOR_SCHEME = Object.freeze({
  [THEME_MODE.LIGHT]: THEME_MODE.LIGHT,
  [THEME_MODE.DARK]: THEME_MODE.DARK,
  [THEME_MODE.SUNRISE]: THEME_MODE.LIGHT,
  [THEME_MODE.FOREST]: THEME_MODE.DARK,
});

const THEME_CONTROL = Object.freeze({
  switch: { kind: 'switch', choices: { off: THEME_MODE.LIGHT, on: THEME_MODE.DARK } },
  cycle: { kind: 'cycle', choices: [THEME_MODE.DARK, THEME_MODE.LIGHT, THEME_MODE.SUNRISE] },
  quadrant: {
    kind: 'quadrant',
    choices: {
      topLeft: THEME_MODE.LIGHT,
      topRight: THEME_MODE.SUNRISE,
      bottomLeft: THEME_MODE.DARK,
      bottomRight: THEME_MODE.FOREST,
    },
  },
});

/** @param {HTMLSelectElement} kindControl */
function createThemeConfig(kindControl) {
  const kind = /** @type {keyof typeof THEME_CONTROL} */ (kindControl.value);
  const control = THEME_CONTROL[kind];
  if (!control) {
    throw new Error('Unknown gallery theme control: ' + kind);
  }

  return {
    targets: [THEME_PREVIEW_SELECTOR],
    initialMode: THEME_MODE.DARK,
    storageKey: THEME_STORAGE_PREFIX + kind,
    modes: Object.values(control.choices).map((value) => ({
      value,
      attributeValue: COLOR_SCHEME[value],
      dataset: { 'data-gallery-mode': value },
    })),
    control,
  };
}

const byId = id => document.getElementById(id);
const templates = /** @type {NodeListOf<HTMLTemplateElement>} */ (document.querySelectorAll('template[data-component]'));
const catalog = new Map(Array.from(templates, template => [template.dataset.component, template]));
const getTemplate = id => /** @type {HTMLTemplateElement} */ (byId(id));
const picker = /** @type {HTMLSelectElement} */ (byId('component-picker'));
const stage = byId('gallery-stage');
const controls = byId('gallery-controls');
const overlay = byId('gallery-overlay');
const historyList = byId('gallery-events');
const inspector = document.querySelector('[data-inspector]');
const showPanel = bindInspector(inspector);
const MAX_ENTRIES = 8;
const EVENTS = Object.freeze([
  'mpr-dropdown:toggle', 'mpr-dropdown:link-click', 'mpr-dropdown:section-toggle',
  'mpr-settings:toggle', 'mpr-auth-provider:select', 'mpr-auth-provider:email-mode', 'mpr-auth-provider:email-submit',
  'mpr-workspace-layout:sidebar-toggle', 'mpr-sidebar-nav:change',
  'mpr-entity-rail:scroll-start', 'mpr-entity-rail:scroll-end', 'mpr-entity-workspace:load-more',
  'mpr-detail-drawer:open', 'mpr-detail-drawer:close',
]);

function record(event) {
  const detail = event.detail;
  const value = detail?.key ?? detail?.provider ?? detail?.placement ?? detail?.open ?? detail?.expanded;
  const entry = document.createElement('li');
  entry.textContent = event.type + (value === undefined ? '' : ' · ' + value);
  historyList.querySelector('p')?.remove();
  historyList.prepend(entry);
  if (historyList.children.length > MAX_ENTRIES) historyList.lastElementChild.remove();
}

function updateMarkup(element) {
  byId('gallery-markup').textContent = element.outerHTML;
}

function bindTheme(frame, select) {
  const template = getTemplate('theme-document');
  const source = /** @type {HTMLElement} */ (template.content.querySelector('mpr-theme-toggle').cloneNode(true));
  function configureTheme() {
    const config = JSON.stringify(createThemeConfig(select));
    source.setAttribute(THEME_CONFIG_ATTRIBUTE, config);
    updateMarkup(source);
    frame.contentDocument?.getElementById('gallery-theme-toggle')?.setAttribute(THEME_CONFIG_ATTRIBUTE, config);
  }
  select.addEventListener('change', configureTheme);
  frame.addEventListener('load', () => {
    configureTheme();
    frame.contentDocument.addEventListener('mpr-ui:theme-change', record);
  });
  configureTheme();
  frame.srcdoc = '<!doctype html>' + template.innerHTML;
}

function bindVideoExample(drawer, declaration) {
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'demo-button demo-button--primary';
  trigger.textContent = TEXT.details;
  trigger.disabled = true;
  stage.append(trigger);
  const inspect = bindDrawer(drawer);
  loadLibrary().then(data => {
    if (!drawer.isConnected) return;
    const { video } = readLocation(readLibrary(data), new URLSearchParams());
    const sample = document.createElement('mpr-entity-card');
    sample.setAttribute('layout', 'tile');
    const title = document.createElement('strong');
    title.slot = 'title';
    title.textContent = video.title;
    const meta = document.createElement('span');
    meta.slot = 'meta';
    meta.textContent = [video.duration, video.metric].join(' · ');
    trigger.slot = 'actions';
    sample.append(title, meta, trigger);
    stage.replaceChildren(sample);
    declaration.setAttribute('heading', video.title);
    declaration.setAttribute('subheading', TEXT.details);
    declaration.querySelector('[slot="body"]').replaceChildren(videoDetails(video));
    updateMarkup(declaration);
    trigger.disabled = false;
    trigger.addEventListener('click', () => inspect(trigger, video));
  }).catch(error => {
    trigger.textContent = TEXT.error;
    console.error(error);
  });
}

function mountExample(template) {
  const { component, controls: controlId, example } = template.dataset;
  const declaration = template.content.firstElementChild.cloneNode(true);
  const live = template.hasAttribute('data-live');
  const link = /** @type {HTMLAnchorElement} */ (byId('gallery-example'));
  const auth = component.startsWith('mpr-auth') || live;
  link.hidden = !example || live;
  if (example) {
    link.href = example;
    link.textContent = auth ? TEXT.auth : TEXT.workspace;
  }
  stage.replaceChildren();
  overlay.replaceChildren();
  controls.replaceChildren();
  if (controlId) controls.append(getTemplate(controlId).content.cloneNode(true));
  const select = controls.querySelector('select');
  const message = document.createElement('p');
  const staticContent = ['mpr-card', 'mpr-band', 'mpr-legal-document', 'mpr-sites', 'mpr-header'].includes(component);
  message.textContent = staticContent ? TEXT.static : TEXT.waiting;
  historyList.replaceChildren(message);
  showPanel(inspector.children[live || staticContent ? 1 : 0]);
  updateMarkup(declaration);
  if (live) {
    const entry = /** @type {HTMLAnchorElement} */ (link.cloneNode(true));
    entry.hidden = false;
    entry.removeAttribute('id');
    entry.className = 'demo-button demo-button--primary';
    stage.append(entry);
    message.textContent = TEXT.live;
    return;
  }

  const element = declaration.cloneNode(true);
  const drawer = component === 'mpr-detail-drawer';
  (drawer ? overlay : stage).append(element);
  for (const type of EVENTS) element.addEventListener(type, record);
  if (component === 'mpr-theme-toggle') {
    bindTheme(element, select);
    return;
  }
  if (drawer) bindVideoExample(element, declaration);
  if (select) {
    select.addEventListener('change', () => {
      const attribute = drawer ? 'placement' : 'menu';
      const value = drawer ? select.value : JSON.stringify({
        ...JSON.parse(declaration.getAttribute('menu')), placement: select.value,
      });
      declaration.setAttribute(attribute, value);
      element.setAttribute(attribute, value);
      updateMarkup(declaration);
    });
  }
  if (component === 'mpr-workspace-layout') {
    element.querySelector('button').addEventListener('click', () => {
      element.toggleSidebar();
      declaration.toggleAttribute('collapsed', element.collapsed);
      updateMarkup(declaration);
    });
  }
  if (component === 'mpr-sidebar-nav') {
    element.addEventListener('mpr-sidebar-nav:change', ({ detail }) => {
      for (const button of [...element.querySelectorAll('button'), ...declaration.querySelectorAll('button')]) {
        button.setAttribute('aria-current', button.dataset.mprSidebarKey === detail.key ? 'page' : 'false');
      }
      updateMarkup(declaration);
    });
  }
  if (component === 'mpr-entity-workspace') {
    const list = element.querySelector('[slot="list"]');
    element.addEventListener('mpr-entity-workspace:load-more', () => {
      const item = document.createElement('div');
      item.textContent = TEXT.extra;
      list.append(item);
      element.removeAttribute('can-load-more');
      declaration.removeAttribute('can-load-more');
      declaration.querySelector('[slot="list"]').append(item.cloneNode(true));
      updateMarkup(declaration);
    });
  }
  if (component === 'mpr-entity-card' || component === 'mpr-entity-tile') {
    const input = element.querySelector('input, button');
    input.addEventListener('click', event => {
      const selected = element.toggleAttribute('selected');
      declaration.toggleAttribute('selected', selected);
      if (input.matches('button')) {
        input.setAttribute('aria-pressed', String(selected));
        declaration.querySelector('button').setAttribute('aria-pressed', String(selected));
      } else {
        declaration.querySelector('input').toggleAttribute('checked', selected);
      }
      input.focus();
      record(event);
      updateMarkup(declaration);
    });
  }
}

function renderGallery() {
  const activeDrawer = /** @type {HTMLElement & {hide(): void}} */ (overlay.firstElementChild);
  activeDrawer?.hide();
  const component = location.hash.slice(1) || 'mpr-dropdown';
  const template = catalog.get(component);
  const missing = !template;
  byId('gallery-error').hidden = !missing;
  byId('gallery-layout').querySelector('[slot="content"]').toggleAttribute('hidden', missing);
  picker.value = component;
  for (const link of byId('component-list').querySelectorAll('a')) {
    if (link.hash !== '#' + component) {
      link.removeAttribute('aria-current');
      continue;
    }
    link.setAttribute('aria-current', 'page');
    const index = byId('component-list');
    if (link.offsetTop < index.scrollTop || link.offsetTop + link.offsetHeight > index.scrollTop + index.clientHeight) {
      index.scrollTop = link.offsetTop - index.clientHeight / 2;
    }
  }
  if (missing) {
    overlay.replaceChildren();
    stage.replaceChildren();
    return;
  }
  byId('gallery-name').textContent = component;
  byId('gallery-guide').textContent = template.dataset.guide;
  sourceRoot.then(root => {
    if (root) byId('gallery-reference').setAttribute('href', root + 'docs/custom-elements.md#' + component);
  });
  mountExample(template);
}

let group;
for (const [component, template] of catalog) {
  const category = template.dataset.category;
  if (group?.label !== category) {
    group = document.createElement('optgroup');
    group.label = category;
    picker.append(group);
    const heading = document.createElement('h3');
    heading.className = 'demo-caption';
    heading.textContent = category;
    byId('component-list').append(heading);
  }
  const link = document.createElement('a');
  link.href = '#' + component;
  link.textContent = component;
  byId('component-list').append(link);
  group.append(new Option(component, component));
}
picker.addEventListener('change', () => { location.hash = picker.value; });
window.addEventListener('hashchange', renderGallery);
customElements.whenDefined('mpr-workspace-layout').then(renderGallery);
