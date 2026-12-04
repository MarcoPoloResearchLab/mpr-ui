// @ts-check

const { test, expect } = require('./support/browserCoverage');

const BASE_URL = process.env.MPR_UI_DEMO_BASE_URL || 'http://127.0.0.1:4177';
const WORKSPACE_URL = new URL('/demo/entity-workspace.html', BASE_URL).href;

test('workspace loads directly with the public fixture', async ({ page }) => {
  await page.goto(WORKSPACE_URL);
  await expect(page.getByRole('heading', { name: 'Workspace', exact: true })).toBeVisible();
  await expect(page.locator('[data-demo-video-id="launch-briefing"]')).toBeVisible();
  await expect(page.locator('#entity-demo-error')).toBeHidden();
  await expect(page.locator('mpr-entity-tile[data-playlist-id="launch-queue"] article')).toHaveCount(1);
});

test('the mobile playlist rail can advance when it overflows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WORKSPACE_URL);
  const nextPlaylist = page.locator('[data-mpr-entity-rail="next"]');
  await expect(nextPlaylist).toBeEnabled();
  await nextPlaylist.click();
  await expect(page.locator('[data-mpr-entity-rail="prev"]')).toBeEnabled();
});

test('the featured workspace opens from the overview', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.getByRole('link', { name: 'Try the workspace' }).click();
  await expect(page).toHaveURL(WORKSPACE_URL);
  await expect(page.locator('[data-demo-video-id="launch-briefing"]')).toBeVisible();
});

test('a direct link to the video list scrolls after its data loads', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto(WORKSPACE_URL + '#entity-demo-video-list');
  await expect(page.locator('[data-demo-video-id="launch-briefing"]')).toBeInViewport();
});

test('workspace switches playlists independently of details and exercises selection and pagination', async ({ page }) => {
  await page.goto(WORKSPACE_URL);
  await expect(page.locator('mpr-workspace-layout#entity-demo-layout')).toBeVisible();
  await expect(page.locator('[data-demo-video-id="launch-briefing"]')).toBeVisible();

  const playlist = page.getByRole('button', { name: 'Live Cuts' });
  await playlist.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#entity-demo-playlist-title')).toHaveText('Live Cuts');
  await expect(playlist).toBeFocused();
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('data-mpr-detail-drawer-open', 'false');
  await page.getByRole('button', { name: 'Playlist details' }).click();
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('heading', 'Live Cuts');
  await page.keyboard.press('Escape');
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('data-mpr-detail-drawer-open', 'false');

  await page.locator('[data-mpr-sidebar-key="research"]').click();
  await expect(page.locator('#entity-demo-playlist-title')).toHaveText('Field Notes');
  await expect(page.locator('mpr-entity-tile[data-playlist-id="field-notes"]')).toBeVisible();
  const firstVideo = page.locator('input[data-demo-video-select="field-notes-01"]');
  await firstVideo.focus();
  await page.keyboard.press('Space');
  await expect(firstVideo).toBeFocused();
  await expect(page.locator('#entity-demo-workspace')).toHaveAttribute('data-mpr-entity-workspace-selection-count', '1');
  await page.locator('[data-mpr-entity-workspace="load-more-button"]').click();
  await expect(page.locator('[data-demo-video-id="field-notes-04"]')).toBeVisible();
  await page.locator('[data-demo-video-action="details"][data-video-id="field-notes-02"]').click();
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('data-mpr-detail-drawer-open', 'true');
});

test('workspace ignores concurrent load-more clicks', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(WORKSPACE_URL);
  await page.locator('[data-mpr-sidebar-key="research"]').click();
  await expect(page.locator('#entity-demo-playlist-title')).toHaveText('Field Notes');
  const loadMoreButton = page.locator('[data-mpr-entity-workspace="load-more-button"]');
  await expect(loadMoreButton).toBeVisible();
  await loadMoreButton.evaluate((button) => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });

  await expect(page.locator('#entity-demo-pagination')).toHaveText('Page 2 of 2');
  await expect(page.locator('[data-demo-video-id="field-notes-04"]')).toBeVisible();
  expect(pageErrors).toEqual([]);
});
