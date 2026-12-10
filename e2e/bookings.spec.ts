import { expect, test, type Browser, type Page } from "@playwright/test";
import { Client } from "pg";
import { createHotel, DEMO_PASSWORD, logIn } from "./helpers";

test.skip(!DEMO_PASSWORD, "Needs a seeded database and SEED_* values in .env");

const RUN = Date.now();
const startedAt = new Date();
const OWNER = "maya@demo.example.com";
const HOTEL = `E2E Bookings ${RUN}`;
const GUEST_EMAIL = (n: string) => `e2e-${n}-${RUN}@example.com`;

// The test hotel is in Sydney, and bookings use the hotel's local date.
const sydneyToday = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(new Date())}T00:00:00Z`);
const day = (offset: number) => new Date(sydneyToday.getTime() + offset * 86_400_000);
const iso = (offset: number) => day(offset).toISOString().slice(0, 10);
const cellDate = (offset: number) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(day(offset));
/** The calendar cell for Garden Twin on a night `offset` days from today. */
const nightCell = (page: Page, offset: number) => page.getByRole("cell", { name: new RegExp(`^Garden Twin, ${cellDate(offset)}: `) });

test.afterAll(async () => {
  const db = new Client({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
  await db.connect();
  await db.query(`delete from "Booking" where "hotelId" in (select id from "Hotel" where name = $1)`, [HOTEL]);
  await db.query(`delete from "Guest" where email like $1`, [`e2e-%-${RUN}@example.com`]);
  await db.query(`delete from "Hotel" where name = $1`, [HOTEL]);
  await db.query(
    `delete from "AuditLog" where "createdAt" >= $1 and "actorId" = (select id from "User" where email = $2)`,
    [startedAt, OWNER],
  );
  await db.end();
});

async function newBooking(
  page: Page,
  hotelUrl: string,
  b: { checkIn: number; checkOut: number; rooms?: number; adults?: number; guest: string; source?: string },
) {
  await page.goto(`${hotelUrl}/bookings`);
  await page.getByRole("link", { name: "New booking" }).click();
  const form = page.getByRole("form", { name: "New booking" });
  await form.getByLabel("Room and rate").selectOption({ label: "Garden Twin: Standard rate · Room only" });
  await form.getByLabel("Check-in").fill(iso(b.checkIn));
  await form.getByLabel("Check-out").fill(iso(b.checkOut));
  await form.getByLabel("Rooms").fill(String(b.rooms ?? 1));
  await form.getByLabel("Adults").fill(String(b.adults ?? 2));
  await form.getByLabel("First name").fill(b.guest);
  await form.getByLabel("Last name").fill("Tester");
  await form.getByLabel("Email", { exact: true }).fill(GUEST_EMAIL(b.guest.toLowerCase()));
  if (b.source) await form.getByLabel("Source").selectOption({ label: b.source });
  await form.getByRole("button", { name: "Create booking" }).click();
}

const bookingUrl = /\/bookings\/(?!new)[^/]+$/;

test.describe("front desk bookings", () => {
  test.describe.configure({ mode: "serial" });
  let page: Page;
  let hotelUrl: string;
  let twoRoomUrl: string;

  async function setUp(browser: Browser) {
    page = await browser.newPage();
    await logIn(page, OWNER, DEMO_PASSWORD);
    await expect(page).toHaveURL(/\/dashboard$/);
    hotelUrl = await createHotel(page, HOTEL);
    await page.getByRole("link", { name: "Add room type" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Garden Twin");
    await page.getByLabel("Beds").fill("2 Single");
    await page.getByLabel("Max guests").fill("2");
    await page.getByLabel("Minimum").fill("80");
    await page.getByLabel("Base rate").fill("120");
    await page.getByLabel("Maximum").fill("200");
    await page.getByLabel("Room numbers").fill("101-102");
    await page.getByRole("button", { name: "Create room type" }).click();
    await expect(page.getByRole("heading", { name: "Rooms (2)" })).toBeVisible();
  }

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(60_000);
    await setUp(browser);
  });
  test.afterAll(() => page.close());

  test("books two rooms and takes them off the calendar", async () => {
    await newBooking(page, hotelUrl, { checkIn: 3, checkOut: 5, rooms: 2, adults: 3, guest: "Ana" });
    await expect(page).toHaveURL(bookingUrl);
    twoRoomUrl = page.url();
    await expect(page.getByRole("heading", { level: 2, name: /^HB-[A-Z2-9]{6}$/ })).toBeVisible();
    await expect(page.getByText("Confirmed", { exact: true }).filter({ visible: true })).toBeVisible();
    // 2 nights × $120 × 2 rooms.
    await expect(page.getByText("$480.00").first()).toBeVisible();
    await expect(page.getByRole("listitem", { name: /^Room \d of 2$/ })).toHaveCount(2);

    await page.goto(`${hotelUrl}/calendar`);
    await expect(nightCell(page, 3)).toHaveAccessibleName(/0 left$/);
    await expect(nightCell(page, 4)).toHaveAccessibleName(/0 left$/);
    await expect(nightCell(page, 5)).toHaveAccessibleName(/2 left$/);
  });

  test("refuses a booking when the nights are sold out", async () => {
    await newBooking(page, hotelUrl, { checkIn: 4, checkOut: 6, guest: "Ben" });
    await expect(page.getByRole("form", { name: "New booking" }).getByRole("alert")).toHaveText(`Not enough rooms left on ${iso(4)}.`);
    // What was typed is kept.
    await expect(page.getByRole("form", { name: "New booking" }).getByLabel("First name")).toHaveValue("Ben");
  });

  test("refuses more guests than the rooms sleep", async () => {
    await newBooking(page, hotelUrl, { checkIn: 8, checkOut: 9, adults: 3, guest: "Cy" });
    await expect(page.getByText("1 × Garden Twin sleeps at most 2")).toBeVisible();
  });

  test("assigns rooms without offering the same room twice", async () => {
    await page.goto(twoRoomUrl);
    const first = page.getByRole("form", { name: "Assign room 1" });
    await first.getByLabel("Room").selectOption({ label: "Room 101" });
    await first.getByRole("button", { name: "Assign" }).click();
    await expect(page.getByRole("listitem", { name: "Room 1 of 2" }).getByText("Room 101", { exact: true })).toBeVisible();

    const second = page.getByRole("form", { name: "Assign room 2" });
    await expect(second.getByRole("option", { name: "Room 101" })).toHaveCount(0);
    await second.getByLabel("Room").selectOption({ label: "Room 102" });
    await second.getByRole("button", { name: "Assign" }).click();
    await expect(page.getByRole("listitem", { name: "Room 2 of 2" }).getByText("Room 102", { exact: true })).toBeVisible();
  });

  test("the database refuses a double-booked room", async ({ browser }) => {
    await newBooking(page, hotelUrl, { checkIn: 10, checkOut: 12, guest: "Dee" });
    await expect(page).toHaveURL(bookingUrl);
    const first = page.url();
    await newBooking(page, hotelUrl, { checkIn: 11, checkOut: 13, guest: "Eli" });
    await expect(page).toHaveURL(bookingUrl);

    // Eli's page offers room 101 while it's still free...
    const assignEli = page.getByRole("form", { name: "Assign room 1" });
    await assignEli.getByLabel("Room").selectOption({ label: "Room 101" });

    // ...then someone else gives room 101 to Dee for overlapping nights.
    const other = await browser.newPage();
    await logIn(other, OWNER, DEMO_PASSWORD);
    await expect(other).toHaveURL(/\/dashboard$/);
    await other.goto(first);
    const assignDee = other.getByRole("form", { name: "Assign room 1" });
    await assignDee.getByLabel("Room").selectOption({ label: "Room 101" });
    await assignDee.getByRole("button", { name: "Assign" }).click();
    await expect(other.getByRole("status").filter({ hasText: "Assigned room 101." })).toBeVisible();
    await other.close();

    await assignEli.getByRole("button", { name: "Assign" }).click();
    await expect(assignEli.getByText("Room 101 is already booked for some of these nights")).toBeVisible();
  });

  test("changing dates reprices the stay", async () => {
    // Eli's booking: 2 nights at $120.
    const form = page.getByRole("form", { name: "Change stay" });
    await form.getByLabel("Check-out").fill(iso(14));
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Saved." })).toHaveText("Saved. The total changed from $240 to $360.");
    await expect(page.getByText(/3 nights/)).toBeVisible();
  });

  test("records a payment", async () => {
    const form = page.getByRole("form", { name: "Record payment" });
    await expect(form.getByLabel("Amount (USD)")).toHaveValue("360.00");
    await form.getByLabel("Amount (USD)").fill("100");
    await form.getByLabel("Method").selectOption("CASH");
    await form.getByRole("button", { name: "Record payment" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Recorded $100." })).toBeVisible();
    await expect(page.getByRole("table", { name: "Payments" }).getByText("Cash")).toBeVisible();
    await expect(page.getByText("$260.00")).toBeVisible();
  });

  test("checks a walk-in in and out", async () => {
    await newBooking(page, hotelUrl, { checkIn: 0, checkOut: 1, guest: "Fay", source: "Walk-in" });
    await expect(page).toHaveURL(bookingUrl);
    await page.getByRole("button", { name: "Check in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Assign a room" })).toHaveText("Assign a room to every room on the booking before checking in.");

    const assign = page.getByRole("form", { name: "Assign room 1" });
    await assign.getByLabel("Room").selectOption({ label: "Room 102" });
    await assign.getByRole("button", { name: "Assign" }).click();
    await expect(page.getByRole("listitem", { name: "Room 1 of 1" }).getByText("Room 102", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Check in" }).click();
    await expect(page.getByText("Checked in", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("form", { name: "Change stay" })).toHaveCount(0);

    await page.goto(`${hotelUrl}/rooms`);
    await page.getByRole("link", { name: /Garden Twin/ }).click();
    await expect(page.getByRole("listitem", { name: "Room 102" }).getByText("Occupied")).toBeVisible();

    await page.goto(`${hotelUrl}/bookings?view=in_house`);
    await page.getByRole("table", { name: "Bookings" }).getByRole("link").first().click();
    await page.getByRole("button", { name: "Check out" }).click();
    await expect(page.getByText("Checked out", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Status changed to checked out")).toBeVisible();
  });

  test("cancelling gives the rooms back", async () => {
    await page.goto(twoRoomUrl);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Cancel booking" }).click();
    await expect(page.getByText("Cancelled", { exact: true }).filter({ visible: true })).toBeVisible();

    await page.goto(`${hotelUrl}/calendar`);
    await expect(nightCell(page, 3)).toHaveAccessibleName(/2 left$/);
    await expect(nightCell(page, 4)).toHaveAccessibleName(/2 left$/);
  });

  test("lists and searches bookings", async () => {
    await page.goto(`${hotelUrl}/bookings?view=all`);
    const table = page.getByRole("table", { name: "Bookings" });
    await expect(table.getByRole("row")).toHaveCount(1 + 4);
    await page.getByLabel("Code, guest name or email").fill("eli");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/view=all&q=eli/);
    await expect(table.getByRole("row").filter({ visible: true })).toHaveCount(2);
    await expect(table.getByText("Eli Tester")).toBeVisible();
  });
});

test.describe("front desk staff", () => {
  test("see the seeded hotel's bookings and can open one", async ({ page }) => {
    await logIn(page, "aisha@demo.example.com", DEMO_PASSWORD);
    await page.getByRole("link", { name: /Midtown Loft Hotel/ }).click();
    await page.getByRole("link", { name: "Bookings", exact: true }).click();
    await expect(page.getByRole("link", { name: "New booking" })).toBeVisible();
    await page.getByRole("link", { name: /In house/ }).click();
    const table = page.getByRole("table", { name: "Bookings" });
    await expect(table.getByText("Checked in").first()).toBeVisible();

    const code = (await table.getByRole("link").first().textContent())!;
    await page.getByLabel("Code, guest name or email").fill(code);
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page.getByRole("status").filter({ hasText: "booking" })).toHaveText("1 booking.");
    await table.getByRole("link", { name: code }).click();
    await expect(page.getByRole("heading", { level: 2, name: code })).toBeVisible();
    await expect(page.getByRole("button", { name: "Check out" })).toBeVisible();
  });
});
