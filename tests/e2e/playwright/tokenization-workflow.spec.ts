import { test, expect, Page, BrowserContext } from '@playwright/test';
import { faker } from '@faker-js/faker';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';

interface TestUser {
  email: string;
  password: string;
  fullName: string;
  walletAddress?: string;
}

interface TestCredit {
  projectName: string;
  projectLocation: string;
  country: string;
  standard: string;
  projectId: string;
  projectType: string;
  developer: string;
  quantity: number;
  vintageYear: number;
  expiryDate: string;
  registrySerial: string;
  creditType: string;
  sdgTags: number[];
}

const generateTestUser = (): TestUser => ({
  email: `test-${faker.string.alphanumeric(8)}@example.com`,
  password: 'TestPass123!',
  fullName: faker.person.fullName(),
});

const generateTestCredit = (): TestCredit => ({
  projectName: `Test Project ${faker.string.alphanumeric(6)}`,
  projectLocation: 'Karnataka, India',
  country: 'India',
  standard: 'VCS',
  projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
  projectType: 'Renewable Energy',
  developer: faker.company.name(),
  quantity: faker.number.int({ min: 100, max: 10000 }),
  vintageYear: 2023,
  expiryDate: '2033-12-31',
  registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
  creditType: 'voluntary',
  sdgTags: [7, 13, 15],
});

const generateOwnershipProof = (): File => {
  const content = `Ownership Proof for ${faker.company.name()}\nDate: ${new Date().toISOString()}\nSerial: ${generateTestCredit().registrySerial}`;
  return new File([content], 'ownership-proof.txt', { type: 'text/plain' });
};

async function login(page: Page, email: string, password: string) {
  await page.goto(`${FRONTEND_URL}/login`);
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(`${FRONTEND_URL}/portfolio`);
}

async function loginAsAdmin(page: Page) {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@ethertrack.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'AdminPass123!';
  await login(page, adminEmail, adminPassword);
}

async function submitCredit(page: Page, credit: TestCredit, ownershipProof: File) {
  await page.goto(`${FRONTEND_URL}/portfolio`);
  
  await page.click('button:has-text("Tokenize Credit")');
  await expect(page.locator('text=SUBMIT CARBON CREDIT')).toBeVisible();
  
  await page.fill('#f-projectName', credit.projectName);
  await page.fill('#f-pincode', '560001');
  await page.waitForTimeout(1000);
  await page.fill('#f-location', credit.projectLocation);
  await page.fill('#f-country', credit.country);
  await page.selectOption('#f-standard', credit.standard);
  await page.fill('#f-projectId', credit.projectId);
  await page.selectOption('#f-projectType', credit.projectType);
  await page.fill('#f-developer', credit.developer);
  await page.fill('#f-credits', credit.quantity.toString());
  await page.fill('#f-vintageYear', credit.vintageYear.toString());
  await page.fill('#f-expiryDate', credit.expiryDate);
  await page.fill('#f-serialNumber', credit.registrySerial);
  await page.selectOption('#f-methodologyId', 'VM0001');
  await page.fill('#f-registryLink', 'https://registry.verra.org/app/projectDetail/VCS/1234');
  
  if (credit.creditType === 'compliance') {
    await page.click('button:has-text("Compliance")');
  }
  
  if (credit.sdgTags.length > 0) {
    for (const sdg of credit.sdgTags) {
      await page.click(`button:has-text("SDG ${sdg}")`);
    }
  }
  
  await page.setInputFiles('#f-doc', ownershipProof);
  
  await page.click('button:has-text("SUBMIT FOR VERIFICATION")');
  await expect(page.locator('text=Submitted! Approval takes 1–2 business days')).toBeVisible({ timeout: 10000 });
}

async function approveCreditAsAdmin(page: Page, creditId: string) {
  await page.goto(`${FRONTEND_URL}/admin`);
  await expect(page.locator('text=CREDITS')).toBeVisible();
  
  await page.click('button:has-text("PENDING")');
  await expect(page.locator(`[data-credit-id="${creditId}"]`)).toBeVisible();
  
  await page.click(`[data-credit-id="${creditId}"] >> button:has-text("✓")`);
  await page.fill('textarea[name="notes"]', 'Approved via automated test');
  await page.click('button:has-text("APPROVE")');
  await expect(page.locator('text=Credit approved')).toBeVisible({ timeout: 15000 });
}

async function rejectCreditAsAdmin(page: Page, creditId: string, reason: string) {
  await page.goto(`${FRONTEND_URL}/admin`);
  await page.click('button:has-text("PENDING")');
  await expect(page.locator(`[data-credit-id="${creditId}"]`)).toBeVisible();
  
  await page.click(`[data-credit-id="${creditId}"] >> button:has-text("✕")`);
  await page.fill('textarea[name="reason"]', reason);
  await page.click('button:has-text("REJECT")');
  await expect(page.locator('text=Credit listing rejected')).toBeVisible({ timeout: 10000 });
}

async function listCredit(page: Page, creditName: string, quantity: number, pricePerCredit: number) {
  await page.goto(`${FRONTEND_URL}/portfolio`);
  await page.click('button:has-text("HELD")');
  
  const creditCard = page.locator(`[data-project-name="${creditName}"]`);
  await expect(creditCard).toBeVisible();
  await creditCard.click('button:has-text("LIST")');
  
  await page.fill('input[placeholder="₹ price"]', pricePerCredit.toString());
  await page.fill('input[placeholder="Quantity"]', quantity.toString());
  await page.click('button:has-text("LIST FOR SALE")');
  await expect(page.locator('text=Listed on marketplace!')).toBeVisible({ timeout: 15000 });
}

async function delistCredit(page: Page, creditName: string) {
  await page.goto(`${FRONTEND_URL}/portfolio`);
  await page.click('button:has-text("LISTED")');
  
  const creditCard = page.locator(`[data-project-name="${creditName}"]`);
  await expect(creditCard).toBeVisible();
  await creditCard.click('button:has-text("DELIST")');
  await page.click('button:has-text("CONFIRM DELIST")');
  await expect(page.locator('text=All credits removed from marketplace')).toBeVisible({ timeout: 10000 });
}

async function retireCredit(page: Page, creditName: string, quantity: number, scope: string) {
  await page.goto(`${FRONTEND_URL}/portfolio`);
  await page.click('button:has-text("HELD")');
  
  const creditCard = page.locator(`[data-project-name="${creditName}"]`);
  await expect(creditCard).toBeVisible();
  await creditCard.click('button:has-text("RETIRE")');
  
  await page.fill('input[name="quantity"]', quantity.toString());
  await page.selectOption('select[name="scope"]', scope);
  await page.fill('input[name="beneficiaryName"]', 'Test Corp');
  await page.fill('input[name="beneficiaryEntity"]', 'Corporation');
  await page.fill('input[name="beneficiaryGstin"]', '29AAAAA0000A1Z5');
  await page.selectOption('select[name="reportingStandard"]', 'GHG_PROTOCOL');
  await page.selectOption('select[name="purpose"]', 'voluntary_offset');
  
  await page.click('button:has-text("RETIRE CREDITS")');
  await expect(page.locator('text=RETIREMENT COMPLETE')).toBeVisible({ timeout: 30000 });
}

test.describe('Carbon Credits Tokenization Workflow - Full E2E', () => {
  let userContext: BrowserContext;
  let adminContext: BrowserContext;
  let userPage: Page;
  let adminPage: Page;
  let testUser: TestUser;
  let testCredit: TestCredit;
  let ownershipProof: File;

  test.beforeAll(async ({ browser }) => {
    userContext = await browser.newContext();
    adminContext = await browser.newContext();
    userPage = await userContext.newPage();
    adminPage = await adminContext.newPage();
    
    testUser = generateTestUser();
    testCredit = generateTestCredit();
    ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/signup`);
    await userPage.fill('input[name="fullName"]', testUser.fullName);
    await userPage.fill('input[name="email"]', testUser.email);
    await userPage.fill('input[name="password"]', testUser.password);
    await userPage.fill('input[name="confirmPassword"]', testUser.password);
    await userPage.click('button[type="submit"]');
    await expect(userPage).toHaveURL(`${FRONTEND_URL}/portfolio`);
  });

  test.afterAll(async () => {
    await userContext.close();
    await adminContext.close();
  });

  test('Phase 1: User submits credit for tokenization', async () => {
    await submitCredit(userPage, testCredit, ownershipProof);
    await userPage.waitForTimeout(2000);
    
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("PENDING")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible();
  });

  test('Phase 2: Admin reviews and approves credit', async () => {
    await loginAsAdmin(adminPage);
    
    const creditId = await adminPage.locator(`[data-project-name="${testCredit.projectName}"]`).getAttribute('data-credit-id');
    expect(creditId).toBeTruthy();
    
    await approveCreditAsAdmin(adminPage, creditId!);
    
    await adminPage.waitForTimeout(5000);
    
    const mintStatus = await adminPage.locator(`[data-credit-id="${creditId}"] >> .mint-badge`).textContent();
    expect(mintStatus).toContain('✓#');
  });

  test('Phase 3: Credit appears in user portfolio after minting', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("HELD")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible({ timeout: 30000 });
    
    const creditCard = userPage.locator(`[data-project-name="${testCredit.projectName}"]`);
    await expect(creditCard.locator('text=HELD')).toBeVisible();
    await expect(creditCard.locator(`text=${testCredit.quantity}`)).toBeVisible();
  });

  test('Phase 4: User lists credit on marketplace', async () => {
    const listPrice = 850;
    const listQty = Math.min(100, testCredit.quantity);
    
    await listCredit(userPage, testCredit.projectName, listQty, listPrice);
    
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("LISTED")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible();
    await expect(userPage.locator(`text=₹${listPrice}`)).toBeVisible();
  });

  test('Phase 5: User delists credit from marketplace', async () => {
    await delistCredit(userPage, testCredit.projectName);
    
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("HELD")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible();
  });

  test('Phase 6: User retires credits', async () => {
    const retireQty = Math.min(50, testCredit.quantity);
    
    await retireCredit(userPage, testCredit.projectName, retireQty, '1');
    
    await expect(userPage.locator('text=Certificate')).toBeVisible();
    await expect(userPage.locator('text=permanently burned')).toBeVisible();
  });

  test('Phase 7: Verify retirement certificate generation', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("RETIRED")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible();
  });
});

test.describe('Admin Rejection Flow', () => {
  let userContext: BrowserContext;
  let adminContext: BrowserContext;
  let userPage: Page;
  let adminPage: Page;
  let testUser: TestUser;
  let testCredit: TestCredit;
  let ownershipProof: File;

  test.beforeAll(async ({ browser }) => {
    userContext = await browser.newContext();
    adminContext = await browser.newContext();
    userPage = await userContext.newPage();
    adminPage = await adminContext.newPage();
    
    testUser = generateTestUser();
    testCredit = generateTestCredit();
    testCredit.projectName = `Rejected Project ${faker.string.alphanumeric(6)}`;
    testCredit.registrySerial = `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`;
    ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/signup`);
    await userPage.fill('input[name="fullName"]', testUser.fullName);
    await userPage.fill('input[name="email"]', testUser.email);
    await userPage.fill('input[name="password"]', testUser.password);
    await userPage.fill('input[name="confirmPassword"]', testUser.password);
    await userPage.click('button[type="submit"]');
    await expect(userPage).toHaveURL(`${FRONTEND_URL}/portfolio`);
  });

  test.afterAll(async () => {
    await userContext.close();
    await adminContext.close();
  });

  test('User submits credit', async () => {
    await submitCredit(userPage, testCredit, ownershipProof);
  });

  test('Admin rejects credit with reason', async () => {
    await loginAsAdmin(adminPage);
    
    const creditId = await adminPage.locator(`[data-project-name="${testCredit.projectName}"]`).getAttribute('data-credit-id');
    expect(creditId).toBeTruthy();
    
    await rejectCreditAsAdmin(adminPage, creditId!, 'Invalid ownership documentation');
  });

  test('User sees rejected status', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("REJECTED")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible();
    await expect(userPage.locator('text=Invalid ownership documentation')).toBeVisible();
  });
});

test.describe('Compliance Credit (CCTS) Flow', () => {
  let userContext: BrowserContext;
  let adminContext: BrowserContext;
  let userPage: Page;
  let adminPage: Page;
  let testUser: TestUser;
  let testCredit: TestCredit;
  let ownershipProof: File;

  test.beforeAll(async ({ browser }) => {
    userContext = await browser.newContext();
    adminContext = await browser.newContext();
    userPage = await userContext.newPage();
    adminPage = await adminContext.newPage();
    
    testUser = generateTestUser();
    testCredit = generateTestCredit();
    testCredit.projectName = `CCTS Project ${faker.string.alphanumeric(6)}`;
    testCredit.standard = 'BEE';
    testCredit.creditType = 'compliance';
    testCredit.projectType = 'Renewable Energy (BEE)';
    testCredit.registrySerial = `BEE-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`;
    ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/signup`);
    await userPage.fill('input[name="fullName"]', testUser.fullName);
    await userPage.fill('input[name="email"]', testUser.email);
    await userPage.fill('input[name="password"]', testUser.password);
    await userPage.fill('input[name="confirmPassword"]', testUser.password);
    await userPage.click('button[type="submit"]');
    await expect(userPage).toHaveURL(`${FRONTEND_URL}/portfolio`);
  });

  test.afterAll(async () => {
    await userContext.close();
    await adminContext.close();
  });

  test('User submits compliance credit', async () => {
    await submitCredit(userPage, testCredit, ownershipProof);
  });

  test('Admin approves compliance credit (tracked only, no minting)', async () => {
    await loginAsAdmin(adminPage);
    
    const creditId = await adminPage.locator(`[data-project-name="${testCredit.projectName}"]`).getAttribute('data-credit-id');
    expect(creditId).toBeTruthy();
    
    await approveCreditAsAdmin(adminPage, creditId!);
    
    const status = await adminPage.locator(`[data-credit-id="${creditId}"] >> .status-badge`).textContent();
    expect(status).toContain('TRACKED');
  });

  test('Compliance credit appears in portfolio but cannot be listed/retired on-chain', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("HELD")');
    await expect(userPage.locator(`[data-project-name="${testCredit.projectName}"]`)).toBeVisible({ timeout: 30000 });
    
    const creditCard = userPage.locator(`[data-project-name="${testCredit.projectName}"]`);
    await expect(creditCard.locator('text=TRACKED')).toBeVisible();
    
    await creditCard.click('button:has-text("LIST")');
    await expect(userPage.locator('text=Compliance credits cannot be listed on marketplace')).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Gold Standard Credits with SDG Requirements', () => {
  let userContext: BrowserContext;
  let userPage: Page;
  let testUser: TestUser;
  let testCredit: TestCredit;
  let ownershipProof: File;

  test.beforeAll(async ({ browser }) => {
    userContext = await browser.newContext();
    userPage = await userContext.newPage();
    
    testUser = generateTestUser();
    testCredit = generateTestCredit();
    testCredit.projectName = `GS Project ${faker.string.alphanumeric(6)}`;
    testCredit.standard = 'GS';
    testCredit.registrySerial = `GS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`;
    ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/signup`);
    await userPage.fill('input[name="fullName"]', testUser.fullName);
    await userPage.fill('input[name="email"]', testUser.email);
    await userPage.fill('input[name="password"]', testUser.password);
    await userPage.fill('input[name="confirmPassword"]', testUser.password);
    await userPage.click('button[type="submit"]');
    await expect(userPage).toHaveURL(`${FRONTEND_URL}/portfolio`);
  });

  test.afterAll(async () => {
    await userContext.close();
  });

  test('User submits Gold Standard credit without SDG tags - should fail', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("Tokenize Credit")');
    
    await page.fill('#f-projectName', testCredit.projectName);
    await page.fill('#f-pincode', '560001');
    await page.waitForTimeout(1000);
    await page.fill('#f-location', testCredit.projectLocation);
    await page.fill('#f-country', testCredit.country);
    await page.selectOption('#f-standard', 'GS');
    await page.fill('#f-projectId', testCredit.projectId);
    await page.selectOption('#f-projectType', testCredit.projectType);
    await page.fill('#f-developer', testCredit.developer);
    await page.fill('#f-credits', testCredit.quantity.toString());
    await page.fill('#f-vintageYear', testCredit.vintageYear.toString());
    await page.fill('#f-expiryDate', testCredit.expiryDate);
    await page.fill('#f-serialNumber', testCredit.registrySerial);
    await page.setInputFiles('#f-doc', ownershipProof);
    
    await page.click('button:has-text("SUBMIT FOR VERIFICATION")');
    await expect(page.locator('text=Gold Standard credits require at least one SDG tag')).toBeVisible({ timeout: 5000 });
  });

  test('User submits Gold Standard credit with SDG tags - should succeed', async () => {
    await page.fill('#f-projectName', `${testCredit.projectName} Valid`);
    await page.fill('#f-serialNumber', `GS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`);
    
    await page.click('button:has-text("SDG 7")');
    await page.click('button:has-text("SDG 13")');
    
    await page.click('button:has-text("SUBMIT FOR VERIFICATION")');
    await expect(page.locator('text=Submitted! Approval takes 1–2 business days')).toBeVisible({ timeout: 10000 });
  });
});

test.describe('Edge Cases & Error Handling', () => {
  let userContext: BrowserContext;
  let userPage: Page;
  let testUser: TestUser;

  test.beforeAll(async ({ browser }) => {
    userContext = await browser.newContext();
    userPage = await userContext.newPage();
    
    testUser = generateTestUser();
    
    await userPage.goto(`${FRONTEND_URL}/signup`);
    await userPage.fill('input[name="fullName"]', testUser.fullName);
    await userPage.fill('input[name="email"]', testUser.email);
    await userPage.fill('input[name="password"]', testUser.password);
    await userPage.fill('input[name="confirmPassword"]', testUser.password);
    await userPage.click('button[type="submit"]');
    await expect(userPage).toHaveURL(`${FRONTEND_URL}/portfolio`);
  });

  test.afterAll(async () => {
    await userContext.close();
  });

  test('Duplicate serial number rejection', async () => {
    const credit = generateTestCredit();
    const ownershipProof = generateOwnershipProof();
    
    await submitCredit(userPage, credit, ownershipProof);
    await userPage.waitForTimeout(2000);
    
    await submitCredit(userPage, { ...credit, projectName: `${credit.projectName} Dup` }, ownershipProof);
    await expect(userPage.locator('text=Serial number already registered globally')).toBeVisible({ timeout: 5000 });
  });

  test('Invalid vintage year rejection', async () => {
    const credit = generateTestCredit();
    credit.vintageYear = new Date().getFullYear() + 1;
    const ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("Tokenize Credit")');
    
    await page.fill('#f-projectName', credit.projectName);
    await page.fill('#f-pincode', '560001');
    await page.waitForTimeout(1000);
    await page.fill('#f-location', credit.projectLocation);
    await page.fill('#f-country', credit.country);
    await page.selectOption('#f-standard', credit.standard);
    await page.fill('#f-projectId', credit.projectId);
    await page.selectOption('#f-projectType', credit.projectType);
    await page.fill('#f-developer', credit.developer);
    await page.fill('#f-credits', credit.quantity.toString());
    await page.fill('#f-vintageYear', credit.vintageYear.toString());
    await page.fill('#f-expiryDate', credit.expiryDate);
    await page.fill('#f-serialNumber', credit.registrySerial);
    await page.setInputFiles('#f-doc', ownershipProof);
    
    await page.click('button:has-text("SUBMIT FOR VERIFICATION")');
    await expect(page.locator('text=Vintage year cannot be in the future')).toBeVisible({ timeout: 5000 });
  });

  test('Invalid expiry date rejection', async () => {
    const credit = generateTestCredit();
    credit.expiryDate = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const ownershipProof = generateOwnershipProof();
    
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("Tokenize Credit")');
    
    await page.fill('#f-projectName', credit.projectName);
    await page.fill('#f-pincode', '560001');
    await page.waitForTimeout(1000);
    await page.fill('#f-location', credit.projectLocation);
    await page.fill('#f-country', credit.country);
    await page.selectOption('#f-standard', credit.standard);
    await page.fill('#f-projectId', credit.projectId);
    await page.selectOption('#f-projectType', credit.projectType);
    await page.fill('#f-developer', credit.developer);
    await page.fill('#f-credits', credit.quantity.toString());
    await page.fill('#f-vintageYear', credit.vintageYear.toString());
    await page.fill('#f-expiryDate', credit.expiryDate);
    await page.fill('#f-serialNumber', credit.registrySerial);
    await page.setInputFiles('#f-doc', ownershipProof);
    
    await page.click('button:has-text("SUBMIT FOR VERIFICATION")');
    await expect(page.locator('text=Expiry date must be a valid future date')).toBeVisible({ timeout: 5000 });
  });

  test('Credit limit enforcement per plan', async () => {
    const credit = generateTestCredit();
    const ownershipProof = generateOwnershipProof();
    
    for (let i = 0; i < 6; i++) {
      await submitCredit(userPage, { ...credit, projectName: `${credit.projectName} ${i}`, registrySerial: `${credit.registrySerial}-${i}` }, ownershipProof);
      await userPage.waitForTimeout(1000);
    }
    
    await expect(userPage.locator('text=Credit limit reached')).toBeVisible({ timeout: 5000 });
  });

  test('Listing with insufficient quantity', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("HELD")');
    
    const creditCard = userPage.locator('[data-project-name]').first();
    await creditCard.click('button:has-text("LIST")');
    
    await page.fill('input[placeholder="₹ price"]', '850');
    await page.fill('input[placeholder="Quantity"]', '999999');
    await page.click('button:has-text("LIST FOR SALE")');
    await expect(page.locator('text=Quantity must be between')).toBeVisible({ timeout: 5000 });
  });

  test('Retiring more credits than available', async () => {
    await userPage.goto(`${FRONTEND_URL}/portfolio`);
    await userPage.click('button:has-text("HELD")');
    
    const creditCard = userPage.locator('[data-project-name]').first();
    await creditCard.click('button:has-text("RETIRE")');
    
    await page.fill('input[name="quantity"]', '999999');
    await page.selectOption('select[name="scope"]', '1');
    await page.click('button:has-text("RETIRE CREDITS")');
    await expect(page.locator('text=Insufficient credits to retire')).toBeVisible({ timeout: 10000 });
  });
});