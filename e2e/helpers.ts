import { expect, type Page } from "@playwright/test";

export const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "";
export const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "";
export const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "";

export const ALL_HOTELS = [
  "Harbourline Hotel",
  "Coral Bay Resort",
  "Old Town Inn",
  "Midtown Loft Hotel",
  "Alpine Lodge",
  "Seaside Guesthouse",
];

/** Logs in through the real login form. */
export async function logIn(page: Page, email: string, password: string, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** Asserts exactly these hotel cards are on the dashboard. */
export async function expectHotels(page: Page, expected: string[]) {
  for (const name of expected) await expect(page.getByText(name, { exact: true })).toBeVisible();
  for (const name of ALL_HOTELS.filter((h) => !expected.includes(h))) {
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  }
}

/** Creates a draft hotel through the form; returns its URL. */
export async function createHotel(page: Page, name: string) {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "List a hotel" }).click();
  await page.getByLabel("Hotel name").fill(name);
  await page.getByLabel("Street address").fill("1 Test Street");
  await page.getByLabel("City").fill("Sydney");
  await page.getByLabel("Country code").fill("au");
  await page.getByLabel("Time zone").selectOption("Australia/Sydney");
  await page.getByLabel("Free Wi-Fi").check();
  await page.getByRole("button", { name: "Create hotel" }).click();
  // Lands on the (empty) rooms tab of the new draft hotel.
  await expect(page).toHaveURL(/\/dashboard\/hotels\/[^/]+\/rooms$/);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  // Other tests may have draft hotels on the (hidden, still mounted) dashboard.
  await expect(page.getByText("Draft", { exact: true }).filter({ visible: true })).toBeVisible();
  return page.url().replace(/\/rooms$/, "");
}
