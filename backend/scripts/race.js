// OWNER: GK
// The headline test: N volunteers claim the same bundle at the same moment.
// Expected: total claimed never exceeds stock, losers get 409 STOCK_SHORT / NEED_FULL, GET /integrity is ok.
//
// Usage (local, after db:tables + db:seed and `npm run dev`):
//   node scripts/race.js --bundle <bundleId> --need <needId> --qty 5 --n 20
// Uses x-dev-user headers vol_1..vol_N locally; on AWS pass --token per volunteer instead.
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

const results = await Promise.all(
  Array.from({ length: n }, (_, i) =>
    fetch(`${API}/claims`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-dev-user": `vol_${i + 1}:volunteer` },
      body: JSON.stringify({ bundleId, needId, qty }),
    }).then(async (r) => ({ status: r.status, body: await r.json() })),
  ),
);

const tally = results.reduce((t, r) => ({ ...t, [r.body.code || r.status]: (t[r.body.code || r.status] || 0) + 1 }), {});
const won = results.filter((r) => r.status === 201).length;
console.log("results:", tally);
console.log(`claimed ${won * qty} items in ${won} claims`);

const integrity = await fetch(`${API}/integrity`, { headers: { "x-dev-user": "vol_1:volunteer" } }).then((r) => r.json());
console.log("integrity ok:", integrity.data?.ok, integrity.data?.totals);
process.exit(integrity.data?.ok ? 0 : 1);
