// @ts-check

import { AUTH_DEMO_EVENT } from './auth-constants.js';

export const SETTINGS_MENU_ACTION = 'demo-account-settings';

/**
 * Connects the demo user menu to the native settings dialog.
 * @param {Element} userMenu
 * @param {HTMLDialogElement} dialog
 */
export function bindSettingsDialog(userMenu, dialog) {
  userMenu.addEventListener(AUTH_DEMO_EVENT.USER_MENU_ITEM, (event) => {
    if (event instanceof CustomEvent && event.detail.action === SETTINGS_MENU_ACTION) {
      dialog.showModal();
    }
  });
}
