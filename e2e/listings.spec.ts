import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";
import { DEMO_PASSWORD, logIn } from "./helpers";

test.skip(!DEMO_PASSWORD, "Needs a seeded database and SEED_* values in .env");

const RUN = Date.now();
const startedAt = new Date();
const OWNER = "maya@demo.example.com";

// Everything these tests create is a hotel named "E2E …", deleted afterwards.
test.afterAll(async () => {
  const db = new Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
  await db.connect();
  await db.query(`delete from "Hotel" where name like $1`, [`E2E % ${RUN}`]);
  await db.query(
    `delete from "AuditLog" where "createdAt" >= $1 and "actorId" = (select id from "User" where email = $2)`,
    [startedAt, OWNER],
  );
  await db.end();
});

async function createHotel(page: Page, name: string) {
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
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  return page.url().replace(/\/rooms$/, "");
}

test.describe("an owner lists a new hotel", () => {
  test.describe.configure({ mode: "serial" });
  const name = `E2E Harbour View ${RUN}`;
  let hotelUrl: string;
  let page: Page;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage();
    await logIn(page, OWNER, DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
  });
  test.afterAll(() => page.close());

  test("creates a draft hotel", async () => {
    hotelUrl = await createHotel(page, name);
    await expect(page.getByText("No room types yet")).toBeVisible();
  });

  test("submitting for review needs rooms first", async () => {
    await page.goto(hotelUrl);
    await page.getByRole("button", { name: "Submit for review" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "room type" })).toHaveText(
      "Add at least one room type with rooms before submitting.",
    );
  });

  test("validation errors keep what was typed", async () => {
    await page.goto(hotelUrl);
    await page.getByLabel("Hotel name").fill(`${name} edited`);
    await page.getByLabel("Latitude").fill("-33.86");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Enter both latitude and longitude, or neither")).toBeVisible();
    await expect(page.getByLabel("Hotel name")).toHaveValue(`${name} edited`);
    await expect(page.getByLabel("Free Wi-Fi")).toBeChecked();

    await page.getByLabel("Hotel name").fill(name);
    await page.getByLabel("Longitude").fill("151.21");
    await page.getByLabel("Description").fill("A test hotel by the water.");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Longitude")).toHaveValue("151.21");
    await expect(page.getByLabel("Description")).toHaveValue("A test hotel by the water.");
  });

  test("adds a room type with rooms", async () => {
    await page.goto(`${hotelUrl}/rooms`);
    await page.getByRole("link", { name: "Add room type" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Harbour King");
    await page.getByLabel("Beds").fill("1 King");
    await page.getByLabel("Minimum").fill("150");
    await page.getByLabel("Base rate").fill("100");
    await page.getByLabel("Maximum").fill("300");
    await page.getByLabel("Room numbers").fill("901-903");
    await page.getByRole("button", { name: "Create room type" }).click();
    // The database also enforces min ≤ base ≤ max; the form says so first.
    await expect(page.getByText("Must be at or below the base rate")).toBeVisible();

    await page.getByLabel("Base rate").fill("200");
    await page.getByRole("button", { name: "Create room type" }).click();
    await expect(page.getByRole("heading", { name: "Harbour King", level: 2 })).toBeVisible();
    for (const n of ["901", "902", "903"]) await expect(page.getByRole("listitem", { name: `Room ${n}` })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rooms (3)" })).toBeVisible();
  });

  test("adding a room number that exists is refused", async () => {
    await page.goto(`${hotelUrl}/rooms`);
    await page.getByRole("link", { name: /Harbour King/ }).click();
    await page.getByRole("form", { name: "Add rooms" }).getByLabel("Add rooms").fill("903-904");
    await page.getByRole("button", { name: "Add rooms" }).click();
    await expect(page.getByText("Room 903 already exists in this hotel.")).toBeVisible();

    await page.getByRole("form", { name: "Add rooms" }).getByLabel("Add rooms").fill("904");
    await page.getByRole("button", { name: "Add rooms" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Added 1 room." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rooms (4)" })).toBeVisible();
  });

  test("adds a non-refundable rate plan", async () => {
    const form = page.getByRole("form", { name: "New rate plan" });
    await form.getByLabel("Name").fill("Non-refundable");
    await form.getByLabel("Refundable").uncheck();
    await form.getByLabel(/Free cancellation/).fill("");
    await form.getByLabel(/Price vs. calendar/).fill("-10");
    await form.getByRole("button", { name: "Add rate plan" }).click();
    await expect(page.getByRole("form", { name: "Rate plan Non-refundable" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Rate plan Non-refundable" }).getByLabel(/Price vs. calendar/)).toHaveValue("-10");
    // The add form is cleared for the next one.
    await expect(form.getByLabel("Name")).toHaveValue("");
  });

  test("calendar shows the new rooms and can close dates", async () => {
    await page.goto(`${hotelUrl}/calendar`);
    const firstNight = page.getByRole("cell", { name: /^Harbour King, .*: \$200, 4 left$/ }).first();
    await expect(firstNight).toBeVisible();

    const form = page.getByRole("form", { name: "Bulk edit rates" });
    await form.getByLabel("Close (stop sell)").check();
    await form.getByLabel(/Price per night/).fill("245.50");
    await form.getByRole("button", { name: "Apply changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Updated 7 nights/ })).toBeVisible();
    await expect(page.getByRole("cell", { name: /^Harbour King, .*: \$245\.50, 4 left, closed$/ })).toHaveCount(7);
  });

  test("calendar rejects a backwards range", async () => {
    const form = page.getByRole("form", { name: "Bulk edit rates" });
    await form.getByLabel("To (inclusive)").fill("2020-01-01");
    await form.getByLabel(/Minimum stay/).fill("2");
    // Skip the browser's own min-date check so the server's rules run.
    await form.evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await form.getByRole("button", { name: "Apply changes" }).click();
    await expect(page.getByText("End date must be on or after the start date")).toBeVisible();
  });

  test("submits the hotel for review", async () => {
    await page.goto(hotelUrl);
    await page.getByRole("button", { name: "Submit for review" }).click();
    // The submit form goes away once the hotel isn't a draft; the card explains instead.
    await expect(page.getByText("Submitted. An admin will review it before it goes live.")).toBeVisible();
    await expect(page.getByText("Awaiting approval", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Submit for review" })).toHaveCount(0);
  });
});

test("an owner can delete a draft hotel", async ({ page }) => {
  const name = `E2E Short Lived ${RUN}`;
  await logIn(page, OWNER, DEMO_PASSWORD);
  await expect(page).toHaveURL(/\/dashboard$/);
  const hotelUrl = await createHotel(page, name);
  await page.goto(hotelUrl);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete hotel" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  // toBeHidden, not toHaveCount(0): Next keeps the previous page mounted (hidden) for back/forward.
  await expect(page.getByText(name)).toBeHidden();
  await page.reload();
  await expect(page.getByText(name)).toHaveCount(0);
});

test.describe("staff permissions", () => {
  test("front desk staff see their hotel read-only", async ({ page }) => {
    await logIn(page, "aisha@demo.example.com", DEMO_PASSWORD);
    await page.getByRole("link", { name: /Midtown Loft Hotel/ }).click();
    await expect(page.getByText("View only")).toBeVisible();
    await expect(page.getByLabel("Hotel name")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);

    await page.getByRole("link", { name: "Calendar" }).click();
    await expect(page.getByRole("table", { name: "Rates and availability" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Bulk edit rates" })).toHaveCount(0);
  });

  test("a manager can edit, but not submit or delete", async ({ page }) => {
    await logIn(page, "tom@demo.example.com", DEMO_PASSWORD);
    await page.getByRole("link", { name: /Harbourline Hotel/ }).click();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete hotel" })).toHaveCount(0);
    await page.getByRole("link", { name: "Rooms & rates" }).click();
    await expect(page.getByRole("link", { name: "Add room type" })).toBeVisible();
  });

  test("other people's hotels show not found", async ({ page }) => {
    await logIn(page, "kenji@demo.example.com", DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    // Harbourline belongs to Maya; Kenji tries its URL directly.
    const db = new Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
    await db.connect();
    const { rows } = await db.query(`select id from "Hotel" where name = 'Harbourline Hotel'`);
    await db.end();
    // The status stays 200 because the check runs after the page shell has
    // streamed (see Next's loading.md "Status codes"), so check the content.
    await page.goto(`/dashboard/hotels/${rows[0].id}/calendar`);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.getByText("Harbourline Hotel")).toHaveCount(0);
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("seeded calendars show published rates", async ({ page }) => {
    await logIn(page, OWNER, DEMO_PASSWORD);
    await page.getByRole("link", { name: /Harbourline Hotel/ }).click();
    await page.getByRole("link", { name: "Calendar" }).click();
    await expect(page.getByRole("cell", { name: /left/ }).first()).toBeVisible();
    await page.getByRole("link", { name: "Next two weeks" }).click();
    await expect(page).toHaveURL(/calendar\?from=\d{4}-\d{2}-\d{2}$/);
    await expect(page.getByRole("cell", { name: /left/ }).first()).toBeVisible();
  });
});

test.describe("photos", () => {
  test.skip(!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY, "Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");

  // A 1×1 PNG.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

  test("an owner uploads, describes, reorders and deletes photos", async ({ page }) => {
    await logIn(page, OWNER, DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    const hotelUrl = await createHotel(page, `E2E Photo Hotel ${RUN}`);
    await page.goto(`${hotelUrl}/photos`);
    await expect(page.getByText("No photos yet.")).toBeVisible();

    // A file that only pretends to be an image is refused.
    await page.getByLabel("Add photos").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not really a png") });
    await page.getByRole("button", { name: "Upload" }).click();
    await expect(page.getByText("fake.png isn't a JPEG, PNG or WebP image.")).toBeVisible();

    await page.getByLabel("Add photos").setInputFiles([
      { name: "lobby.png", mimeType: "image/png", buffer: png },
      { name: "pool-at-night.png", mimeType: "image/png", buffer: png },
    ]);
    await page.getByRole("button", { name: "Upload" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Uploaded 2 photos." })).toBeVisible();
    const photos = page.getByRole("list", { name: "Photos" }).getByRole("listitem");
    await expect(photos).toHaveCount(2);
    await expect(photos.first().getByLabel("Description")).toHaveValue("lobby");
    await expect(photos.first().getByText("Cover")).toBeVisible();

    await photos.nth(1).getByRole("button", { name: "Move earlier" }).click();
    await expect(photos.first().getByLabel("Description")).toHaveValue("pool at night");

    await photos.first().getByLabel("Description").fill("Pool at night");
    await photos.first().getByRole("button", { name: "Save" }).click();
    await expect(photos.first().getByRole("status")).toHaveText("Saved.");

    // The cover shows on the dashboard card.
    await page.goto("/dashboard");
    await expect(page.getByRole("img", { name: "Pool at night" })).toBeVisible();

    await page.goto(`${hotelUrl}/photos`);
    page.on("dialog", (d) => d.accept());
    await photos.first().getByRole("button", { name: "Delete" }).click();
    await expect(photos).toHaveCount(1);
    await photos.first().getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("No photos yet.")).toBeVisible();
  });
});
