import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_PASSWORD, expectHotels, logIn } from "./helpers";

test.skip(!DEMO_PASSWORD || !ADMIN_PASSWORD, "Needs a seeded database and SEED_* values in .env");

test.describe("logging in", () => {
  test("wrong password shows an error and stays on /login", async ({ page }) => {
    await logIn(page, "maya@demo.example.com", "definitely-wrong");
    // Filter by text: Next.js's route announcer is also role="alert".
    await expect(page.getByRole("alert").filter({ hasText: "Incorrect" })).toHaveText("Incorrect email or password.");
    await expect(page).toHaveURL(/\/login/);
  });

  test("form validation shows field errors", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("A");
    await page.getByLabel("Email").fill("someone@example.com");
    await page.getByLabel(/^Password/).fill("short");
    // Skip the browser's built-in minlength check so the server-side rules are exercised.
    await page.locator("form").evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Name must be at least 2 characters")).toBeVisible();
    await expect(page.getByText("Password must be at least 8 characters")).toBeVisible();
  });
});

test.describe("each role sees the right things", () => {
  const cases = [
    { who: "owner Maya", email: "maya@demo.example.com", hotels: ["Harbourline Hotel", "Coral Bay Resort"] },
    { who: "owner Kenji", email: "kenji@demo.example.com", hotels: ["Old Town Inn", "Seaside Guesthouse"] },
    { who: "owner Lena", email: "lena@demo.example.com", hotels: ["Midtown Loft Hotel", "Alpine Lodge"] },
    { who: "manager Tom", email: "tom@demo.example.com", hotels: ["Harbourline Hotel"] },
    { who: "front desk Aisha", email: "aisha@demo.example.com", hotels: ["Midtown Loft Hotel"] },
  ];

  for (const c of cases) {
    test(`${c.who} lands on the dashboard with only their hotels`, async ({ page }) => {
      await logIn(page, c.email, DEMO_PASSWORD);
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByRole("heading", { name: /^Welcome/ })).toBeVisible();
      await expectHotels(page, c.hotels);
    });
  }

  test("a pending hotel is labelled as awaiting approval", async ({ page }) => {
    await logIn(page, "kenji@demo.example.com", DEMO_PASSWORD);
    await expect(page.getByText("Awaiting approval")).toBeVisible();
  });

  test("owners are sent away from /admin", async ({ page }) => {
    await logIn(page, "maya@demo.example.com", DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("guests are kept out of the dashboard", async ({ page }) => {
    await logIn(page, "guest@demo.example.com", DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/$/);
  });

  test("admin lands on the platform page and sees every hotel", async ({ page }) => {
    await logIn(page, ADMIN_EMAIL, ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Platform" })).toBeVisible();
    await expect(page.getByText("Live hotels")).toBeVisible();
    await page.getByRole("link", { name: "Owner view" }).click();
    await expectHotels(page, ["Harbourline Hotel", "Coral Bay Resort", "Old Town Inn", "Midtown Loft Hotel", "Alpine Lodge", "Seaside Guesthouse"]);
  });
});

test.describe("sessions", () => {
  test("signed-out visitors are sent to login and returned afterwards", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fdashboard/);
    await page.getByLabel("Email").fill("lena@demo.example.com");
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("a malicious callbackUrl can't send people off-site", async ({ page }) => {
    await logIn(page, "lena@demo.example.com", DEMO_PASSWORD, "/login?callbackUrl=%2F%5Cevil.example");
    await expect(page).toHaveURL(/^http:\/\/localhost:3100\/dashboard$/);
  });

  test("signing out ends the session", async ({ page }) => {
    await logIn(page, "tom@demo.example.com", DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  });
});

test.describe("registration", () => {
  const email = `e2e-owner-${Date.now()}@example.com`;

  test.afterAll(async () => {
    const db = new Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
    await db.connect();
    await db.query(`delete from "User" where email = $1`, [email]);
    await db.end();
  });

  test("a new owner can register and lands on an empty dashboard", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("E2E Test Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/^Password/).fill("e2e-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Welcome, E2E" })).toBeVisible();
    await expect(page.getByText("owner", { exact: true })).toBeVisible();
    await expect(page.getByText("You don't have any hotels yet", { exact: false })).toBeVisible();
  });

  test("registering an existing email is refused", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Someone Else");
    await page.getByLabel("Email").fill("maya@demo.example.com");
    await page.getByLabel(/^Password/).fill("another-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("An account with this email already exists.")).toBeVisible();
  });
});
