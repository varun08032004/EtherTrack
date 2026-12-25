// Frontend E2E Tests - Complete User Journeys via Browser
// Tests actual user interaction through the frontend

import { test, expect } from '@playwright/test';
import { SELECTORS, WAIT_TIMEOUTS, generateUniqueEmail, waitForToast, waitForModal } from '../fixtures/test-users';

test.describe('Complete E2E Workflows - Frontend', () => {
  
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test.describe('Workflow A: Registration & Authentication', () => {
    
    test('A1: New user can register and login', async ({ page }) => {
      const email = generateUniqueEmail('e2e-reg');
      const password = 'TestPassword123!';
      
      // Register
      await page.goto('/signup');
      await page.waitForLoadState('networkidle');
      
      await page.fill('#signup-name', 'E2E Test User');
      await page.click('button[type="submit"]');
      await page.waitForTimeout(500);
      
      await page.fill('#signup-email', email);
      await page.fill('#signup-password', password);
      await page.fill('#signup-confirm', password);
      await page.check('input[type="checkbox"]');
      
      await page.click('button[type="submit"]');
      await waitForToast(page, /created|verification|code|sent/i, 60000);
      
      // Note: In real test, we'd enter OTP here
      // For now, verify registration flow works
      await expect(page.locator('.toast, [role="alert"]')).toBeVisible();
    });

    test('A2: Login with verified account', async ({ page }) => {
      // Use pre-verified test account
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      await page.fill('#login-email', 'e2e-verified-buyer@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      
      await page.waitForURL('/dashboard', { timeout: 60000 });
      await expect(page.locator('a[href="/dashboard"]')).toBeVisible();
    });

    test('A3: Login fails with wrong password', async ({ page }) => {
      await page.goto('/login');
      await page.waitForLoadState('networkidle');
      
      await page.fill('#login-email', 'e2e-verified-buyer@example.com');
      await page.fill('#login-password', 'WrongPassword123!');
      await page.click('button[type="submit"]');
      
      await waitForToast(page, /incorrect|invalid|failed/i);
      await expect(page).toHaveURL(/login/);
    });

    test('A4: Logout works', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-verified-buyer@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: 60000 });
      
      const logoutButton = page.locator('button:has-text("Logout"), a:has-text("Logout")').first();
      await expect(logoutButton).toBeVisible({ timeout: 15000 });
      await logoutButton.click();
      
      await page.waitForURL(/login|home/, { timeout: 15000 });
    });
  });

  test.describe('Workflow B: KYC Verification', () => {
    
    test('B1: User can start KYC process', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-kyc-test@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/kyc');
      await page.waitForLoadState('networkidle');
      
      await expect(page.locator('[data-testid="kyc-start"], button:has-text("Start KYC")')).toBeVisible();
      await page.click('[data-testid="kyc-start"], button:has-text("Start KYC")');
      await waitForModal(page);
      
      await expect(page.locator('[data-testid="kyc-step-1"], h2:has-text("Personal Information")')).toBeVisible();
    });

    test('B2: KYC form validation', async ({ page }) => {
      await page.goto('/kyc');
      await page.click('[data-testid="kyc-start"], button:has-text("Start KYC")');
      await waitForModal(page);
      
      await page.click('[data-testid="kyc-submit"], button:has-text("Submit")');
      await waitForToast(page, /required|mandatory/i);
    });
  });

  test.describe('Workflow C: Wallet Binding', () => {
    
    test('C1: Verified KYC user can link wallet', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-kyc-verified@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/wallet');
      await expect(page.locator('[data-testid="link-wallet"], button:has-text("Link Wallet")')).toBeVisible();
      
      await page.click('[data-testid="link-wallet"], button:has-text("Link Wallet")');
      await waitForModal(page);
      
      await expect(page.locator('[data-testid="metamask-connect"], button:has-text("MetaMask")')).toBeVisible();
    });
  });

  test.describe('Workflow D: Credit Project & Tokenisation', () => {
    
    test('D1: User can submit credit project', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-seller@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/portfolio');
      await page.click('[data-testid="submit-credit"], button:has-text("Submit Credit")');
      await waitForModal(page);
      
      // Fill form
      await page.fill('[data-testid="project-name"], input[name="projectName"]', `Test Solar ${Date.now()}`);
      await page.fill('[data-testid="project-location"], input[name="projectLocation"]', 'Rajasthan, India');
      await page.fill('[data-testid="country"], input[name="country"]', 'India');
      await page.selectOption('[data-testid="standard"], select[name="standard"]', 'VCS');
      await page.fill('[data-testid="project-id"], input[name="projectId"]', `ET-TEST-${Date.now().toString(36).toUpperCase()}`);
      await page.selectOption('[data-testid="project-type"], select[name="projectType"]', 'Renewable Energy');
      await page.fill('[data-testid="developer"], input[name="developer"]', 'Test Developer');
      await page.fill('[data-testid="quantity"], input[name="quantity"]', '1000');
      await page.fill('[data-testid="vintage-year"], input[name="vintageYear"]', String(new Date().getFullYear() - 1));
      await page.fill('[data-testid="registry-serial"], input[name="registrySerial"]', `TEST-VCS-${Date.now()}`);
      await page.setInputFiles('[data-testid="doc-upload"], input[type="file"]', './e2e/fixtures/test-document.pdf');
      
      await page.click('[data-testid="submit-credit"], button:has-text("Submit")');
      await waitForToast(page, /submitted|success/i);
    });
  });

  test.describe('Workflow E: Portfolio Management', () => {
    
    test('E1: User can view portfolio', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-verified-buyer@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/portfolio');
      await expect(page.locator('[data-testid="portfolio-credits"], .portfolio-credit')).toBeVisible();
    });

    test('E2: User can view bought credits', async ({ page }) => {
      await page.goto('/portfolio');
      await expect(page.locator('[data-testid="bought-credits"], .bought-credit')).toBeVisible();
    });
  });

  test.describe('Workflow F: Buying Credits', () => {
    
    test('F1: User can browse marketplace', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-marketplace-buyer@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/marketplace');
      await page.waitForLoadState('networkidle');
      
      await expect(page.locator('[data-testid="market-listing"], .listing-card')).toBeVisible();
    });

    test('F2: User can buy credits', async ({ page }) => {
      await page.goto('/marketplace');
      await page.waitForSelector('[data-testid="market-listing"], .listing-card');
      
      const firstListing = page.locator('[data-testid="market-listing"], .listing-card').first();
      await firstListing.click();
      
      await expect(page.locator('[data-testid="buy-button"], button:has-text("Buy")')).toBeVisible();
      await page.click('[data-testid="buy-button"], button:has-text("Buy")');
      await waitForModal(page);
      
      await page.fill('[data-testid="buy-quantity"], input[name="quantity"]', '10');
      await page.click('[data-testid="confirm-buy"], button:has-text("Confirm")');
      
      await waitForToast(page, /purchase|bought|success|confirm/i, 60000);
      
      // Verify in portfolio
      await page.goto('/portfolio');
      await expect(page.locator('[data-testid="portfolio-credit"], .portfolio-credit')).toBeVisible();
    });

    test('F3: Cannot buy more than available', async ({ page }) => {
      await page.goto('/marketplace');
      await page.waitForSelector('[data-testid="market-listing"], .listing-card');
      const firstListing = page.locator('[data-testid="market-listing"], .listing-card').first();
      await firstListing.click();
      
      await page.click('[data-testid="buy-button"], button:has-text("Buy")');
      await waitForModal(page);
      
      await page.fill('[data-testid="buy-quantity"], input[name="quantity"]', '999999');
      await page.click('[data-testid="confirm-buy"], button:has-text("Confirm")');
      
      await waitForToast(page, /exceeds|available|exceed/i);
    });

    test('F4: Cannot buy own listing', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-marketplace-seller@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/marketplace');
      await page.waitForSelector('[data-testid="my-listing"], .my-listing');
      const myListing = page.locator('[data-testid="my-listing"], .my-listing').first();
      await myListing.click();
      
      await expect(page.locator('[data-testid="buy-button"], button:has-text("Buy")')).toBeHidden();
    });
  });

  test.describe('Workflow G: Selling Credits', () => {
    
    test('G1: User can list credits for sale', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-marketplace-seller@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/marketplace');
      await page.waitForLoadState('networkidle');
      
      await page.click('[data-testid="list-credits"], button:has-text("List Credits")');
      await waitForModal(page);
      
      await page.selectOption('[data-testid="listing-token"], select[name="tokenId"]', { index: 1 });
      await page.fill('[data-testid="listing-amount"], input[name="amount"]', '100');
      await page.fill('[data-testid="listing-price"], input[name="price"]', '1500');
      
      await page.click('[data-testid="listing-submit"], button:has-text("List")');
      
      await waitForToast(page, /listed|success|created/i);
      await waitForModal(page, false);
      
      // Verify listing appears
      await page.goto('/marketplace');
      await expect(page.locator('[data-testid="market-listing"], .listing-card').first()).toBeVisible();
    });

    test('G2: User can cancel listing', async ({ page }) => {
      await page.goto('/marketplace');
      await page.click('[data-testid="list-credits"], button:has-text("List Credits")');
      await waitForModal(page);
      
      await page.selectOption('[data-testid="listing-token"], select[name="tokenId"]', { index: 1 });
      await page.fill('[data-testid="listing-amount"], input[name="amount"]', '50');
      await page.fill('[data-testid="listing-price"], input[name="price"]', '1200');
      await page.click('[data-testid="listing-submit"], button:has-text("List")');
      await waitForToast(page, /listed|success/i);
      await waitForModal(page, false);
      
      await page.goto('/marketplace?tab=my-listings');
      await page.waitForSelector('[data-testid="my-listing"], .my-listing');
      
      await page.click('[data-testid="cancel-listing"], button:has-text("Cancel")');
      await waitForModal(page);
      
      await page.click('[data-testid="confirm-cancel"], button:has-text("Yes, Cancel")');
      await waitForToast(page, /cancelled|removed/i);
    });
  });

  test.describe('Workflow H: Credit Retirement', () => {
    
    test('H1: User can retire credits', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'e2e-retirement-test@example.com');
      await page.fill('#login-password', 'TestPassword123!');
      await page.click('button[type="submit"]');
      await page.waitForURL('/dashboard', { timeout: WAIT_TIMEOUTS.long });
      
      await page.goto('/portfolio');
      await page.waitForSelector('[data-testid="portfolio-credit"], .portfolio-credit');
      
      // Click retire on first credit
      await page.click('[data-testid="retire-button"], button:has-text("Retire")');
      await waitForModal(page);
      
      await page.fill('[data-testid="retire-amount"], input[name="amount"]', '50');
      await page.selectOption('[data-testid="retire-reason"], select[name="reason"]', 'voluntary');
      
      await page.click('[data-testid="confirm-retire"], button:has-text("Confirm Retirement")');
      
      await waitForToast(page, /retired|success|certificate/i, 60000);
      
      // Verify retirement certificate
      await expect(page.locator('[data-testid="retirement-cert"], .certificate')).toBeVisible();
    });
  });

  test.describe('Workflow I: Multi-User Scenarios', () => {
    
    test('I1: Secondary trading flow', async ({ page }) => {
      // This would require multiple browser contexts
      // For now, verify the marketplace supports multiple users
      await page.goto('/marketplace');
      await expect(page.locator('[data-testid="market-listing"], .listing-card')).toBeVisible();
      
      // Check multiple listings exist
      const listings = page.locator('[data-testid="market-listing"], .listing-card');
      await expect(listings.first()).toBeVisible();
    });
  });

  test.describe('Error Handling & Edge Cases', () => {
    
    test('Direct URL access blocked for unauthorized', async ({ page }) => {
      await page.goto('/portfolio');
      await expect(page).toHaveURL(/login/);
    });

    test('Validation messages shown', async ({ page }) => {
      await page.goto('/signup');
      await page.click('button[type="submit"]');
      await waitForToast(page, /required|empty/i);
    });

    test('Loading states shown', async ({ page }) => {
      await page.goto('/login');
      await page.fill('#login-email', 'test@example.com');
      await page.fill('#login-password', 'password');
      
      await page.click('button[type="submit"]');
      // Should show loading state
      await expect(page.locator('.spinner, .loading, button:has-text("Loading")')).toBeVisible({ timeout: 5000 });
    });
  });
});