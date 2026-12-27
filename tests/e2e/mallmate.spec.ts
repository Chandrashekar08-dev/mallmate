import { expect, test } from '@playwright/test';

test.describe('MallMate E2E Journeys', () => {
  test('J1: Demo mall -> search Stride -> directions -> save parking B2/C/124 -> simulate exit scan -> Find My Car -> route -> found car', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mallmate-onboarded', '1');
      localStorage.setItem('mallmate-guest', '1');
    });

    await page.goto('/malls');
    await expect(page.getByText('Orchid Central Mall (Demo)')).toBeVisible({ timeout: 15000 });
    await page.getByText('Orchid Central Mall (Demo)').click();

    // Search "Stride"
    await page.getByRole('button', { name: /Search stores/i }).click();
    await page.getByLabel('Search stores and facilities').fill('Stride');
    await expect(page.getByText('Stride Footwear')).toBeVisible();
    await page.getByText('Stride Footwear').click();

    // Directions
    await page.getByRole('link', { name: 'Directions' }).click();
    await expect(page.getByRole('heading', { name: 'Directions' })).toBeVisible();

    // Save parking B2 / Zone C / 124
    await page.goto('/m/orchid-central-demo/parking/save');
    await page.getByRole('button', { name: 'B2' }).click();
    await page.getByRole('button', { name: /Zone C/i }).click();
    await page.getByLabel('Slot / Pillar number').fill('124');
    await page.getByRole('button', { name: 'Save parking spot' }).click();

    await expect(page.getByText('B2 · Zone C · Slot 124')).toBeVisible();

    // Simulate exit QR scan
    await page.goto('/demo/qr');
    const exitRow = page.locator('li', { hasText: 'North Exit' });
    await exitRow.getByRole('button', { name: 'Simulate scan' }).click();

    // Exact exit reminder text shown
    await expect(
      page.getByText("You're approaching the mall exit. Don't forget your car parked at B2 – Zone C – Slot 124.")
    ).toBeVisible();

    // Take me to my car -> Find My Car
    await page.getByRole('button', { name: 'Take me to my car' }).click();
    await expect(page.getByText('B2 · Zone C · Slot 124')).toBeVisible();

    // Route to car
    await page.getByRole('link', { name: 'Directions to car' }).click();
    await expect(page.getByRole('heading', { name: 'Directions' })).toBeVisible();

    // Go back to Find My Car and mark found
    await page.goto('/m/orchid-central-demo/parking');
    await page.getByRole('button', { name: "I've found my car" }).click();
    await expect(page.getByRole('link', { name: 'Save my parking' })).toBeVisible();
  });

  test('J2: Accessible mode -> cross-floor route uses a lift', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mallmate-onboarded', '1');
      localStorage.setItem('mallmate-accessible-routes', '1');
    });

    await page.goto('/m/orchid-central-demo/search?q=Stride');
    await page.getByText('Stride Footwear').click();
    await page.getByRole('link', { name: 'Directions' }).click();

    await expect(page.getByText(/Take Lift/i)).toBeVisible({ timeout: 10000 });
  });

  test('J4: Offline mode -> saved parking still visible after reload', async ({ page, context }) => {
    await page.addInitScript(() => {
      localStorage.setItem('mallmate-onboarded', '1');
      localStorage.setItem('mallmate-guest', '1');
    });

    await page.goto('/m/orchid-central-demo/parking/save');
    await page.getByRole('button', { name: 'B2' }).click();
    await page.getByRole('button', { name: /Zone C/i }).click();
    await page.getByLabel('Slot / Pillar number').fill('124');
    await page.getByRole('button', { name: 'Save parking spot' }).click();
    await expect(page.getByText('B2 · Zone C · Slot 124')).toBeVisible();

    await context.setOffline(true);
    await page.goto('/m/orchid-central-demo/parking');
    await expect(page.getByText('B2 · Zone C · Slot 124')).toBeVisible();
    await context.setOffline(false);
  });
});
