// @ts-check

import { LIBRARY_TEXT as TEXT } from './constants.js';

function textElement(tag, content) {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

/** Render the status as text, including when color cues are unavailable. */
export function statusLabel(status) {
  const label = textElement('span', status);
  label.className = 'video-status';
  label.dataset.status = status;
  return label;
}

function factsList(fields) {
  const list = document.createElement('dl');
  for (const [label, value] of fields) {
    list.append(textElement('dt', label), textElement('dd', value));
  }
  return list;
}

function tagList(tags) {
  const list = document.createElement('ul');
  list.className = 'entity-demo__drawer-tags';
  list.setAttribute('aria-label', TEXT.tags);
  list.append(...tags.map(tag => textElement('li', tag)));
  return list;
}

/** Show the same video facts in the inline inspector and the drawer. */
export function videoDetails(video, inline = false) {
  const fragment = document.createDocumentFragment();
  if (inline) fragment.append(textElement('h3', video.title));
  fragment.append(statusLabel(video.status), textElement('p', video.summary), factsList([
    [TEXT.owner, video.owner], [video.dateLabel, video.date], [TEXT.duration, video.duration],
    [TEXT.views, video.metric], [TEXT.score, video.watchScore],
  ]), tagList(video.tags));
  if (!inline) {
    const notes = document.createElement('ul');
    notes.append(...video.details.map(note => textElement('li', note)));
    fragment.append(textElement('h3', TEXT.notes), notes, textElement('p', video.footer));
  }
  return fragment;
}

function playlistDetails(playlist) {
  const fragment = document.createDocumentFragment();
  fragment.append(textElement('p', playlist.summary), factsList([
    [TEXT.owner, playlist.owner], [TEXT.visibility, playlist.visibility],
    ...playlist.stats.map(stat => [stat.label, stat.value]),
  ]), tagList(playlist.tags));
  return fragment;
}

/** Keep the page inert while the MPR drawer owns focus, including dismissal by Escape. */
export function bindDrawer(drawer) {
  const background = /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-demo-header], #demo-main, [data-demo-footer]'));
  let opener;
  drawer.addEventListener('mpr-detail-drawer:open', () => {
    background.forEach(element => { element.inert = true; });
    const close = drawer.querySelector('[data-mpr-detail-drawer="close"]');
    close.setAttribute('aria-label', drawer.getAttribute('subheading') === TEXT.playlist ?
      TEXT.dismissPlaylist : TEXT.dismissVideo);
    close.textContent = '×';
    close.focus();
  });
  drawer.addEventListener('mpr-detail-drawer:close', () => {
    background.forEach(element => { element.inert = false; });
    opener.focus();
  });
  return (trigger, item, isPlaylist = false) => {
    opener = trigger;
    drawer.setAttribute('heading', item.title);
    drawer.setAttribute('subheading', isPlaylist ? TEXT.playlist : TEXT.video);
    drawer.querySelector('[slot="body"]').replaceChildren(isPlaylist ? playlistDetails(item) : videoDetails(item));
    drawer.show();
  };
}
