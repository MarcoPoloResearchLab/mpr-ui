// @ts-check

const { test, expect } = require('./support/browserCoverage');

const BASE_URL = process.env.MPR_UI_DEMO_BASE_URL || 'http://127.0.0.1:4177';
const WORKSPACE_URL = new URL('/demo/entity-workspace.html', BASE_URL).href;

test('workspace loads directly with the public fixture', async ({ page }) => {
  await page.goto(WORKSPACE_URL);
  await expect(page.getByRole('heading', { name: 'Video library', exact: true })).toBeVisible();
  await expect(page.locator('[data-demo-video-id="launch-briefing"]')).toBeVisible();
  await expect(page.locator('#entity-demo-error')).toBeHidden();
  await expect(page.locator('mpr-entity-tile[data-playlist-id="launch-queue"] article')).toHaveCount(1);
});

for (const width of [320, 390, 1280]) {
  test('the first videos and readable details fit at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : 844 });
    await page.goto(WORKSPACE_URL);
    if (width < 600) {
      await page.getByLabel('Section', { exact: true }).selectOption('research');
      await expect(page.getByLabel('Playlist', { exact: true })).toHaveValue('field-notes');
      await page.getByLabel('Section', { exact: true }).selectOption('releases');
      await page.getByLabel('Playlist', { exact: true }).selectOption('launch-queue');
    }
    const rows = page.locator('[data-demo-video-id]');
    await expect(rows.nth(width === 1280 ? 2 : 1)).toBeInViewport({ ratio: 1 });
    const title = rows.first().getByRole('button');
    await title.click();
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('button', { name: 'Dismiss video details' })).toBeFocused();
    await expect(drawer.locator('dt').first()).toHaveText('Owner');
    await expect(drawer.locator('dd').first()).toHaveText('Andrea');
    await expect(drawer.locator('.entity-demo__drawer-tags')).toContainText('briefing');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    await expect(title).toBeFocused();
  });
}

test('the featured workspace opens from the overview', async ({ page }) => {
  await page.goto(BASE_URL);
  await page.getByRole('button', { name: 'Live Cuts' }).click();
  const video = page.locator('[data-demo-video-id]').nth(1);
  await video.getByRole('button').click();
  const videoId = await video.getAttribute('data-demo-video-id');
  await expect(page.locator('#video-preview')).toContainText(await video.getByRole('button').innerText());
  await page.getByRole('link', { name: 'Full workspace' }).click();
  await expect(page).toHaveURL(WORKSPACE_URL + '?playlist=live-cuts&video=' + videoId);
  await expect(page.locator('[data-demo-video-id="' + videoId + '"]')).toHaveAttribute('selected', /^(true)?$/);
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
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
  await expect(playlist).toHaveAttribute('aria-pressed', 'true');
  await expect(playlist).toBeFocused();
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('data-mpr-detail-drawer-open', 'false');
  await page.getByRole('button', { name: 'Playlist details' }).click();
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('heading', 'Live Cuts');
  await page.keyboard.press('Escape');
  await expect(page.locator('#entity-demo-drawer')).toHaveAttribute('data-mpr-detail-drawer-open', 'false');

  await page.locator('[data-mpr-sidebar-key="research"]').click();
  await expect(page.locator('#playlist-picker')).toHaveValue('field-notes');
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

test('choosing the active section keeps the playlist, selection and search', async ({ page }) => {
  await page.goto(WORKSPACE_URL);
  await page.getByRole('button', { name: 'Live Cuts' }).click();
  const checkbox = page.locator('[data-demo-video-select="live-opener"]');
  await checkbox.check();
  const search = page.getByRole('searchbox');
  await search.fill('opener');
  await page.locator('[data-mpr-sidebar-key="releases"]').click();
  await expect(page.locator('#playlist-picker')).toHaveValue('live-cuts');
  await expect(checkbox).toBeChecked();
  await expect(search).toHaveValue('opener');
});

test('workspace ignores concurrent load-more clicks', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(WORKSPACE_URL);
  await page.locator('[data-mpr-sidebar-key="research"]').click();
  await expect(page.locator('#playlist-picker')).toHaveValue('field-notes');
  const loadMoreButton = page.locator('[data-mpr-entity-workspace="load-more-button"]');
  await expect(loadMoreButton).toBeVisible();
  await loadMoreButton.evaluate((button) => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });

  await expect(page.locator('#video-count')).toHaveText('4 of 4 loaded');
  await expect(page.locator('[data-demo-video-id="field-notes-04"]')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('filtering preserves selection and clearing it keeps the search usable', async ({ page }) => {
  await page.goto(WORKSPACE_URL);
  await page.locator('[data-demo-video-select="launch-briefing"]').check();
  const search = page.getByRole('searchbox');
  await search.fill('Caption walkthrough');
  await expect(page.locator('#selection-count')).toHaveText('1 selected · 1 hidden by filter');
  await search.fill('no matches for this title');
  await expect(page.locator('[slot="empty"]')).toBeVisible();
  await expect(search).toBeFocused();
  await page.getByRole('button', { name: 'Inspect first selected' }).click();
  await expect(page.getByRole('dialog')).toContainText('Andrea');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(search).toBeFocused();
  await search.clear();
  await expect(page.locator('[data-demo-video-select="launch-briefing"]')).not.toBeChecked();
});

test('overview on a phone shows details in the drawer and keeps the chosen video', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE_URL);
  await page.getByLabel('Playlist', { exact: true }).selectOption('live-cuts');
  const title = page.locator('[data-demo-video-action]').last();
  const videoId = await title.getAttribute('data-video-id');
  await title.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss video details' }).click();
  await expect(title).toBeFocused();
  await expect(page.getByRole('link', { name: 'Full workspace' }))
    .toHaveAttribute('href', WORKSPACE_URL + '?playlist=live-cuts&video=' + videoId);
});
