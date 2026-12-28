// @ts-check

const RELEASE_MARKER = new URL('../../.mprlab-release.json', import.meta.url);
const LIBRARY_DATA = new URL('../../demo/entity-workspace.json', import.meta.url);

async function readJson(resource) {
  const response = await fetch(resource, { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`Cannot load ${resource.pathname} (${response.status})`);
  return response.json();
}

/** Load the sample library from this site's public directory. */
export function loadLibrary() {
  return readJson(LIBRARY_DATA);
}

/** Read the marker installed by the Pages publisher. */
export function loadRelease() {
  return readJson(RELEASE_MARKER);
}
