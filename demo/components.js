// @ts-check

const MENU_ATTRIBUTE = 'menu';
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

const dropdown = document.getElementById('gallery-dropdown');
const dropdownSource = document.getElementById('gallery-dropdown-source');
const placement = document.getElementById('gallery-placement');
const themeToggle = document.getElementById('gallery-theme-toggle');
const themeSource = document.getElementById('gallery-theme-source');
const themeKind = document.getElementById('gallery-theme-kind');

if (!dropdown || !dropdownSource || !(placement instanceof HTMLSelectElement) ||
    !themeToggle || !themeSource || !(themeKind instanceof HTMLSelectElement)) {
  throw new Error('The component gallery requires dropdown and theme specimens with their controls.');
}

const declaredMenu = dropdown.getAttribute(MENU_ATTRIBUTE);
if (!declaredMenu) {
  throw new Error('The gallery dropdown requires a menu declaration.');
}
const menu = JSON.parse(declaredMenu);

/** @param {HTMLSelectElement} placementControl */
function createMenuConfig(placementControl) {
  return { ...menu, placement: placementControl.value };
}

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

/**
 * @param {HTMLElement} component
 * @param {HTMLElement} source
 * @param {string} attribute
 * @param {object} config
 */
function renderConfig(component, source, attribute, config) {
  component.setAttribute(attribute, JSON.stringify(config));
  const tag = component.localName;
  source.textContent = '<' + tag + "\n  " + attribute + "='" + JSON.stringify(config, null, 2) + "'\n></" + tag + '>';
}

placement.addEventListener('change', () => {
  renderConfig(dropdown, dropdownSource, MENU_ATTRIBUTE, createMenuConfig(placement));
});
themeKind.addEventListener('change', () => {
  renderConfig(themeToggle, themeSource, THEME_CONFIG_ATTRIBUTE, createThemeConfig(themeKind));
});

renderConfig(dropdown, dropdownSource, MENU_ATTRIBUTE, createMenuConfig(placement));
renderConfig(themeToggle, themeSource, THEME_CONFIG_ATTRIBUTE, createThemeConfig(themeKind));
