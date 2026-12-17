// Demo data around Jabalpur. Same people as frontend/src/mocks, so x-dev-user ids match.
// Run after createLocalTables: npm run db:seed   (or: docker compose run --rm api node scripts/seed.js)
import { User, Bundle, Need, StockMovement } from "../src/models/index.js";
import { ddb, TransactWriteCommand } from "../src/utils/ddb.js";

const users = [
    { userId: "prov_1", role: "provider", name: "Napier Town Collection Point", email: "prov1@example.com", lat: 23.1678, lng: 79.9339 },
    { userId: "prov_2", role: "provider", name: "Wright Town Collection Point", email: "prov2@example.com", lat: 23.1716, lng: 79.9217 },
    { userId: "prov_3", role: "provider", name: "Civil Lines Collection Point", email: "prov3@example.com", lat: 23.1636, lng: 79.9461 },
    { userId: "shel_1", role: "shelter", name: "Hope Night Shelter", email: "shel1@example.com", lat: 23.1815, lng: 79.9864 },
    { userId: "shel_2", role: "shelter", name: "St. Mary's Shelter", email: "shel2@example.com", lat: 23.1605, lng: 79.9512 },
    { userId: "shel_3", role: "shelter", name: "Gorakhpur Rain Basera", email: "shel3@example.com", lat: 23.1480, lng: 79.9230 },
    { userId: "vol_1", role: "volunteer", name: "Arjun Rao", email: "vol1@example.com", lastLat: 23.1701, lastLng: 79.9301 },
    { userId: "vol_2", role: "volunteer", name: "Riya Sen", email: "vol2@example.com", lastLat: 23.1752, lastLng: 79.9450 },
    { userId: "vol_3", role: "volunteer", name: "Kabir Das", email: "vol3@example.com", lastLat: 23.1590, lastLng: 79.9380 },
    { userId: "vol_4", role: "volunteer", name: "Meera Iyer", email: "vol4@example.com", homeLat: 23.1800, homeLng: 79.9600 },
];

// vol_5 ... vol_24 exist only for scripts/race.js (no location, so they never get pinged)
for (let i = 5; i <= 24; i++) {
    users.push({ userId: `vol_${i}`, role: "volunteer", name: `Race Volunteer ${i}`, email: `vol${i}@example.com` });
}

const stock = [
    { providerId: "prov_1", itemType: "blanket", category: "adult", qty: 30 },
    { providerId: "prov_1", itemType: "jacket", category: "kids", qty: 25 },
    { providerId: "prov_2", itemType: "blanket", category: "adult", qty: 40 },
    { providerId: "prov_3", itemType: "jacket", category: "adult", qty: 20 },
];

const needs = [
    { shelterId: "shel_1", itemType: "blanket", category: "adult", qtyNeeded: 30, urgency: "URGENT" },
    { shelterId: "shel_2", itemType: "blanket", category: "adult", qtyNeeded: 25, urgency: "HIGH" },
    { shelterId: "shel_2", itemType: "jacket", category: "kids", qtyNeeded: 15, urgency: "LOW" },
    { shelterId: "shel_3", itemType: "jacket", category: "adult", qtyNeeded: 12, urgency: "HIGH" },
];

const pins = Object.fromEntries(users.map((user) => [user.userId, user]));

for (const user of users) {
    if (await User.findById(user.userId)) continue;
    await User.create(user);
}

for (const { providerId, itemType, category, qty } of stock) {
    const { lat, lng } = pins[providerId];
    const bundle = new Bundle({ providerId, itemType, category, total: qty, lat, lng });
    const movement = new StockMovement({ bundleId: bundle.bundleId, to: "available", qty, actorId: providerId, reason: "donation" });

    await ddb.send(new TransactWriteCommand({ TransactItems: [await bundle.toTxPut(), await movement.toTxPut()] }));
}

for (const need of needs) {
    const { lat, lng } = pins[need.shelterId];
    await Need.create({ ...need, lat, lng });
}

console.log(`Seeded ${users.length} users, ${stock.length} bundles, ${needs.length} needs`);
console.log("Try: curl -H 'x-dev-user: vol_1:volunteer' http://localhost:4000/api/v1/board");