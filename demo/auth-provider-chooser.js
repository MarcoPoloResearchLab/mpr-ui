// @ts-check

import { bindInspector } from './demo.js';

const ALL_PROVIDERS = Object.freeze(['apple', 'google', 'email']);
const CHOOSER_LAYOUTS = Object.freeze({
  stack: { variant: 'stack', providers: ALL_PROVIDERS },
  'icon-row': { variant: 'icon-row', providers: ALL_PROVIDERS },
  'google-only': { variant: 'stack', providers: ['google'] },
  'google-email': { variant: 'stack', providers: ['google', 'email'] },
});

const PROVIDER_EVENT_TYPES = Object.freeze([
  'mpr-auth-provider:select',
  'mpr-auth-provider:email-submit',
  'mpr-auth-provider:email-mode',
  'mpr-auth-provider:error',
]);

const MAX_EVENT_ENTRIES = 10;

/**
 * Wires one chooser and its public intent log.
 * @param {HTMLElement} preview
 */
export function bindProviderPreview(preview) {
  const chooser = preview.querySelector('mpr-auth-provider-chooser');
  const layoutPicker = /** @type {HTMLSelectElement} */ (preview.querySelector('[data-auth-provider-variant]'));
  const eventLog = preview.querySelector('#provider-demo-event-log');
  if (!chooser || !(layoutPicker instanceof HTMLSelectElement) || !eventLog) {
    throw new Error('Missing provider preview controls');
  }

  const markup = preview.querySelector('#provider-demo-markup');
  const back = /** @type {HTMLButtonElement} */ (preview.querySelector('[data-back-providers]'));
  bindInspector(preview.querySelector('[data-inspector]'));
  const declaration = document.createElement('mpr-auth-provider-chooser');

  function applyLayout() {
    const layout = CHOOSER_LAYOUTS[layoutPicker.value];
    chooser.removeAttribute('data-mpr-auth-provider-selected');
    for (const element of [chooser, declaration]) {
      element.setAttribute('variant', layout.variant);
      element.setAttribute('providers', JSON.stringify(layout.providers));
    }
    markup.textContent = declaration.outerHTML;
    back.hidden = true;
  }
  applyLayout();
  layoutPicker.addEventListener('change', applyLayout);
  back.addEventListener('click', () => {
    applyLayout();
    const email = /** @type {HTMLButtonElement} */ (chooser.querySelector('[data-mpr-auth-provider="email"]'));
    email.focus();
  });

  for (const eventType of PROVIDER_EVENT_TYPES) {
    chooser.addEventListener(eventType, (event) => {
      if (!(event instanceof CustomEvent)) return;
      eventLog.querySelector('[data-provider-event-empty]')?.remove();

      const entry = preview.ownerDocument.createElement('li');
      const { provider, mode } = event.detail;
      if (event.type === 'mpr-auth-provider:select') back.hidden = provider !== 'email';
      entry.textContent = [event.type, provider, mode].filter(Boolean).join(' · ');
      eventLog.prepend(entry);

      if (eventLog.children.length > MAX_EVENT_ENTRIES) {
        eventLog.lastElementChild?.remove();
      }
    });
  }
}
