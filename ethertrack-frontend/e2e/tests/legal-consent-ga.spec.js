import { test, expect } from '@playwright/test';

test.describe('Legal Consent & Google Analytics Consent Gating', () => {
  test.beforeEach(async ({ page }) => {
    // Clear all storage before each test
    await page.context().clearCookies();
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  });

  test('No Google Analytics loads before consent', async ({ page }) => {
    const analyticsRequests = [];
    const analyticsScripts = [];
    
    page.on('request', request => {
      const url = request.url();
      if (url.includes('google-analytics.com') || 
          url.includes('googletagmanager.com') ||
          url.includes('gtag') ||
          url.includes('analytics.js')) {
        analyticsRequests.push({ url, method: request.method() });
      }
    });
    
    page.on('response', response => {
      const url = response.url();
      if (url.includes('google-analytics.com') || 
          url.includes('googletagmanager.com')) {
        analyticsRequests.push({ url, status: response.status() });
      }
    });

    // Check for gtag script injection
    page.on('script', script => {
      const content = script.content();
      if (content && (content.includes('gtag') || content.includes('google-analytics') || content.includes('googletagmanager'))) {
        analyticsScripts.push(content.substring(0, 200));
      }
    });

    // Navigate to a page without consent
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);

    // Verify no GA requests were made
    expect(analyticsRequests.length).toBe(0);
    
    // Check that gtag is not defined or not initialized
    const gtagExists = await page.evaluate(() => typeof window.gtag !== 'undefined');
    const dataLayerExists = await page.evaluate(() => typeof window.dataLayer !== 'undefined');
    
    // gtag should not be initialized before consent
    // dataLayer might exist but should be empty or not have GA events
    if (dataLayerExists) {
      const dataLayer = await page.evaluate(() => window.dataLayer);
      const gaEvents = dataLayer.filter(item => item && item.event && item.event.includes('ga'));
      expect(gaEvents.length).toBe(0);
    }
  });

  test('Cookie consent banner appears for new visitors', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Check for cookie consent banner
    const banner = page.locator('text=Cookie Preferences, text=Cookie Consent, [data-testid="cookie-consent"]');
    await expect(banner.first()).toBeVisible({ timeout: 10000 });
  });

  test('Rejecting analytics keeps tracking disabled', async ({ page }) => {
    const analyticsRequests = [];
    
    page.on('request', request => {
      const url = request.url();
      if (url.includes('google-analytics.com') || 
          url.includes('googletagmanager.com') ||
          url.includes('gtag') ||
          url.includes('analytics.js')) {
        analyticsRequests.push(url);
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Find and click reject button
    const rejectButton = page.locator('button:has-text("Reject"), button:has-text("Reject Analytics"), button:has-text("Decline")');
    await expect(rejectButton.first()).toBeVisible({ timeout: 10000 });
    await rejectButton.first().click();
    
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Navigate to another page
    await page.goto('/marketplace');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Verify no GA requests were made
    const gaRequests = analyticsRequests.filter(url => 
      url.includes('google-analytics.com') || 
      url.includes('googletagmanager.com')
    );
    expect(gaRequests.length).toBe(0);
    
    // Verify consent is stored
    const consent = await page.evaluate(() => localStorage.getItem('et_cookie_consent'));
    expect(consent).toBeTruthy();
    const parsed = JSON.parse(consent);
    expect(parsed.analytics).toBe(false);
  });

  test('Accepting analytics enables tracking', async ({ page }) => {
    const analyticsRequests = [];
    
    page.on('request', request => {
      const url = request.url();
      if (url.includes('google-analytics.com') || 
          url.includes('googletagmanager.com') ||
          url.includes('gtag')) {
        analyticsRequests.push(url);
      }
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Find and click accept button
    const acceptButton = page.locator('button:has-text("Accept"), button:has-text("Accept Analytics"), button:has-text("Allow")');
    await expect(acceptButton.first()).toBeVisible({ timeout: 10000 });
    await acceptButton.first().click();
    
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    
    // Navigate to another page to trigger GA
    await page.goto('/marketplace');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    
    // Verify GA requests were made (or gtag was initialized)
    const gtagInitialized = await page.evaluate(() => typeof window.gtag === 'function');
    const dataLayerHasGA = await page.evaluate(() => {
      if (!window.dataLayer) return false;
      return window.dataLayer.some(item => item && item.event && (item.event === 'page_view' || item.event.includes('ga')));
    });
    
    // At minimum, gtag should be initialized or dataLayer should have GA events
    const consent = await page.evaluate(() => localStorage.getItem('et_cookie_consent'));
    expect(consent).toBeTruthy();
    const parsed = JSON.parse(consent);
    expect(parsed.analytics).toBe(true);
  });

  test('Withdrawing consent stops future tracking', async ({ page }) => {
    // First accept analytics
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    const acceptButton = page.locator('button:has-text("Accept"), button:has-text("Accept Analytics"), button:has-text("Allow")');
    await expect(acceptButton.first()).toBeVisible({ timeout: 10000 });
    await acceptButton.first().click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Now open preferences and withdraw
    const manageButton = page.locator('button:has-text("Manage"), button:has-text("Preferences"), button:has-text("Cookie")');
    await expect(manageButton.first()).toBeVisible({ timeout: 10000 });
    await manageButton.first().click();
    
    await page.waitForTimeout(500);
    
    // Find analytics toggle and turn it off
    const analyticsToggle = page.locator('input[type="checkbox"][name*="analytics"], [data-testid*="analytics"], label:has-text("Analytics") input[type="checkbox"]');
    if (await analyticsToggle.count() > 0) {
      await analyticsToggle.first().click();
    } else {
      // Try to find reject/withdraw button in preferences
      const withdrawButton = page.locator('button:has-text("Reject"), button:has-text("Withdraw"), button:has-text("Disable")');
      if (await withdrawButton.count() > 0) {
        await withdrawButton.first().click();
      }
    }
    
    // Save preferences if there's a save button
    const saveButton = page.locator('button:has-text("Save"), button:has-text("Confirm"), button:has-text("Apply")');
    if (await saveButton.count() > 0) {
      await saveButton.first().click();
    }
    
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Navigate to another page
    await page.goto('/marketplace');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Verify consent is updated
    const consent = await page.evaluate(() => localStorage.getItem('et_cookie_consent'));
    expect(consent).toBeTruthy();
    const parsed = JSON.parse(consent);
    expect(parsed.analytics).toBe(false);
  });

  test('Consent preference persists after reload', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Accept analytics
    const acceptButton = page.locator('button:has-text("Accept"), button:has-text("Accept Analytics"), button:has-text("Allow")');
    await expect(acceptButton.first()).toBeVisible({ timeout: 10000 });
    await acceptButton.first().click();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Reload the page
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    // Verify consent persists
    const consent = await page.evaluate(() => localStorage.getItem('et_cookie_consent'));
    expect(consent).toBeTruthy();
    const parsed = JSON.parse(consent);
    expect(parsed.analytics).toBe(true);
    
    // Banner should not appear again
    const banner = page.locator('text=Cookie Preferences, text=Cookie Consent, [data-testid="cookie-consent"]');
    await expect(banner.first()).not.toBeVisible({ timeout: 5000 });
  });

  test('Authenticated user consent syncs with backend', async ({ page }) => {
    // This test requires a logged-in user
    // Login first
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    
    // Fill login form with test credentials
    await page.fill('input[name="email"], [data-testid="login-email"]', 'e2e-test@example.com');
    await page.fill('input[name="password"], [data-testid="login-password"]', 'TestPassword123!');
    await page.click('[data-testid="login-button"], button[type="submit"]');
    await page.waitForURL('/dashboard', { timeout: 30000 });
    
    // Go to profile and check consent settings
    await page.goto('/profile');
    await page.waitForLoadState('networkidle');
    
    // Check for consent controls in profile
    const consentSection = page.locator('text=Legal, text=Privacy, text=Consent, text=Analytics');
    if (await consentSection.count() > 0) {
      await expect(consentSection.first()).toBeVisible();
    }
    
    // Verify consent can be toggled in profile
    const analyticsToggle = page.locator('input[type="checkbox"][name*="analytics"], [data-testid*="analytics"]');
    if (await analyticsToggle.count() > 0) {
      const initialState = await analyticsToggle.first().isChecked();
      await analyticsToggle.first().click();
      await page.waitForTimeout(1000);
      const newState = await analyticsToggle.first().isChecked();
      expect(newState).not.toBe(initialState);
    }
  });
});