const { test, expect } = require('@playwright/test');

function stripLocale(pathname) {
  return (pathname.replace(/^\/[a-z]{2}(?=\/|$)/i, '') || '/').replace(/\/$/, '') || '/';
}

function normalize(pathname) {
  return pathname.replace(/\/$/, '') || '/';
}

async function gotoWithStatus(page, path) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  return response ? response.status() : null;
}

test.describe('Guest and user route flow', () => {
  test('public route points are reachable for guest', async ({ page }) => {
    const publicRoutes = [
      '/', '/about-us', '/auth/login', '/auth/register', '/cart', '/checkout',
      '/collections', '/contact-us', '/faq', '/offers', '/search', '/track-order', '/order/tracking',
    ];

    for (const route of publicRoutes) {
      const status = await gotoWithStatus(page, route);
      const current = normalize(stripLocale(new URL(page.url()).pathname));
      const expected = normalize(route);

      expect.soft(status, `status for ${route}`).toBeLessThan(400);
      expect.soft(current, `route mismatch for ${route}`).toBe(expected);
    }
  });

  test('protected user routes are blocked for guest', async ({ page }) => {
    const protectedRoutes = [
      '/account/dashboard', '/account/order', '/account/addresses', '/wishlist', '/compare',
    ];

    for (const route of protectedRoutes) {
      const status = await gotoWithStatus(page, route);
      const current = normalize(stripLocale(new URL(page.url()).pathname));
      const expected = normalize(route);

      expect.soft(status, `status for ${route}`).toBeLessThan(400);
      expect.soft(current, `protected route should not be directly reachable: ${route}`).not.toBe(expected);
    }
  });

  test('tracking form flow submits to order details', async ({ page }) => {
    await gotoWithStatus(page, '/order/tracking');

    await expect(page.locator('#order_number')).toBeVisible();
    await expect(page.locator('#email_or_phone')).toBeVisible();

    await page.locator('#order_number').fill('testorder');
    await page.locator('#email_or_phone').fill('testuser');
    await page.locator('#email_or_phone').press('Enter');

    await expect(page).toHaveURL(/\/([a-z]{2}\/)?order\/details\?/i, { timeout: 15000 });
  });
});
