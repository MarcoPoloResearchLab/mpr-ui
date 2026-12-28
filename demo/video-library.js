// @ts-check

/**
 * @typedef {{key: string, label: string}} Section
 * @typedef {{id: string, title: string, summary: string, status: string, owner: string,
 *   footer: string, metric: string, watchScore: string, meta: string,
 *   tags: string[], details: string[]}} VideoRecord
 * @typedef {VideoRecord & {search: string, dateLabel: string, date: string, duration: string}} Video
 * @typedef {{id: string, sectionKey: string, title: string, owner: string, visibility: string,
 *   description: string, summary: string, videoCount: number, tags: string[],
 *   stats: {label: string, value: string}[]}} PlaylistRecord
 * @typedef {PlaylistRecord & {pages: Video[][]}} Playlist
 * @typedef {{defaults: {playlistId: string, sectionKey: string}, sections: Section[],
 *   playlists: PlaylistRecord[], videosByPlaylistId: Record<string, {items: VideoRecord[]}[]>}} Catalog
 * @typedef {{sections: Section[], playlists: Playlist[], defaults: Catalog['defaults']}} Library
 */

const VIDEO_META = /^(Published|Captured) (.+) · (\d+)m ([0-5]\d)s$/;
const PLAYLIST_ID = 'playlist';
const VIDEO_ID = 'video';

function requireStrings(record, fields) {
  for (const field of fields) {
    if (typeof record[field] !== 'string' || !record[field].trim()) {
      throw new Error(`Invalid library field: ${field}`);
    }
  }
}

/** @param {VideoRecord} video @returns {Video} */
function readVideo(video) {
  requireStrings(video, ['id', 'title', 'summary', 'status', 'owner', 'footer', 'metric', 'watchScore', 'meta']);
  const parts = VIDEO_META.exec(video.meta);
  if (!parts || ![video.tags, video.details].every(values =>
    Array.isArray(values) && values.every(value => typeof value === 'string'))) {
    throw new Error(`Invalid video details: ${video.id}`);
  }
  const [, dateLabel, date, minutes, seconds] = parts;
  const search = [video.title, video.summary, video.meta, ...video.tags].join(' ').toLowerCase();
  return { ...video, search, dateLabel, date, duration: minutes + ':' + seconds };
}

/**
 * Validate the sample catalog and assemble each playlist with its pages.
 * @param {Catalog} catalog
 * @returns {Library}
 */
export function readLibrary({ defaults, sections, playlists, videosByPlaylistId }) {
  if (!Array.isArray(sections) || !Array.isArray(playlists) || !sections.length || !playlists.length) {
    throw new Error('Missing library sections or playlists');
  }
  for (const section of sections) {
    requireStrings(section, ['key', 'label']);
    if (!playlists.some(playlist => playlist.sectionKey === section.key)) {
      throw new Error(`Empty section: ${section.key}`);
    }
  }
  const catalog = playlists.map(playlist => {
    requireStrings(playlist, ['id', 'sectionKey', 'title', 'owner', 'visibility', 'description', 'summary']);
    const source = videosByPlaylistId[playlist.id];
    if (!sections.some(section => section.key === playlist.sectionKey) ||
        !Array.isArray(source) || !source.length || !Array.isArray(playlist.stats) ||
        !Array.isArray(playlist.tags) || !playlist.tags.every(tag => typeof tag === 'string')) {
      throw new Error(`Invalid playlist: ${playlist.id}`);
    }
    playlist.stats.forEach(stat => requireStrings(stat, ['label', 'value']));
    const pages = source.map(({ items }) => {
      if (!Array.isArray(items) || !items.length) throw new Error(`Empty page: ${playlist.id}`);
      return items.map(readVideo);
    });
    const ids = pages.flat().map(video => video.id);
    if (ids.length !== playlist.videoCount || new Set(ids).size !== ids.length) {
      throw new Error(`Inconsistent video list: ${playlist.id}`);
    }
    return { ...playlist, pages };
  });
  if (!catalog.some(playlist => playlist.id === defaults.playlistId && playlist.sectionKey === defaults.sectionKey) ||
      new Set(catalog.map(playlist => playlist.id)).size !== catalog.length ||
      new Set(sections.map(section => section.key)).size !== sections.length) {
    throw new Error('Invalid library identifiers');
  }
  return { sections, playlists: catalog, defaults };
}

/**
 * Resolve an explicit playlist and video, including videos after the first page.
 * @param {Library} library
 * @param {URLSearchParams} query
 */
export function readLocation(library, query) {
  const playlistId = query.has(PLAYLIST_ID) ? query.get(PLAYLIST_ID) : library.defaults.playlistId;
  const playlist = library.playlists.find(entry => entry.id === playlistId);
  if (!playlist) throw new Error('Unknown playlist');
  const videoId = query.has(VIDEO_ID) ? query.get(VIDEO_ID) : playlist.pages[0][0].id;
  const pageIndex = playlist.pages.findIndex(items => items.some(video => video.id === videoId));
  if (pageIndex < 0) throw new Error('Unknown video in playlist');
  return { playlist, video: playlist.pages[pageIndex].find(video => video.id === videoId), pages: pageIndex + 1 };
}

/** Transfer the inspected video independently of checkbox selection. */
export function workspaceLink(address, playlistId, videoId) {
  const destination = new URL(address);
  destination.searchParams.set(PLAYLIST_ID, playlistId);
  destination.searchParams.set(VIDEO_ID, videoId);
  return destination.href;
}

/**
 * Return the visible rows, loaded count and number of selected rows hidden by search.
 * @param {Playlist} playlist
 * @param {number} pageCount
 * @param {string} query
 * @param {string[]} selectedIds
 */
export function videoList(playlist, pageCount, query, selectedIds) {
  const loaded = playlist.pages.slice(0, pageCount).flat();
  const term = query.trim().toLowerCase();
  const videos = loaded.filter(video => video.search.includes(term));
  const visible = new Set(videos.map(video => video.id));
  return {
    videos,
    loadedCount: loaded.length,
    hiddenCount: selectedIds.filter(id => !visible.has(id)).length,
  };
}
