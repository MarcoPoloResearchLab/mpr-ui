// @ts-check

import { loadLibrary } from '../js/core/backendClient.js';
import { LIBRARY_TEXT as TEXT } from './constants.js';
import { readLibrary, readLocation, videoList, workspaceLink } from './video-library.js';
import { bindDrawer, statusLabel, videoDetails } from './video-details.js';

/**
 * @typedef {{clear(): void, setSelected(id: string, checked: boolean): void,
 *   isSelected(id: string): boolean, getSelectedIds(): string[]}} VideoSelection
 * @typedef {HTMLElement & {toggleSidebar(): void, collapsed: boolean}} WorkspaceLayout
 */

const byId = id => document.getElementById(id);
const overview = document.body.dataset.demoPage === 'overview';
const layout = /** @type {WorkspaceLayout} */ (byId('entity-demo-layout'));
const sidebar = byId('entity-demo-sidebar');
const playlistPicker = /** @type {HTMLSelectElement} */ (byId('playlist-picker'));
const sectionPicker = /** @type {HTMLSelectElement} */ (byId('section-picker'));
const workspace = byId('entity-demo-workspace');
const search = /** @type {HTMLInputElement} */ (byId('entity-demo-search-input'));
const list = byId('entity-demo-video-list');
const fullLink = /** @type {HTMLAnchorElement} */ (byId('full-workspace'));
const phone = matchMedia('(max-width: 46rem)');

function buttonWithCount(label, count) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', label);
  const total = document.createElement('span');
  total.textContent = count;
  button.append(total);
  return button;
}

function playlistTile(playlist) {
  const tile = document.createElement('mpr-entity-tile');
  tile.dataset.playlistId = playlist.id;
  const button = buttonWithCount(playlist.title, playlist.videoCount);
  button.slot = 'title';
  tile.append(button);
  return tile;
}

function videoCard(video, checked) {
  const card = document.createElement('mpr-entity-card');
  card.dataset.demoVideoId = video.id;
  card.setAttribute('density', 'compact');
  card.setAttribute('layout', 'tile');
  if (!overview) {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.slot = 'select';
    checkbox.dataset.demoVideoSelect = video.id;
    checkbox.setAttribute('aria-label', TEXT.select(video.title));
    checkbox.checked = checked;
    card.append(checkbox);
  }
  const title = document.createElement('button');
  title.type = 'button';
  title.slot = 'title';
  title.textContent = video.title;
  title.dataset.demoVideoAction = 'details';
  title.dataset.videoId = video.id;
  const metadata = document.createElement('span');
  metadata.slot = 'meta';
  metadata.textContent = [video.duration, video.metric].join('  ·  ');
  const status = statusLabel(video.status);
  status.slot = 'actions';
  card.append(title, metadata, status);
  return card;
}

function updateAttribute(host, name, value) {
  if (host.getAttribute(name) !== String(value)) host.setAttribute(name, String(value));
}

function mountLibrary(library) {
  const query = new URLSearchParams(location.search);
  const initial = readLocation(library, query);
  const { MPRUI } = /** @type {Window & typeof globalThis & {MPRUI: {createSelectionState(): VideoSelection}}} */ (window);
  const selection = MPRUI.createSelectionState();
  const inspect = bindDrawer(byId('entity-demo-drawer'));
  let playlist = initial.playlist;
  let inspected = overview || query.has('video') ? initial.video : null;
  let pages = initial.pages;
  let pending = 0;

  const sectionPlaylists = key => library.playlists.filter(entry => entry.sectionKey === key);
  const findVideo = id => playlist.pages.flat().find(video => video.id === id);

  function renderInspection() {
    for (const card of list.children) {
      const current = card.getAttribute('data-demo-video-id') === inspected?.id;
      card.toggleAttribute('selected', current);
      card.querySelector('button').setAttribute('aria-current', String(current));
    }
    if (overview) {
      byId('video-preview').replaceChildren(videoDetails(inspected, true));
      fullLink.href = workspaceLink(fullLink.href, playlist.id, inspected.id);
    }
  }

  function renderRows() {
    const focus = /** @type {HTMLElement} */ (document.activeElement);
    const term = overview ? '' : search.value;
    const selected = selection.getSelectedIds();
    const { videos, hiddenCount, loadedCount } = videoList(playlist, pages, term, selected);
    byId('video-count').textContent = term.trim() ? TEXT.matches(videos.length, loadedCount) :
      TEXT.loaded(loadedCount, playlist.videoCount);
    if (!overview) {
      const nextPage = playlist.pages[pages];
      updateAttribute(workspace, 'selection-count', selected.length);
      updateAttribute(workspace, 'empty', !videos.length);
      updateAttribute(workspace, 'can-load-more', Boolean(nextPage));
      if (nextPage) {
        workspace.querySelector('[data-mpr-entity-workspace="load-more-button"]').textContent = TEXT.load(nextPage.length);
      }
      byId('selection-actions').hidden = !selected.length;
      byId('selection-count').textContent = TEXT.selected(selected.length, hiddenCount);
    }
    list.replaceChildren(...videos.map(video => videoCard(video, selection.isSelected(video.id))));
    renderInspection();
    if (focus.dataset.demoVideoSelect) {
      const checkbox = list.querySelector('[data-demo-video-select="' + CSS.escape(focus.dataset.demoVideoSelect) + '"]');
      if (checkbox instanceof HTMLInputElement) checkbox.focus();
    } else if (focus.isConnected && document.activeElement !== focus) {
      focus.focus({ preventScroll: true });
    }
  }

  function renderNavigation() {
    const current = overview ? playlist.id : playlist.sectionKey;
    for (const button of sidebar.querySelectorAll('[data-mpr-sidebar-key]')) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-mpr-sidebar-key') === current));
    }
    const options = overview ? library.playlists : sectionPlaylists(current);
    playlistPicker.replaceChildren(...options.map(entry => new Option(entry.title, entry.id)));
    playlistPicker.value = playlist.id;
    if (overview) return;
    sectionPicker.value = current;
    const rail = byId('entity-demo-rail-items');
    if (rail.dataset.section !== current) {
      rail.dataset.section = current;
      rail.replaceChildren(...options.map(playlistTile));
    }
    for (const tile of rail.children) {
      tile.querySelector('button').setAttribute('aria-pressed', String(tile.getAttribute('data-playlist-id') === playlist.id));
    }
  }

  function changePlaylist(next) {
    if (next === playlist) return;
    cancelAnimationFrame(pending);
    pending = 0;
    selection.clear();
    playlist = next;
    inspected = overview ? playlist.pages[0][0] : null;
    pages = 1;
    if (!overview) search.value = '';
    renderNavigation();
    renderRows();
  }

  function choosePlaylist(id) {
    changePlaylist(library.playlists.find(entry => entry.id === id));
  }

  const choices = overview ? library.playlists.map(entry => [entry.title, entry.id, entry.videoCount]) :
    library.sections.map(entry => [entry.label, entry.key, sectionPlaylists(entry.key).length]);
  byId('entity-demo-sidebar-items').replaceChildren(...choices.map(([label, key, count]) => {
    const button = buttonWithCount(label, count);
    button.dataset.mprSidebarKey = key;
    return button;
  }));
  sidebar.addEventListener('mpr-sidebar-nav:change', /** @param {CustomEvent} event */ event => {
    const { detail } = event;
    if (overview) choosePlaylist(detail.key);
    else if (detail.key !== playlist.sectionKey) changePlaylist(sectionPlaylists(detail.key)[0]);
  });
  sidebar.setAttribute('dense', 'true');
  playlistPicker.addEventListener('change', () => choosePlaylist(playlistPicker.value));
  list.addEventListener('click', event => {
    const target = /** @type {Element} */ (event.target);
    const trigger = /** @type {HTMLButtonElement} */ (target.closest('[data-video-id]'));
    if (!trigger) return;
    inspected = findVideo(trigger.dataset.videoId);
    renderInspection();
    trigger.focus({ preventScroll: true });
    if (!overview || phone.matches) inspect(trigger, inspected);
  });

  if (!overview) {
    sectionPicker.replaceChildren(...library.sections.map(section => new Option(section.label, section.key)));
    sectionPicker.addEventListener('change', () => changePlaylist(sectionPlaylists(sectionPicker.value)[0]));
    byId('entity-demo-rail-items').addEventListener('click', event => {
      const target = /** @type {Element} */ (event.target);
      const tile = target.closest('[data-playlist-id]');
      if (tile) choosePlaylist(tile.getAttribute('data-playlist-id'));
    });
    const toggle = byId('entity-demo-sidebar-toggle');
    toggle.addEventListener('click', () => {
      layout.toggleSidebar();
      toggle.title = layout.collapsed ? TEXT.show : TEXT.hide;
      toggle.setAttribute('aria-label', toggle.title);
      toggle.setAttribute('aria-expanded', String(!layout.collapsed));
    });
    search.addEventListener('input', renderRows);
    list.addEventListener('change', event => {
      const target = /** @type {HTMLInputElement} */ (event.target);
      selection.setSelected(target.dataset.demoVideoSelect, target.checked);
      renderRows();
    });
    byId('entity-demo-open-playlist').addEventListener('click', event => inspect(event.currentTarget, playlist, true));
    byId('entity-demo-open-selected').addEventListener('click', event => {
      inspect(event.currentTarget, findVideo(selection.getSelectedIds()[0]));
    });
    byId('entity-demo-clear-selection').addEventListener('click', () => {
      selection.clear();
      renderRows();
      search.focus();
    });
    workspace.addEventListener('mpr-entity-workspace:load-more', () => {
      if (pending || pages === playlist.pages.length) return;
      pending = requestAnimationFrame(() => {
        const firstNewId = playlist.pages[pages][0].id;
        pages += 1;
        pending = 0;
        renderRows();
        const added = list.querySelector('[data-video-id="' + CSS.escape(firstNewId) + '"]');
        if (added instanceof HTMLButtonElement) added.focus();
        else search.focus();
      });
    });
  }
  renderNavigation();
  renderRows();
  byId('entity-demo-loaded').hidden = false;
  if (location.hash) byId(location.hash.slice(1))?.scrollIntoView();
}

Promise.all([loadLibrary(), customElements.whenDefined('mpr-entity-workspace')])
  .then(([catalog]) => mountLibrary(readLibrary(catalog)))
  .catch(error => {
    byId('entity-demo-error').hidden = false;
    console.error(error);
  })
  .finally(() => { byId('entity-demo-loading').hidden = true; });
