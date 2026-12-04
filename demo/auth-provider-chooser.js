// @ts-check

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
  const layoutPicker = preview.querySelector('[data-auth-provider-variant]');
  const eventLog = preview.querySelector('#provider-demo-event-log');
  if (!chooser || !(layoutPicker instanceof HTMLSelectElement) || !eventLog) {
    throw new Error('Missing provider preview controls');
  }

  layoutPicker.addEventListener('change', () => {
    const layout = CHOOSER_LAYOUTS[layoutPicker.value];
    chooser.setAttribute('variant', layout.variant);
    chooser.setAttribute('providers', JSON.stringify(layout.providers));
  });

  for (const eventType of PROVIDER_EVENT_TYPES) {
    chooser.addEventListener(eventType, (event) => {
      if (!(event instanceof CustomEvent)) return;
      eventLog.querySelector('[data-provider-event-empty]')?.remove();

      const entry = preview.ownerDocument.createElement('li');
      entry.textContent = event.type + ' ' + JSON.stringify(event.detail);
      eventLog.append(entry);

      if (eventLog.children.length > MAX_EVENT_ENTRIES) {
        eventLog.firstElementChild?.remove();
      }
    });
  }
}
