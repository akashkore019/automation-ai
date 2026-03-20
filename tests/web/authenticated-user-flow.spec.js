const { test, expect } = require('@playwright/test');

function stripLocale(pathname) {
  return (pathname.replace(/^\/[a-z]{2}(?=\/|$)/i, '') || '/').replace(/\/$/, '') || '/';
}

async function gotoAndAssertOk(page, path) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  if (response) {
    expect(response.status(), `status for ${path}`).toBeLessThan(400);
  }
}

async function loginViaApiAndSetCookie(page, context, email, password) {
  const apiBase = (process.env.API_BASE_URL || '').replace(/\/$/, '');
  const apiPrefix = (process.env.API_ROUTE_PREFIX || '/api').replace(/\/$/, '');
  const loginPath = process.env.AUTH_LOGIN_PATH || '/login';
  const emailField = process.env.AUTH_EMAIL_FIELD || 'email';
  const passwordField = process.env.AUTH_PASSWORD_FIELD || 'password';

  const loginUrl = `${apiBase}${apiPrefix}${loginPath}`.replace(/([^:]\/)\/+/g, '$1');
  const payload = { [emailField]: email, [passwordField]: password };

  const response = await page.request.post(loginUrl, {
    data: payload,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  });

  if (!response.ok()) return false;

  let body = {};
  try {
    body = await response.json();
  } catch {
    return false;
  }

  const token =
    body?.access_token ||
    body?.token ||
    body?.data?.access_token ||
    body?.data?.token ||
    null;

  if (!token) return false;

  const host = new URL(process.env.BASE_URL || 'https://namodesi.com/in').hostname;
  await context.addCookies([
    {
      name: 'uat',
      value: token,
      domain: host,
      path: '/',
      httpOnly: false,
      secure: true,
      sameSite: 'Lax',
    },
  ]);

  return true;
}

test.describe('Authenticated user full flow', () => {
  test('login -> dashboard -> order -> details(optional) -> addresses', async ({ page, context }) => {
    const email = process.env.QA_LOGIN_EMAIL;
    const password = process.env.QA_LOGIN_PASSWORD;

    expect(email, 'QA_LOGIN_EMAIL is required').toBeTruthy();
    expect(password, 'QA_LOGIN_PASSWORD is required').toBeTruthy();

    await context.clearCookies();

    await gotoAndAssertOk(page, '/auth/login');

    const hasRecaptcha = (await page.locator('iframe[title*="reCAPTCHA" i]').count()) > 0;
    expect(hasRecaptcha, 'Login is blocked by visible reCAPTCHA in automation').toBeFalsy();

    const tryLogin = async () => {
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();

      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="password"]').fill(password);

      const submitByRole = page.getByRole('button', { name: /login|sign in/i }).first();
      if (await submitByRole.isVisible().catch(() => false)) {
        await submitByRole.click();
      } else {
        await page.locator('input[name="password"]').press('Enter');
      }

      const loggedIn = await page
        .waitForFunction(() => document.cookie.includes('uat='), null, { timeout: 20000 })
        .then(() => true)
        .catch(() => false);

      return loggedIn;
    };

    let loggedIn = await tryLogin();
    if (!loggedIn) {
      await gotoAndAssertOk(page, '/auth/login');
      loggedIn = await tryLogin();
    }

    if (!loggedIn) {
      loggedIn = await loginViaApiAndSetCookie(page, context, email, password);
    }

    expect(loggedIn, 'Failed to establish login session (uat cookie) after retry').toBeTruthy();

    await gotoAndAssertOk(page, '/account/dashboard');
    expect(stripLocale(new URL(page.url()).pathname)).toBe('/account/dashboard');

    await gotoAndAssertOk(page, '/account/order');
    expect(stripLocale(new URL(page.url()).pathname)).toBe('/account/order');

    const detailsLinks = page.locator('a[href*="/account/order/details/"]');
    if ((await detailsLinks.count()) > 0) {
      await detailsLinks.first().click();
      await expect(page).toHaveURL(/\/([a-z]{2}\/)?account\/order\/details\//i);
    }

    await gotoAndAssertOk(page, '/account/addresses');
    expect(stripLocale(new URL(page.url()).pathname)).toBe('/account/addresses');
  });
});
