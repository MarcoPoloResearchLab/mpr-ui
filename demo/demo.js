// @ts-check

import { DEMO_PAGES, DEMO_TEXT, PROJECT_URL, PUBLIC_ORIGIN, SITE_THEME, releaseSource } from './constants.js';
import { loadRelease } from '../js/core/backendClient.js';

const DEMO_ROOT = new URL('../', import.meta.url);
const NAVIGATION = [DEMO_PAGES.components, DEMO_PAGES.workspace, DEMO_PAGES.authentication];
const page = DEMO_PAGES[document.body.dataset.demoPage];
const header = document.querySelector('[data-demo-header]');
const footer = document.querySelector('[data-demo-footer]');
if (!page || !header || !footer) throw new Error('Invalid demo shell');

function createLink(label, url) {
  const link = document.createElement('a');
  if (url) link.href = String(url);
  link.textContent = label;
  return link;
}

const brand = createLink(DEMO_PAGES.overview.label, DEMO_ROOT);
brand.className = 'demo-brand';
if (page === DEMO_PAGES.overview) brand.setAttribute('aria-current', 'page');
const version = document.createElement('span');
version.className = 'demo-version';
const identity = document.createElement('div');
identity.slot = 'brand';
identity.className = 'demo-identity';
identity.append(brand, version);

const navigation = document.createElement('nav');
navigation.slot = 'aux';
navigation.className = 'demo-nav';
navigation.setAttribute('aria-label', DEMO_TEXT.navigation);
for (const item of NAVIGATION) {
  const link = createLink(item.label, new URL(item.path, DEMO_ROOT));
  if (page === item) link.setAttribute('aria-current', 'page');
  navigation.append(link);
}
const docs = createLink(DEMO_TEXT.docs, null);
navigation.append(docs);
const skipLink = createLink(DEMO_TEXT.skip, '#demo-main');
skipLink.className = 'demo-skip-link';
skipLink.addEventListener('click', event => {
  event.preventDefault();
  const main = document.getElementById('demo-main');
  main.focus({ preventScroll: true });
  main.scrollIntoView();
});
const frame = document.createElement('div');
frame.className = 'demo-frame demo-chrome-inner';
frame.append(identity, navigation);
header.replaceChildren(skipLink, frame);

const projectLinks = document.createElement('nav');
projectLinks.slot = 'legal';
projectLinks.className = 'demo-footer-links';
projectLinks.setAttribute('aria-label', DEMO_TEXT.projectLinks);
const source = createLink(DEMO_TEXT.source, null);
const changelog = createLink(DEMO_TEXT.changelog, null);
projectLinks.append(createLink(DEMO_TEXT.lab, 'https://mprlab.com/'), source, changelog, createLink(DEMO_TEXT.project, PROJECT_URL));
footer.replaceChildren(projectLinks);

// The YAML loader applies config before registering the elements. Only the example owns a session.
Promise.all(['mpr-header', 'mpr-footer', 'mpr-theme-toggle'].map(tag => customElements.whenDefined(tag))).then(() => {
  const siteHeader = document.createElement('mpr-header');
  siteHeader.setAttribute('sticky', 'false');
  const toggle = document.createElement('mpr-theme-toggle');
  toggle.slot = 'aux';
  toggle.setAttribute('label', DEMO_TEXT.theme);
  toggle.setAttribute('aria-label', DEMO_TEXT.theme);
  toggle.setAttribute('theme-config', JSON.stringify(SITE_THEME));
  siteHeader.append(identity, navigation, toggle);
  frame.replaceChildren(siteHeader);
  const siteFooter = document.createElement('mpr-footer');
  siteFooter.setAttribute('sticky', 'false');
  siteFooter.setAttribute('privacy-link-hidden', 'true');
  siteFooter.setAttribute('theme-config', '{"enabled":false}');
  siteFooter.setAttribute('prefix-text', '');
  siteFooter.append(projectLinks);
  footer.replaceChildren(siteFooter);
});

async function bindSources() {
  const published = location.origin === PUBLIC_ORIGIN;
  const marker = published ? await loadRelease() : null;
  const root = published ? releaseSource(marker) : PROJECT_URL + '/blob/master/';
  version.textContent = published ? marker.version : DEMO_TEXT.local;
  docs.href = root + 'README.md#quick-start';
  source.href = root + page.path;
  changelog.href = root + 'CHANGELOG.md';
  for (const link of document.querySelectorAll('a[data-source]')) {
    link.setAttribute('href', root + link.getAttribute('data-source'));
  }
  return root;
}

/** Resolve reference links for examples mounted after the initial render. */
export const sourceRoot = bindSources().catch(error => {
  version.textContent = DEMO_TEXT.unavailable;
  version.setAttribute('role', 'alert');
  console.error(error);
  return null;
});

/** Switch the example inspector between the event history and authored markup. */
export function bindInspector(group) {
  const buttons = group.querySelectorAll('[aria-controls]');
  function selectPanel(active) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button === active));
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== active;
    }
  }
  for (const button of buttons) button.addEventListener('click', () => selectPanel(button));
  return selectPanel;
}
