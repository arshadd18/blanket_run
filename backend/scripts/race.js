// OWNER: GK
// The headline test: N volunteers claim the same bundle at the same moment.
// Expected: exactly floor(free / qty) claims win, losers get 409 STOCK_SHORT / NEED_FULL (BUSY means retry),
// nothing is oversold, and GET /integrity is ok. Exits 1 on any of these failing.
//
// Usage (local, after db:tables + db:seed and `npm run dev`):
//   node scripts/race.js --bundle <bundleId> --need <needId> --qty 5 --n 20
// Uses x-dev-user headers vol_5..vol_24 locally (created by the seed). Max --n 20.
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > -1 ? process.argv[i + 1] : d;
};
const API = arg("api", "http://localhost:4000/api/v1");
const bundleId = arg("bundle");
const needId = arg("need");
const qty = Number(arg("qty", 5));
const n = Number(arg("n", 20));
if (!bundleId || !needId) {
  console.error("Need --bundle and --need");
  process.exit(1);
}

const headers = (user) => ({ "content-type": "application/json", "x-dev-user": user });
const board = () => fetch(`${API}/board`, { headers: headers("vol_1:volunteer") }).then((r) => r.json()).then((r) => r.data);

// What the race starts with
const before = await board();
const available = before.bundles.find((b) => b.bundleId === bundleId)?.available ?? 0;
const room = before.needs.find((nd) => nd.needId === needId)?.qtyOpen ?? 0;
const expected = Math.min(n, Math.floor(Math.min(available, room) / qty));
console.log(`start: ${available} on the shelf, need has room for ${room}. Expect ${expected} of ${n} claims to win`);

const results = await Promise.all(
  Array.from({ length: n }, (_, i) =>
    fetch(`${API}/claims`, {
      method: "POST",
      headers: headers(`vol_${i + 5}:volunteer`),
      body: JSON.stringify({ bundleId, needId, qty }),
    }).then(async (r) => ({ status: r.status, body: await r.json() })),
  ),
);

const tally = results.reduce((t, r) => ({ ...t, [r.body.code || r.status]: (t[r.body.code || r.status] || 0) + 1 }), {});
const won = results.filter((r) => r.status === 201).length;
const busy = tally.BUSY || 0;
const unexpected = results.filter((r) => r.status !== 201 && !["STOCK_SHORT", "NEED_FULL", "BUSY"].includes(r.body.code));
console.log("results:", tally);
console.log(`claimed ${won * qty} items in ${won} claims`);

const after = await board();
const leftAfter = after.bundles.find((b) => b.bundleId === bundleId)?.available ?? 0;
const integrity = await fetch(`${API}/integrity`, { headers: headers("vol_1:volunteer") }).then((r) => r.json());
console.log("integrity ok:", integrity.data?.ok, "mismatches:", integrity.data?.mismatches?.length ?? 0, integrity.data?.totals);

// Fail on anything wrong, not only on the integrity check
const problems = [];
if (won * qty > available) problems.push(`oversold: ${won * qty} claimed, only ${available} were free`);
if (leftAfter !== available - won * qty) problems.push(`shelf shows ${leftAfter}, expected ${available - won * qty}`);
if (won !== expected && busy === 0) problems.push(`${won} claims won, expected ${expected}`);
if (won !== expected && busy > 0) console.log(`note: ${busy} claims got BUSY (retry later), so ${expected - won} fewer won. Nothing oversold.`);
if (unexpected.length) problems.push(`unexpected errors: ${unexpected.map((r) => r.body.code || r.status).join(", ")}`);
if (!integrity.data?.ok || integrity.data?.mismatches?.length) problems.push("integrity check failed");

console.log(problems.length ? `FAIL\n- ${problems.join("\n- ")}` : "PASS");
process.exit(problems.length ? 1 : 0);
