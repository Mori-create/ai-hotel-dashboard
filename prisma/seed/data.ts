// Demo content: fictional hotels in real cities, guest names and review phrases.
// Everything here is made up; emails use the reserved example.com domain.

export const DEMO_DOMAIN = "demo.example.com";

export type Topic =
  | "cleanliness"
  | "staff"
  | "location"
  | "breakfast"
  | "wifi"
  | "noise"
  | "bed"
  | "value"
  | "pool"
  | "checkin"
  | "view";

type RoomTypeDef = {
  name: string;
  description: string;
  maxGuests: number;
  bedConfig: string;
  sizeSqm: number;
  baseRate: number;
  units: number;
  amenities: string[];
};

export type HotelDef = {
  key: string;
  ownerKey: string;
  name: string;
  slug: string;
  description: string;
  starRating: number;
  address: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  status: "ACTIVE" | "PENDING_REVIEW" | "DRAFT";
  amenities: string[];
  roomTypes: RoomTypeDef[];
  /** false for listings that aren't live yet (no bookings or reviews). */
  generateBookings: boolean;
  demand: {
    baseOccupancy: number;
    /** Jan..Dec multipliers */
    month: number[];
    /** Sun..Sat multipliers */
    weekday: number[];
    /** Jan..Dec price multipliers */
    monthPrice: number[];
    /** Sun..Sat price multipliers */
    weekdayPrice: number[];
    meanStay: number;
    meanLeadDays: number;
    otaShare: number;
    childRate: number;
  };
  reviews: {
    /** chance a checked-out guest leaves a review */
    rate: number;
    /** topics guests talk about at this hotel */
    topics: Topic[];
    /** 0..1: how likely each topic is praised rather than criticised */
    quality: Partial<Record<Topic, number>>;
    /** a recent change, e.g. wifi got worse in the last 90 days */
    drift?: { topic: Topic; sinceDaysAgo: number; quality: number };
    responseRate: number;
  };
};

export const AMENITIES: { name: string; category: string; icon: string }[] = [
  { name: "Free Wi-Fi", category: "general", icon: "wifi" },
  { name: "Restaurant", category: "general", icon: "utensils" },
  { name: "Bar", category: "general", icon: "wine" },
  { name: "24-hour front desk", category: "general", icon: "clock" },
  { name: "Airport shuttle", category: "general", icon: "bus" },
  { name: "Parking", category: "general", icon: "car" },
  { name: "Outdoor pool", category: "wellness", icon: "waves" },
  { name: "Spa", category: "wellness", icon: "flower" },
  { name: "Fitness centre", category: "wellness", icon: "dumbbell" },
  { name: "Hot tub", category: "wellness", icon: "bath" },
  { name: "Ski storage", category: "general", icon: "mountain-snow" },
  { name: "Air conditioning", category: "room", icon: "air-vent" },
  { name: "Minibar", category: "room", icon: "glass-water" },
  { name: "Balcony", category: "room", icon: "door-open" },
  { name: "Ocean view", category: "room", icon: "sunrise" },
  { name: "Kitchenette", category: "room", icon: "cooking-pot" },
  { name: "Work desk", category: "room", icon: "laptop" },
  { name: "Bathtub", category: "room", icon: "bath" },
];

export const OWNERS = [
  { key: "maya", name: "Maya Fernando", email: `maya@${DEMO_DOMAIN}` },
  { key: "kenji", name: "Kenji Watanabe", email: `kenji@${DEMO_DOMAIN}` },
  { key: "lena", name: "Lena Okafor", email: `lena@${DEMO_DOMAIN}` },
];

export const STAFF = [
  { name: "Tom Reyes", email: `tom@${DEMO_DOMAIN}`, hotelKey: "harbourline", role: "MANAGER" as const },
  { name: "Aisha Khan", email: `aisha@${DEMO_DOMAIN}`, hotelKey: "midtown", role: "FRONT_DESK" as const },
];

export const GUEST_USERS = [{ firstName: "Sam", lastName: "Taylor", email: `guest@${DEMO_DOMAIN}`, country: "GB" }];

const flat = (n: number) => Array(n).fill(1);

export const HOTELS: HotelDef[] = [
  {
    key: "harbourline",
    ownerKey: "maya",
    name: "Harbourline Hotel",
    slug: "harbourline-hotel-sydney",
    description: "A modern waterfront hotel a short walk from the ferries and the Opera House.",
    starRating: 4,
    address: "12 Wharf Lane, The Rocks NSW 2000",
    city: "Sydney",
    country: "AU",
    latitude: -33.8587,
    longitude: 151.2087,
    timezone: "Australia/Sydney",
    status: "ACTIVE",
    amenities: ["Free Wi-Fi", "Restaurant", "Bar", "24-hour front desk", "Fitness centre", "Parking"],
    generateBookings: true,
    roomTypes: [
      { name: "Standard Queen", description: "Compact room with a queen bed and city view.", maxGuests: 2, bedConfig: "1 Queen", sizeSqm: 22, baseRate: 189, units: 20, amenities: ["Air conditioning", "Work desk"] },
      { name: "Deluxe King Harbour View", description: "King bed with floor-to-ceiling harbour views.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 30, baseRate: 279, units: 16, amenities: ["Air conditioning", "Minibar", "Work desk", "Bathtub"] },
      { name: "Twin Room", description: "Two single beds, ideal for friends or colleagues.", maxGuests: 2, bedConfig: "2 Single", sizeSqm: 24, baseRate: 199, units: 8, amenities: ["Air conditioning", "Work desk"] },
      { name: "Harbour Suite", description: "Separate lounge, balcony and panoramic views.", maxGuests: 3, bedConfig: "1 King + sofa bed", sizeSqm: 55, baseRate: 489, units: 4, amenities: ["Air conditioning", "Minibar", "Balcony", "Bathtub"] },
    ],
    demand: {
      baseOccupancy: 0.78,
      month: [1.15, 1.05, 1.0, 0.95, 0.88, 0.85, 0.9, 0.9, 0.95, 1.02, 1.08, 1.2],
      weekday: [0.85, 0.92, 0.98, 1.0, 1.02, 1.1, 1.12],
      monthPrice: [1.25, 1.1, 1.05, 1.0, 0.92, 0.9, 0.92, 0.92, 0.97, 1.02, 1.08, 1.3],
      weekdayPrice: [0.95, 0.95, 0.97, 1.0, 1.0, 1.1, 1.12],
      meanStay: 2.6,
      meanLeadDays: 28,
      otaShare: 0.5,
      childRate: 0.08,
    },
    reviews: {
      rate: 0.3,
      topics: ["cleanliness", "staff", "location", "breakfast", "wifi", "noise", "bed", "value", "view", "checkin"],
      quality: { cleanliness: 0.9, staff: 0.88, location: 0.97, breakfast: 0.7, wifi: 0.75, noise: 0.55, bed: 0.85, value: 0.6, view: 0.92, checkin: 0.8 },
      responseRate: 0.45,
    },
  },
  {
    key: "coralbay",
    ownerKey: "maya",
    name: "Coral Bay Resort",
    slug: "coral-bay-resort-bali",
    description: "Beachfront villas and suites with a lagoon pool and spa on Bali's south coast.",
    starRating: 5,
    address: "Jl. Pantai Karang 8, Nusa Dua, Bali 80363",
    city: "Nusa Dua",
    country: "ID",
    latitude: -8.8008,
    longitude: 115.2307,
    timezone: "Asia/Makassar",
    status: "ACTIVE",
    amenities: ["Free Wi-Fi", "Restaurant", "Bar", "Outdoor pool", "Spa", "Airport shuttle", "Fitness centre"],
    generateBookings: true,
    roomTypes: [
      { name: "Garden Room", description: "Ground-floor room opening onto tropical gardens.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 38, baseRate: 210, units: 14, amenities: ["Air conditioning", "Minibar", "Balcony"] },
      { name: "Ocean View Suite", description: "Suite with a private terrace facing the ocean.", maxGuests: 3, bedConfig: "1 King + daybed", sizeSqm: 60, baseRate: 340, units: 12, amenities: ["Air conditioning", "Minibar", "Balcony", "Ocean view", "Bathtub"] },
      { name: "Family Suite", description: "Two bedrooms, sleeps up to five.", maxGuests: 5, bedConfig: "1 King + 2 Single", sizeSqm: 85, baseRate: 420, units: 6, amenities: ["Air conditioning", "Minibar", "Kitchenette", "Balcony"] },
      { name: "Pool Villa", description: "Private villa with its own plunge pool.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 120, baseRate: 690, units: 4, amenities: ["Air conditioning", "Minibar", "Ocean view", "Bathtub"] },
    ],
    demand: {
      baseOccupancy: 0.74,
      month: [1.0, 0.85, 0.88, 0.95, 0.95, 1.05, 1.22, 1.25, 1.05, 0.95, 0.85, 1.15],
      weekday: [0.95, 0.95, 0.95, 0.97, 1.0, 1.08, 1.1],
      monthPrice: [1.1, 0.9, 0.9, 0.95, 0.95, 1.05, 1.3, 1.35, 1.05, 0.95, 0.88, 1.3],
      weekdayPrice: [1, 1, 1, 1, 1, 1.05, 1.05],
      meanStay: 4.5,
      meanLeadDays: 55,
      otaShare: 0.6,
      childRate: 0.3,
    },
    reviews: {
      rate: 0.38,
      topics: ["cleanliness", "staff", "pool", "breakfast", "wifi", "bed", "value", "view", "checkin"],
      quality: { cleanliness: 0.93, staff: 0.95, pool: 0.94, breakfast: 0.85, wifi: 0.55, bed: 0.9, value: 0.62, view: 0.95, checkin: 0.78 },
      responseRate: 0.6,
    },
  },
  {
    key: "kyoto",
    ownerKey: "kenji",
    name: "Old Town Inn",
    slug: "old-town-inn-kyoto",
    description: "A quiet, family-run inn in a restored machiya near Gion.",
    starRating: 3,
    address: "245 Shimogawara-cho, Higashiyama-ku, Kyoto 605-0825",
    city: "Kyoto",
    country: "JP",
    latitude: 35.0003,
    longitude: 135.7788,
    timezone: "Asia/Tokyo",
    status: "ACTIVE",
    amenities: ["Free Wi-Fi", "24-hour front desk"],
    generateBookings: true,
    roomTypes: [
      { name: "Japanese Tatami Room", description: "Traditional room with futons on tatami.", maxGuests: 3, bedConfig: "3 Futon", sizeSqm: 20, baseRate: 165, units: 12, amenities: ["Air conditioning"] },
      { name: "Western Double", description: "Double bed with a small garden view.", maxGuests: 2, bedConfig: "1 Double", sizeSqm: 18, baseRate: 140, units: 8, amenities: ["Air conditioning", "Work desk"] },
      { name: "Garden Suite", description: "Suite with a private cypress bath.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 35, baseRate: 290, units: 4, amenities: ["Air conditioning", "Bathtub"] },
    ],
    demand: {
      baseOccupancy: 0.8,
      month: [0.75, 0.8, 1.1, 1.3, 1.1, 0.9, 0.95, 0.95, 0.95, 1.1, 1.3, 1.0],
      weekday: [0.9, 0.88, 0.92, 0.95, 1.0, 1.12, 1.15],
      monthPrice: [0.85, 0.85, 1.15, 1.45, 1.1, 0.9, 0.95, 0.95, 0.95, 1.1, 1.4, 1.0],
      weekdayPrice: [0.95, 0.95, 0.95, 0.95, 1.0, 1.1, 1.15],
      meanStay: 2.4,
      meanLeadDays: 40,
      otaShare: 0.65,
      childRate: 0.1,
    },
    reviews: {
      rate: 0.33,
      topics: ["cleanliness", "staff", "location", "breakfast", "noise", "bed", "value", "checkin"],
      quality: { cleanliness: 0.96, staff: 0.95, location: 0.93, breakfast: 0.9, noise: 0.85, bed: 0.62, value: 0.85, checkin: 0.9 },
      responseRate: 0.7,
    },
  },
  {
    key: "midtown",
    ownerKey: "lena",
    name: "Midtown Loft Hotel",
    slug: "midtown-loft-hotel-new-york",
    description: "Loft-style rooms in Midtown Manhattan, steps from the subway.",
    starRating: 4,
    address: "318 W 38th St, New York, NY 10018",
    city: "New York",
    country: "US",
    latitude: 40.7549,
    longitude: -73.9924,
    timezone: "America/New_York",
    status: "ACTIVE",
    amenities: ["Free Wi-Fi", "Bar", "24-hour front desk", "Fitness centre"],
    generateBookings: true,
    roomTypes: [
      { name: "City Queen", description: "Efficient room with a queen bed.", maxGuests: 2, bedConfig: "1 Queen", sizeSqm: 18, baseRate: 229, units: 28, amenities: ["Air conditioning", "Work desk"] },
      { name: "Loft King", description: "High ceilings, exposed brick and a king bed.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 26, baseRate: 299, units: 20, amenities: ["Air conditioning", "Work desk", "Minibar"] },
      { name: "Double Double", description: "Two double beds for families or groups.", maxGuests: 4, bedConfig: "2 Double", sizeSqm: 28, baseRate: 319, units: 8, amenities: ["Air conditioning"] },
      { name: "Penthouse Loft", description: "Top-floor loft with skyline terrace.", maxGuests: 3, bedConfig: "1 King + sofa bed", sizeSqm: 52, baseRate: 649, units: 4, amenities: ["Air conditioning", "Minibar", "Balcony", "Bathtub"] },
    ],
    demand: {
      baseOccupancy: 0.82,
      month: [0.78, 0.82, 0.95, 1.0, 1.05, 1.05, 1.0, 0.98, 1.1, 1.12, 1.12, 1.18],
      weekday: [0.85, 1.05, 1.1, 1.1, 1.05, 0.98, 0.95],
      monthPrice: [0.8, 0.82, 0.95, 1.0, 1.05, 1.05, 1.0, 0.95, 1.15, 1.2, 1.2, 1.35],
      weekdayPrice: [0.9, 1.05, 1.1, 1.1, 1.05, 0.98, 0.95],
      meanStay: 2.2,
      meanLeadDays: 20,
      otaShare: 0.55,
      childRate: 0.05,
    },
    reviews: {
      rate: 0.28,
      topics: ["cleanliness", "staff", "location", "wifi", "noise", "bed", "value", "checkin"],
      quality: { cleanliness: 0.85, staff: 0.82, location: 0.97, wifi: 0.85, noise: 0.45, bed: 0.82, value: 0.5, checkin: 0.72 },
      // Story for the AI step: wifi complaints spike after an equipment change ~3 months ago.
      drift: { topic: "wifi", sinceDaysAgo: 90, quality: 0.25 },
      responseRate: 0.35,
    },
  },
  {
    key: "alpine",
    ownerKey: "lena",
    name: "Alpine Lodge",
    slug: "alpine-lodge-queenstown",
    description: "A timber lodge with lake views, a hot tub and ski storage.",
    starRating: 4,
    address: "57 Frankton Road, Queenstown 9300",
    city: "Queenstown",
    country: "NZ",
    latitude: -45.0362,
    longitude: 168.6726,
    timezone: "Pacific/Auckland",
    status: "ACTIVE",
    amenities: ["Free Wi-Fi", "Restaurant", "Bar", "Hot tub", "Ski storage", "Parking"],
    generateBookings: true,
    roomTypes: [
      { name: "Lake View Queen", description: "Queen room overlooking Lake Wakatipu.", maxGuests: 2, bedConfig: "1 Queen", sizeSqm: 24, baseRate: 210, units: 14, amenities: ["Balcony", "Work desk"] },
      { name: "Mountain Twin", description: "Twin room facing the Remarkables.", maxGuests: 2, bedConfig: "2 Single", sizeSqm: 22, baseRate: 190, units: 8, amenities: ["Work desk"] },
      { name: "Lodge Apartment", description: "One-bedroom apartment with kitchenette.", maxGuests: 4, bedConfig: "1 King + sofa bed", sizeSqm: 48, baseRate: 360, units: 6, amenities: ["Kitchenette", "Balcony", "Bathtub"] },
      { name: "Chalet Suite", description: "Fireplace, lake views and a private deck.", maxGuests: 2, bedConfig: "1 King", sizeSqm: 60, baseRate: 520, units: 2, amenities: ["Balcony", "Bathtub"] },
    ],
    demand: {
      baseOccupancy: 0.7,
      month: [1.15, 1.05, 0.9, 0.72, 0.7, 1.05, 1.35, 1.35, 1.1, 0.8, 0.85, 1.1],
      weekday: [0.9, 0.85, 0.88, 0.92, 1.0, 1.18, 1.2],
      monthPrice: [1.15, 1.05, 0.9, 0.8, 0.78, 1.1, 1.45, 1.45, 1.1, 0.85, 0.88, 1.15],
      weekdayPrice: [0.95, 0.95, 0.95, 0.95, 1.0, 1.12, 1.15],
      meanStay: 3.5,
      meanLeadDays: 45,
      otaShare: 0.45,
      childRate: 0.2,
    },
    reviews: {
      rate: 0.35,
      topics: ["cleanliness", "staff", "location", "breakfast", "wifi", "bed", "value", "view", "checkin"],
      quality: { cleanliness: 0.9, staff: 0.92, location: 0.88, breakfast: 0.82, wifi: 0.6, bed: 0.88, value: 0.7, view: 0.97, checkin: 0.85 },
      responseRate: 0.55,
    },
  },
  {
    key: "lisbon",
    ownerKey: "kenji",
    name: "Seaside Guesthouse",
    slug: "seaside-guesthouse-lisbon",
    description: "A small guesthouse by the river in Belém. Awaiting platform approval.",
    starRating: 3,
    address: "Rua da Praia 41, 1400-038 Lisboa",
    city: "Lisbon",
    country: "PT",
    latitude: 38.6979,
    longitude: -9.2063,
    timezone: "Europe/Lisbon",
    status: "PENDING_REVIEW",
    amenities: ["Free Wi-Fi"],
    generateBookings: false,
    roomTypes: [
      { name: "Double Room", description: "Bright double with river glimpses.", maxGuests: 2, bedConfig: "1 Double", sizeSqm: 16, baseRate: 110, units: 8, amenities: ["Air conditioning"] },
      { name: "Family Room", description: "Double plus two singles.", maxGuests: 4, bedConfig: "1 Double + 2 Single", sizeSqm: 26, baseRate: 160, units: 2, amenities: ["Air conditioning"] },
    ],
    demand: { baseOccupancy: 0, month: flat(12), weekday: flat(7), monthPrice: flat(12), weekdayPrice: flat(7), meanStay: 3, meanLeadDays: 30, otaShare: 0.5, childRate: 0 },
    reviews: { rate: 0, topics: [], quality: {}, responseRate: 0 },
  },
];

export const RATE_PLANS = [
  { name: "Flexible", description: "Free cancellation up to 2 days before arrival.", refundable: true, cancellationDays: 2, mealPlan: "ROOM_ONLY" as const, priceModifier: 1, weight: 50 },
  { name: "Non-refundable", description: "Save 10%. No changes or refunds.", refundable: false, cancellationDays: null, mealPlan: "ROOM_ONLY" as const, priceModifier: 0.9, weight: 30 },
  { name: "Bed & Breakfast", description: "Flexible rate with breakfast included.", refundable: true, cancellationDays: 2, mealPlan: "BREAKFAST" as const, priceModifier: 1.12, weight: 20 },
];

export const FIRST_NAMES = [
  "Olivia", "Liam", "Emma", "Noah", "Ava", "Lucas", "Mia", "Leo", "Sofia", "Mateo", "Isla", "Arjun",
  "Chloe", "Ethan", "Hana", "Yuki", "Priya", "Omar", "Zara", "Diego", "Elena", "Hugo", "Ines", "Kai",
  "Lucia", "Marco", "Nina", "Oscar", "Ravi", "Sara", "Tariq", "Uma", "Wei", "Xin", "Yara", "Ana",
  "Ben", "Clara", "Daniel", "Eva", "Felix", "Grace", "Hiro", "Ivy", "Jonas", "Kofi", "Lea", "Max",
];

export const LAST_NAMES = [
  "Smith", "Nguyen", "Garcia", "Müller", "Rossi", "Tanaka", "Kim", "Patel", "Silva", "Martin",
  "Brown", "Wilson", "Lee", "Chen", "Sato", "Kowalski", "Dubois", "Jensen", "Haddad", "Okoro",
  "Santos", "Novak", "Ivanova", "Larsen", "Costa", "Fischer", "Murphy", "Walker", "Singh", "Ali",
];

export const COUNTRIES: [string, number][] = [
  ["US", 18], ["AU", 14], ["GB", 10], ["JP", 8], ["DE", 7], ["CN", 7], ["SG", 5], ["NZ", 5],
  ["FR", 5], ["CA", 5], ["IN", 4], ["KR", 4], ["NL", 3], ["IT", 3], ["ES", 2],
];

export const PHRASES: Record<Topic, { pos: string[]; neg: string[] }> = {
  cleanliness: {
    pos: ["The room was spotless.", "Everything was very clean and well kept.", "Housekeeping did a great job every day."],
    neg: ["The bathroom wasn't properly cleaned when we arrived.", "Found dust under the bed and stains on the carpet.", "Housekeeping skipped our room twice."],
  },
  staff: {
    pos: ["Staff were friendly and went out of their way to help.", "The team at reception gave us great local tips.", "Service was warm and attentive throughout."],
    neg: ["Front desk staff seemed uninterested when we raised an issue.", "Service was slow and a bit rude at times.", "Nobody followed up on our request for extra towels."],
  },
  location: {
    pos: ["The location is perfect, close to everything.", "Great location, easy to walk to the main sights.", "Handy for public transport."],
    neg: ["The location is further out than the photos suggest.", "The area felt a bit sketchy at night."],
  },
  breakfast: {
    pos: ["Breakfast was excellent with lots of choice.", "Loved the fresh breakfast spread.", "Breakfast alone is worth the stay."],
    neg: ["Breakfast was overpriced and the options were limited.", "Breakfast ran out of food by 9am.", "Cold eggs and stale pastries at breakfast."],
  },
  wifi: {
    pos: ["Wi-Fi was fast and reliable.", "Had no trouble working remotely, the internet was quick."],
    neg: ["The Wi-Fi kept dropping out.", "Wi-Fi was painfully slow, couldn't join video calls.", "Internet barely worked in our room."],
  },
  noise: {
    pos: ["The room was quiet and we slept well.", "Surprisingly quiet for such a central spot."],
    neg: ["Very noisy at night from the street.", "Thin walls, we could hear the neighbours.", "Construction noise started early every morning."],
  },
  bed: {
    pos: ["The bed was incredibly comfortable.", "Great pillows and a very comfy bed."],
    neg: ["The mattress was lumpy and uncomfortable.", "The bed was too hard, I woke up with a sore back.", "The futons were thin and hard on the back."],
  },
  value: {
    pos: ["Great value for money.", "Fair price for what you get."],
    neg: ["Overpriced for the size of the room.", "Not worth the price, especially with the extra fees.", "Too expensive for what was offered."],
  },
  pool: {
    pos: ["The pool area was beautiful and never too crowded.", "Spent every afternoon at the lovely pool."],
    neg: ["The pool was crowded and loungers were always taken.", "The pool needed cleaning."],
  },
  checkin: {
    pos: ["Check-in was quick and easy.", "We were allowed an early check-in, which was much appreciated."],
    neg: ["Waited over 40 minutes to check in.", "Our room wasn't ready until well after check-in time.", "Check-in was chaotic and our booking couldn't be found at first."],
  },
  view: {
    pos: ["The view from our room was stunning.", "Woke up to an amazing view every morning."],
    neg: ["We paid for a view but faced a wall.", "The view was blocked by scaffolding."],
  },
};

export const TITLES: Record<1 | 2 | 3 | 4 | 5, string[]> = {
  5: ["Absolutely wonderful stay", "Perfect in every way", "Can't wait to come back", "Exceeded expectations"],
  4: ["Really enjoyed our stay", "Great hotel, minor issues", "Lovely place", "Would stay again"],
  3: ["Decent but not memorable", "Mixed experience", "OK for a short stay", "Some good, some bad"],
  2: ["Disappointing", "Expected more", "Several problems", "Not up to standard"],
  1: ["Terrible experience", "Would not recommend", "Avoid", "Very poor stay"],
};

export const RESPONSES = {
  positive: [
    "Thank you so much for your kind words! We're delighted you enjoyed your stay and hope to welcome you back soon.",
    "Thanks for taking the time to review us. The team will be thrilled to read this!",
  ],
  negative: [
    "We're sorry your stay didn't meet expectations. We've shared your feedback with the team and are looking into the issues you raised.",
    "Thank you for the honest feedback. This isn't the standard we aim for, and we'd welcome the chance to make it right. Please contact us directly.",
  ],
};
