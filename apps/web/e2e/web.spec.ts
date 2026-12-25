import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const SUPABASE = 'http://127.0.0.1:54997';

async function signIn(page: Page, password = 'correct horse') {
  await page.goto('/');
  await page.getByLabel('Email').fill('adi@example.com');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** A red square on white, as a PNG. */
async function photoOf(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 600;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#f4f4f4';
    context.fillRect(0, 0, 600, 600);
    context.fillStyle = '#c01818';
    context.fillRect(150, 130, 300, 340);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1]!, 'base64');
}

test.beforeEach(async ({ request }) => void (await request.get(`${SUPABASE}/reset`)));

test('a wrong password lets nobody in', async ({ page }) => {
  await signIn(page, 'wrong password');
  await expect(page.getByRole('alert').filter({ hasText: /./ })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
});

test('a piece is edited, and the filters are still there afterwards', async ({ page }) => {
  await signIn(page);
  await page.getByRole('link', { name: 'Wardrobe' }).click();
  await page.getByLabel('Search wardrobe').fill('tee');
  await expect(page.getByRole('region', { name: 'Pieces' }).getByRole('button')).toHaveCount(1);
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page).toHaveURL('/wardrobe/edit/g1');
  await page.getByLabel('Name (optional)').fill('Old black tee');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL('/wardrobe');
  await expect(page.getByLabel('Search wardrobe')).toHaveValue('tee');
  await expect(page.getByRole('heading', { name: 'Old black tee' })).toBeVisible();
});

test('unsaved changes are asked about, by a link and by going back', async ({ page }) => {
  const questions: string[] = [];
  let answer = false;
  page.on('dialog', async (dialog) => {
    questions.push(dialog.message());
    await (answer ? dialog.accept() : dialog.dismiss());
  });
  await signIn(page);
  await page.getByRole('link', { name: 'Wardrobe' }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  const name = page.getByLabel('Name (optional)');
  await name.fill('Changed');

  await page.getByRole('link', { name: 'History' }).click();
  await expect.poll(() => questions.length).toBe(1);
  await expect(page).toHaveURL('/wardrobe/edit/g1');
  await page.evaluate(() => history.back());
  await expect.poll(() => questions.length).toBe(2);
  await expect(page).toHaveURL('/wardrobe/edit/g1');
  await expect(name).toHaveValue('Changed');

  answer = true;
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL('/wardrobe');
  await expect(page.getByRole('heading', { name: 'Black tee' })).toBeVisible();
  expect(questions).toHaveLength(3);
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page).toHaveURL('/history');
  expect(questions).toHaveLength(3);
});

test('a piece is cut out of a photo and saved', async ({ page }) => {
  test.setTimeout(120_000); // It downloads the model of the cut-out tool, about 30 MB.
  await signIn(page);
  await page.getByRole('link', { name: 'Wardrobe' }).click();
  await page.getByRole('link', { name: 'Add a piece' }).click();
  await page.getByRole('button', { name: 'T-shirt', exact: true }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose a photo' }).click()]);
  await chooser.setFiles({ name: 'tee.png', mimeType: 'image/png', buffer: await photoOf(page) });
  await page.getByAltText('Your photo').click();
  await expect(page.getByAltText('Cut-out')).toBeVisible({ timeout: 90_000 });
  // Another light is worked out in the worker.
  for (const look of await page.getByRole('radiogroup', { name: 'Light' }).getByRole('radio').all()) await look.click();
  await expect(page.getByText('could not be evened out')).toHaveCount(0);
  await page.getByRole('button', { name: 'Use this cut-out' }).click();
  await page.getByLabel('Name (optional)').fill('Red tee');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL('/wardrobe');
  await expect(page.getByRole('button', { name: 'Red tee' }).first()).toBeVisible();
});

test('every page opens by its address, is accessible, and breaks nothing', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const path of ['/', '/wardrobe', '/wardrobe/add', '/wardrobe/edit/g1', '/friends', '/friends/p1', '/friends/p1/steal', '/history', '/profile']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.map(({ id, nodes }) => `${path} ${id}: ${nodes[0]?.html}`)).toEqual([]);
  }
  expect(problems).toEqual([]);
});

test('an unknown address says so', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const response = await page.goto('/nothing-here');
  expect(response?.status()).toBe(404);
  await expect(page.getByText('This page does not exist')).toBeVisible();
});

test('the link of a forgotten password asks for a new one', async ({ page, request }) => {
  const { access_token, refresh_token } = await (await request.post(`${SUPABASE}/auth/v1/token`, { data: {} })).json();
  await page.goto(`/#access_token=${access_token}&refresh_token=${refresh_token}&expires_in=3600&token_type=bearer&type=recovery`);
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
});

test('somebody who was signed in to the old website still is', async ({ page, request }) => {
  const session = await (await request.post(`${SUPABASE}/auth/v1/token`, { data: {} })).json();
  await page.addInitScript((value) => localStorage.setItem('oevfits-web', value), JSON.stringify(session));
  await page.goto('/profile');
  await expect(page.getByText('@adi.k')).toBeVisible();
});
