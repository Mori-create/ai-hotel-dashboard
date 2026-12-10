import "dotenv/config";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../lib/generated/prisma/client";
import type { BookingSource, BookingStatus, PaymentMethod, PaymentStatus } from "../lib/generated/prisma/enums";
import {
  AMENITIES, COUNTRIES, DEMO_DOMAIN, FIRST_NAMES, GUEST_USERS, HOTELS, LAST_NAMES, OWNERS, PHRASES,
  RATE_PLANS, RESPONSES, STAFF, TITLES, type HotelDef, type Topic,
} from "./seed/data";
import { seedHotelPhotos } from "./seed/photos";
import { createRandom, type Random } from "./seed/random";

// Seeds the platform admin plus a demo dataset: 3 owners, 2 staff, 6 hotels
// (5 live, 1 awaiting approval), 12 months of booking history, 4 months of
// forward bookings, nightly rates/inventory and reviews.
//
// Re-runnable: it only deletes and recreates data that belongs to accounts on
// the demo domain (@demo.example.com). The admin account and any real data
// are left alone.

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

const DAY = 86_400_000;
const HISTORY_DAYS = 365; // past bookings
const BOOKING_HORIZON_DAYS = 120; // future bookings already on the books
const RATE_HORIZON_DAYS = 180; // nightly rates published ahead

const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const start = addDays(today, -HISTORY_DAYS);

function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * DAY);
}
function addHours(d: Date, h: number) {
  return new Date(d.getTime() + h * 3_600_000);
}
const money = (n: number) => n.toFixed(2);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

async function insertChunks<T>(label: string, rows: T[], insert: (chunk: T[]) => Promise<unknown>, size = 1000) {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
  if (rows.length) console.log(`  ${label}: ${rows.length.toLocaleString()}`);
}

// ───────────────────────────── admin ─────────────────────────────

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password || password.length < 8) {
    throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (8+ characters) in .env");
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.upsert({
    where: { email },
    update: { role: "ADMIN", passwordHash },
    create: { email, name: "Platform Admin", role: "ADMIN", passwordHash },
  });
  console.log(`Admin ready: ${email}`);
}

// ───────────────────────────── cleanup ─────────────────────────────

async function removeDemoData() {
  const users = await db.user.findMany({ where: { email: { endsWith: `@${DEMO_DOMAIN}` } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  const hotels = await db.hotel.findMany({ where: { ownerId: { in: userIds } }, select: { id: true } });
  const hotelIds = hotels.map((h) => h.id);

  // Bookings first: they restrict deletion of rate plans and guests.
  await db.booking.deleteMany({ where: { hotelId: { in: hotelIds } } });
  await db.hotel.deleteMany({ where: { id: { in: hotelIds } } });
  await db.guest.deleteMany({ where: { email: { endsWith: DEMO_DOMAIN } } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  if (hotelIds.length) console.log(`Removed previous demo data (${hotelIds.length} hotels)`);
}

// ───────────────────────────── demo data ─────────────────────────────

type GuestRow = Prisma.GuestCreateManyInput & { id: string };

function makeGuestFactory(rand: Random) {
  const rows: GuestRow[] = [];
  let n = 0;
  return {
    rows,
    create(): GuestRow {
      const firstName = rand.pick(FIRST_NAMES);
      const lastName = rand.pick(LAST_NAMES);
      const row: GuestRow = {
        id: randomUUID(),
        firstName,
        lastName,
        email: `${ascii(firstName)}.${ascii(lastName)}.${++n}@guests.${DEMO_DOMAIN}`,
        phone: rand.chance(0.7) ? `+1 555 ${String(rand.int(1000000, 9999999))}` : null,
        country: rand.weighted(COUNTRIES),
        createdAt: start,
      };
      rows.push(row);
      return row;
    },
  };
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCodeFactory(rand: Random) {
  const used = new Set<string>();
  return () => {
    for (;;) {
      let code = "HB-";
      for (let i = 0; i < 6; i++) code += CODE_CHARS[rand.int(0, CODE_CHARS.length - 1)];
      if (!used.has(code)) {
        used.add(code);
        return code;
      }
    }
  };
}

function nightlyPrice(hotel: HotelDef, baseRate: number, date: Date) {
  const { monthPrice, weekdayPrice } = hotel.demand;
  return Math.round(baseRate * monthPrice[date.getUTCMonth()] * weekdayPrice[date.getUTCDay()]);
}

function targetOccupancy(hotel: HotelDef, date: Date) {
  const { baseOccupancy, month, weekday } = hotel.demand;
  return clamp(baseOccupancy * month[date.getUTCMonth()] * weekday[date.getUTCDay()], 0.12, 0.97);
}

function buildReview(rand: Random, hotel: HotelDef, createdAt: Date) {
  const { topics, quality, drift } = hotel.reviews;
  const mood = rand.normal(0, 0.12);
  const chosen = rand.sample(topics, rand.int(1, 3));
  const outcomes = chosen.map((topic) => {
    let q = quality[topic] ?? 0.75;
    if (drift && drift.topic === topic && createdAt >= addDays(today, -drift.sinceDaysAgo)) q = drift.quality;
    return { topic, positive: rand.next() < clamp(q + mood, 0.02, 0.98) };
  });

  const posFrac = outcomes.filter((o) => o.positive).length / outcomes.length;
  let rating = Math.round(clamp(1 + 4 * posFrac + rand.normal(0, 0.45) + mood * 2, 1, 5));
  if (posFrac === 1) rating = Math.max(rating, 4);
  if (posFrac === 0) rating = Math.min(rating, 2);

  const sentences = outcomes.map(({ topic, positive }) => rand.pick(PHRASES[topic][positive ? "pos" : "neg"]));
  if (rating >= 4 && rand.chance(0.5)) sentences.push(rand.pick(["Would definitely stay again.", "Highly recommend.", "We'll be back!"]));
  if (rating <= 2 && rand.chance(0.5)) sentences.push(rand.pick(["Won't be returning.", "Can't recommend this place.", "Really disappointing overall."]));

  const outcomeFor = (...t: Topic[]) => outcomes.find((o) => t.includes(o.topic));
  const sub = (...t: Topic[]) => {
    const o = outcomeFor(...t);
    const shift = o ? (o.positive ? rand.int(0, 1) : -rand.int(1, 2)) : rand.int(-1, 1);
    return clamp(rating + shift, 1, 5);
  };

  return {
    rating,
    cleanliness: sub("cleanliness"),
    service: sub("staff", "checkin", "breakfast"),
    location: sub("location", "view", "noise"),
    value: sub("value"),
    title: rand.pick(TITLES[rating as 1 | 2 | 3 | 4 | 5]),
    body: sentences.join(" "),
  };
}

async function seedDemo() {
  const rand = createRandom(20261206);
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) throw new Error("Set SEED_DEMO_PASSWORD (8+ characters) in .env");
  const passwordHash = await bcrypt.hash(demoPassword, 12);
  const accountsCreated = addDays(start, -60);

  // Amenities are shared reference data (not demo-scoped), so add without deleting.
  await db.amenity.createMany({ data: AMENITIES, skipDuplicates: true });
  const amenityId = new Map((await db.amenity.findMany()).map((a) => [a.name, a.id]));

  // Users
  const ownerId = new Map<string, string>();
  const users: Prisma.UserCreateManyInput[] = [];
  for (const o of OWNERS) {
    const id = randomUUID();
    ownerId.set(o.key, id);
    users.push({ id, name: o.name, email: o.email, role: "OWNER", passwordHash, createdAt: accountsCreated });
  }
  const staffIds = STAFF.map((s) => {
    const id = randomUUID();
    users.push({ id, name: s.name, email: s.email, role: "STAFF", passwordHash, createdAt: accountsCreated });
    return id;
  });
  const guestUserIds = GUEST_USERS.map((g) => {
    const id = randomUUID();
    users.push({ id, name: `${g.firstName} ${g.lastName}`, email: g.email, role: "GUEST", passwordHash, createdAt: accountsCreated });
    return id;
  });
  await db.user.createMany({ data: users });

  const guests = makeGuestFactory(rand);
  const accountGuests: GuestRow[] = GUEST_USERS.map((g, i) => {
    const row: GuestRow = { id: randomUUID(), userId: guestUserIds[i], ...g, createdAt: accountsCreated };
    guests.rows.push(row);
    return row;
  });

  const nextCode = makeCodeFactory(rand);
  const hotels: Prisma.HotelCreateManyInput[] = [];
  const members: Prisma.HotelMemberCreateManyInput[] = [];
  const hotelAmenities: Prisma.HotelAmenityCreateManyInput[] = [];
  const roomTypes: Prisma.RoomTypeCreateManyInput[] = [];
  const roomTypeAmenities: Prisma.RoomTypeAmenityCreateManyInput[] = [];
  const rooms: Prisma.RoomCreateManyInput[] = [];
  const ratePlans: Prisma.RatePlanCreateManyInput[] = [];
  const dailyRates: Prisma.DailyRateCreateManyInput[] = [];
  const bookings: (Prisma.BookingCreateManyInput & { id: string })[] = [];
  const bookingRooms: Prisma.BookingRoomCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  const reviews: Prisma.ReviewCreateManyInput[] = [];

  for (const h of HOTELS) {
    const hotelId = randomUUID();
    const owner = ownerId.get(h.ownerKey)!;
    hotels.push({
      id: hotelId, ownerId: owner, name: h.name, slug: h.slug, description: h.description, starRating: h.starRating,
      address: h.address, city: h.city, country: h.country, latitude: h.latitude, longitude: h.longitude,
      timezone: h.timezone, currency: "USD", status: h.status,
      createdAt: h.generateBookings ? addDays(start, -30) : addDays(today, -5),
    });
    members.push({ userId: owner, hotelId, role: "OWNER" });
    STAFF.forEach((s, i) => s.hotelKey === h.key && members.push({ userId: staffIds[i], hotelId, role: s.role }));
    for (const a of h.amenities) hotelAmenities.push({ hotelId, amenityId: amenityId.get(a)! });

    const hotelGuests: GuestRow[] = [];
    let floorRoom = 0;

    for (const [rtIndex, rt] of h.roomTypes.entries()) {
      const roomTypeId = randomUUID();
      roomTypes.push({
        id: roomTypeId, hotelId, name: rt.name, description: rt.description, maxGuests: rt.maxGuests,
        bedConfig: rt.bedConfig, sizeSqm: rt.sizeSqm, baseRate: money(rt.baseRate),
        minRate: money(Math.round(rt.baseRate * 0.7)), maxRate: money(Math.round(rt.baseRate * 1.8)), totalUnits: rt.units,
      });
      for (const a of rt.amenities) roomTypeAmenities.push({ roomTypeId, amenityId: amenityId.get(a)! });

      const plans = RATE_PLANS.map((p) => {
        const id = randomUUID();
        ratePlans.push({
          id, roomTypeId, name: p.name, description: p.description, refundable: p.refundable,
          cancellationDays: p.cancellationDays, mealPlan: p.mealPlan, priceModifier: p.priceModifier.toFixed(4),
        });
        return { ...p, id };
      });

      // Physical rooms, numbered by floor: 101, 102, ...
      const roomIds: string[] = [];
      for (let u = 0; u < rt.units; u++) {
        const floor = Math.floor(floorRoom / 12) + 1;
        const number = `${floor}${String((floorRoom % 12) + 1).padStart(2, "0")}`;
        floorRoom++;
        const id = randomUUID();
        roomIds.push(id);
        rooms.push({ id, hotelId, roomTypeId, number, floor, status: rtIndex === 0 && u === 0 && h.generateBookings ? "MAINTENANCE" : "AVAILABLE" });
      }

      // Nights sold per day (index 0 = start), for DailyRate.unitsAvailable.
      const totalDays = HISTORY_DAYS + RATE_HORIZON_DAYS + 1;
      const sold = new Array<number>(totalDays).fill(0);

      if (h.generateBookings) {
        for (const roomId of roomIds) {
          let d = 0;
          while (d < HISTORY_DAYS + BOOKING_HORIZON_DAYS) {
            const checkIn = addDays(start, d);
            const f = targetOccupancy(h, checkIn);
            const nights = Math.max(1, Math.round(rand.exp(h.demand.meanStay - 0.5) + 0.5));
            // Expected idle gap so that nights / (nights + gap) ≈ target occupancy.
            const gap = (h.demand.meanStay * (1 - f)) / f;
            if (!rand.chance(1 / (1 + gap))) {
              d += 1;
              continue;
            }

            const checkOut = addDays(checkIn, nights);
            const walkIn = rand.chance(0.04);
            const leadDays = walkIn ? 0 : Math.round(rand.exp(h.demand.meanLeadDays));
            const createdAt = addHours(addDays(checkIn, -leadDays), walkIn ? rand.int(14, 20) : rand.int(-12, 12));
            if (createdAt > now) {
              // Not booked yet: future dates fill up as their date approaches.
              d += 1;
              continue;
            }

            const plan = rand.weighted(plans.map((p) => [p, p.weight] as const));
            const source: BookingSource = walkIn ? "WALK_IN" : rand.chance(h.demand.otaShare) ? "OTA" : "DIRECT";

            let status: BookingStatus;
            if (checkOut <= today) status = rand.weighted([["CHECKED_OUT", 90], ["CANCELLED", 7], ["NO_SHOW", 3]] as const);
            else if (checkIn <= today) status = "CHECKED_IN";
            else status = rand.weighted([["CONFIRMED", 86], ["PENDING", 6], ["CANCELLED", 8]] as const);
            if (walkIn && status === "CANCELLED") status = checkOut <= today ? "CHECKED_OUT" : checkIn <= today ? "CHECKED_IN" : "CONFIRMED";

            const occupiesRoom = status !== "CANCELLED" && status !== "NO_SHOW";
            let total = 0;
            for (let n = 0; n < nights; n++) total += nightlyPrice(h, rt.baseRate, addDays(checkIn, n)) * plan.priceModifier;
            total = Math.round(total * 100) / 100;

            let guest: GuestRow;
            if (hotelGuests.length > 20 && rand.chance(0.12)) guest = rand.pick(hotelGuests);
            else {
              guest = guests.create();
              hotelGuests.push(guest);
            }

            const maxGuests = rt.maxGuests;
            const adults = Math.min(maxGuests, rand.weighted([[1, 30], [2, 65], [3, 5]] as const));
            const children = adults < maxGuests && rand.chance(h.demand.childRate) ? rand.int(1, maxGuests - adults) : 0;

            const bookingId = randomUUID();
            const cancelledAt = status === "CANCELLED"
              ? new Date(Math.min(now.getTime(), createdAt.getTime() + rand.next() * Math.max(DAY, checkIn.getTime() - createdAt.getTime())))
              : null;
            bookings.push({
              id: bookingId, code: nextCode(), hotelId, guestId: guest.id, ratePlanId: plan.id,
              checkIn, checkOut, adults, children, status, source, totalAmount: money(total), currency: "USD",
              specialRequests: rand.chance(0.08) ? rand.pick(["Late check-in, around 11pm.", "High floor please.", "Celebrating an anniversary.", "Need a cot for the baby.", "Quiet room if possible."]) : null,
              createdAt, updatedAt: cancelledAt ?? createdAt, cancelledAt,
            });

            // Rooms more than two weeks out aren't assigned yet.
            const assigned = checkIn <= addDays(today, 14);
            bookingRooms.push({
              bookingId, roomTypeId, roomId: assigned ? roomId : null, checkIn, checkOut,
              nightlyRate: money(total / nights), active: occupiesRoom,
            });
            if (occupiesRoom) for (let n = 0; n < nights && d + n < totalDays; n++) sold[d + n]++;

            // Payments
            const method: PaymentMethod = source === "OTA" ? "OTA_COLLECT" : walkIn ? rand.weighted([["CARD", 70], ["CASH", 30]] as const) : rand.weighted([["CARD", 88], ["BANK_TRANSFER", 7], ["CASH", 5]] as const);
            const pay = (amount: number, pStatus: PaymentStatus, paidAt: Date | null) =>
              payments.push({
                bookingId, amount: money(amount), currency: "USD", method, status: pStatus, paidAt,
                providerRef: method === "CARD" ? `ch_${randomUUID().replace(/-/g, "").slice(0, 20)}` : null,
                createdAt: paidAt ?? createdAt,
              });
            const prepaid = !plan.refundable || source === "OTA";
            if (status === "CHECKED_OUT" || status === "CHECKED_IN") pay(total, "PAID", prepaid ? createdAt : checkIn);
            else if (status === "NO_SHOW") pay(prepaid ? total : total / nights, "PAID", prepaid ? createdAt : checkIn);
            else if (status === "CANCELLED") { if (prepaid) pay(total, plan.refundable ? "REFUNDED" : "PAID", createdAt); }
            else if (prepaid) pay(total, "PAID", createdAt);
            else pay(total, "PENDING", null);

            // Review a few days after checkout
            if (status === "CHECKED_OUT" && rand.chance(h.reviews.rate)) {
              const reviewAt = addHours(addDays(checkOut, rand.int(1, 10)), rand.int(8, 22));
              if (reviewAt <= now) {
                const r = buildReview(rand, h, reviewAt);
                const respond = rand.chance(r.rating <= 2 ? Math.min(1, h.reviews.responseRate * 1.5) : h.reviews.responseRate * 0.6);
                const respondedAt = addHours(reviewAt, rand.int(6, 96));
                reviews.push({
                  bookingId, hotelId, guestId: guest.id, ...r, createdAt: reviewAt,
                  response: respond && respondedAt <= now ? rand.pick(RESPONSES[r.rating >= 4 ? "positive" : "negative"]) : null,
                  respondedAt: respond && respondedAt <= now ? respondedAt : null,
                });
              }
            }

            d += nights;
          }
        }
      }

      for (let i = 0; i < totalDays; i++) {
        const date = addDays(start, i);
        dailyRates.push({
          roomTypeId, date, price: money(nightlyPrice(h, rt.baseRate, date)),
          unitsAvailable: Math.max(0, rt.units - sold[i]), minStay: 1, closed: false,
        });
      }
    }
  }

  // Give the demo guest account a few bookings of their own.
  const pickBooking = (hotelIndex: number, status: BookingStatus) =>
    bookings.find((b) => b.hotelId === hotels[hotelIndex].id && b.status === status && !reviews.some((r) => r.bookingId === b.id));
  const accountBookings = [pickBooking(0, "CHECKED_OUT"), pickBooking(2, "CHECKED_OUT"), pickBooking(1, "CONFIRMED")];
  for (const b of accountBookings) if (b) b.guestId = accountGuests[0].id;

  console.log("Inserting demo data…");
  await db.hotel.createMany({ data: hotels });
  await db.hotelMember.createMany({ data: members });
  await db.hotelAmenity.createMany({ data: hotelAmenities });
  await db.roomType.createMany({ data: roomTypes });
  await db.roomTypeAmenity.createMany({ data: roomTypeAmenities });
  await db.room.createMany({ data: rooms });
  await db.ratePlan.createMany({ data: ratePlans });
  console.log(`  hotels: ${hotels.length}, room types: ${roomTypes.length}, rooms: ${rooms.length}, rate plans: ${ratePlans.length}`);
  await insertChunks("nightly rates", dailyRates, (c) => db.dailyRate.createMany({ data: c }));
  await insertChunks("guests", guests.rows, (c) => db.guest.createMany({ data: c }));
  await insertChunks("bookings", bookings, (c) => db.booking.createMany({ data: c }));
  await insertChunks("booking rooms", bookingRooms, (c) => db.bookingRoom.createMany({ data: c }));
  await insertChunks("payments", payments, (c) => db.payment.createMany({ data: c }));
  await insertChunks("reviews", reviews, (c) => db.review.createMany({ data: c }));
}

async function main() {
  const t0 = Date.now();
  await seedAdmin();
  await removeDemoData();
  await seedDemo();
  await seedHotelPhotos(db, HOTELS);
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
