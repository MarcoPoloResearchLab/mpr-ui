// @ts-check

import { DEMO_PAGES, DEMO_TEXT } from './constants.js';

const DEMO_ROOT = new URL('../', import.meta.url);
const PROJECT_URL = 'https://github.com/MarcoPoloResearchLab/mpr-ui';
const MAIN_FRAGMENT = '#demo-main';
const NAVIGATION = Object.freeze([DEMO_PAGES.components, DEMO_PAGES.workspace, DEMO_PAGES.authentication]);

/**
 * @param {string} label
 * @param {string | URL} url
 * @returns {HTMLAnchorElement}
 */
function createLink(label, url) {
  const link = document.createElement('a');
  link.href = String(url);
  link.textContent = label;
  return link;
}

const pageKey = /** @type {keyof typeof DEMO_PAGES} */ (document.body.dataset.demoPage);
const page = DEMO_PAGES[pageKey];
const header = document.querySelector('[data-demo-header]');
const footer = document.querySelector('[data-demo-footer]');

if (!page || !header || !footer) {
  throw new Error('Demo pages require a valid data-demo-page, header, and footer.');
}

const headerInner = document.createElement('div');
headerInner.className = 'demo-frame demo-chrome-inner';
const skipLink = createLink(DEMO_TEXT.skip, MAIN_FRAGMENT);
skipLink.className = 'demo-skip-link';
const brand = createLink(DEMO_PAGES.overview.label, DEMO_ROOT);
brand.className = 'demo-brand';
if (page === DEMO_PAGES.overview) brand.setAttribute('aria-current', 'page');

const navigation = document.createElement('nav');
navigation.className = 'demo-nav';
navigation.setAttribute('aria-label', DEMO_TEXT.navigation);
NAVIGATION.forEach((item) => {
  const link = createLink(item.label, new URL(item.path, DEMO_ROOT));
  if (page === item) link.setAttribute('aria-current', 'page');
  navigation.append(link);
});
navigation.append(createLink(DEMO_TEXT.docs, PROJECT_URL + '#quick-start'));

headerInner.append(brand, navigation);
header.replaceChildren(skipLink, headerInner);

const footerInner = document.createElement('div');
footerInner.className = 'demo-frame demo-chrome-inner';
const projectLinks = document.createElement('nav');
projectLinks.className = 'demo-footer-links';
projectLinks.setAttribute('aria-label', DEMO_TEXT.projectLinks);
projectLinks.append(
  createLink(DEMO_TEXT.source, PROJECT_URL + '/blob/master/' + page.path),
  createLink(DEMO_TEXT.changelog, PROJECT_URL + '/blob/master/CHANGELOG.md'),
  createLink(DEMO_TEXT.project, PROJECT_URL),
);
footerInner.append(createLink(DEMO_TEXT.lab, 'https://mprlab.com/'), projectLinks);
footer.replaceChildren(footerInner);
