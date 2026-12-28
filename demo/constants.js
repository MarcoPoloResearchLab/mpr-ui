// @ts-check

export const DEMO_PAGES = Object.freeze({
  overview: { label: 'MPR UI', path: 'index.html' },
  components: { label: 'Components', path: 'demo/components.html' },
  workspace: { label: 'Workspace', path: 'demo/entity-workspace.html' },
  authentication: { label: 'Authentication', path: 'demo/tauth-demo.html' },
});

export const DEMO_TEXT = Object.freeze({
  skip: 'Skip to content',
  navigation: 'Demo suite',
  projectLinks: 'Project links',
  docs: 'Docs',
  theme: 'Dark theme',
  local: 'Local build',
  unavailable: 'Release unavailable',
  lab: 'Marco Polo Research Lab',
  source: 'View source',
  changelog: 'Changelog',
  project: 'GitHub',
});

export const PROJECT_URL = 'https://github.com/MarcoPoloResearchLab/mpr-ui';
export const PUBLIC_ORIGIN = 'https://ui.mprlab.com';
export const SITE_THEME = Object.freeze({
  modes: ['light', 'dark'], initialMode: 'dark', storageKey: 'mpr-ui:demo-site',
  control: { kind: 'switch', choices: { off: 'light', on: 'dark' } },
});

/** Validate the deployed semantic version before using it as a GitHub ref. */
export function releaseSource(marker) {
  if (marker.schema_version !== 2 || typeof marker.version !== 'string' ||
      !/^v\d+\.\d+\.\d+$/.test(marker.version)) throw new Error('Invalid MPR UI release marker');
  return PROJECT_URL + '/blob/' + marker.version + '/';
}

export const LIBRARY_TEXT = Object.freeze({
  video: 'Video details', playlist: 'Playlist details', owner: 'Owner', visibility: 'Visibility',
  duration: 'Duration', score: 'Score', views: 'Audience', notes: 'Review notes',
  tags: 'Tags', hide: 'Hide sections', show: 'Show sections',
  dismissVideo: 'Dismiss video details', dismissPlaylist: 'Dismiss playlist details',
  select: title => 'Select ' + title,
  load: count => `Load ${count} more`,
  loaded: (count, total) => `${count} of ${total} loaded`,
  matches: (count, total) => `${count} of ${total} match`,
  selected: (count, hidden) => `${count} selected` + (hidden ? ` · ${hidden} hidden by filter` : ''),
});

export const GALLERY_TEXT = Object.freeze({
  waiting: 'Interact with the example to see its events.',
  static: 'This component displays content without emitting public events.',
  live: 'This example uses a TAuth session on the Authentication page.',
  workspace: 'Full workspace', auth: 'Open authentication', details: 'Video details',
  extra: 'Caption walkthrough', error: 'The sample video could not be loaded.',
});
