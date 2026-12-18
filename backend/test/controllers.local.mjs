import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { CreateTableCommand, DeleteTableCommand } from "@aws-sdk/client-dynamodb";

// Never take the endpoint or table names from the developer's AWS environment.
Object.assign(process.env, {
    IS_LOCAL: "true", ENABLE_WEATHER: "false", DDB_ENDPOINT: "http://127.0.0.1:18072",
    TABLE_PREFIX: "brtest-" + crypto.randomUUID(), MAIL_TRANSPORT: "log",
    WS_ENDPOINT: "", USER_POOL_ID: "", USER_POOL_CLIENT_ID: "",
});
const { app } = await import("../src/app.js");
const { ddb } = await import("../src/utils/ddb.js");
const { allModels, User, Claim, Notification } = await import("../src/models/index.js");
const tables = [];
let server;
const p = "p:provider", v = "v:volunteer", s = "s:shelter";
const point = { lat: 12.97, lng: 77.59 };
before(async () => {
    for (const model of allModels) {
        await ddb.send(new CreateTableCommand(model.tableDefinition()));
        tables.push(model.tableName);
    }
    for (const identity of [p, v, s]) {
        const [userId, role] = identity.split(":");
        await User.create({ userId, role, name: role, email: userId + "@example.test", ...point });
    }
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
});
after(async () => {
    server?.close();
    for (const TableName of tables) await ddb.send(new DeleteTableCommand({ TableName }));
    ddb.destroy();
});
async function api(role, method, path, body, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1" + path, {
        method, headers: { "Content-Type": "application/json", "x-dev-user": role },
        body: JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, status, path + " " + JSON.stringify(json));
    return json.success ? json.data : json;
}

test("Donation, matching, ledger, notifications and trip privacy", async () => {
    assert.equal((await api(v, "GET", "/me")).userId, "v");
    assert.equal((await api(v, "PATCH", "/me", { name: "Sam" })).name, "Sam");
    await api(v, "POST", "/me/location", point);
    const stock = { itemType: "jacket", category: "adult", qty: 20 };
    const { bundleId, available } = await api(p, "POST", "/bundles", stock, 201);
    assert.equal(available, 20);
    assert.equal((await api(p, "GET", "/bundles/mine"))[0].bundleId, bundleId);
    const history = "/bundles/" + bundleId + "/history";
    assert.equal((await api(p, "GET", history)).movements[0].qty, 20);
    await api("other:provider", "GET", history, undefined, 404);
    const { needId, handoffCode } = await api(s, "POST", "/needs", { ...stock, urgency: "HIGH" }, 201);
    assert.match(handoffCode, /^\d{4}$/);
    assert.equal((await api(s, "GET", "/needs/mine"))[0].handoffCode, handoffCode);
    const board = await api(v, "GET", "/board?lat=12.97&lng=77.59");
    assert.equal(board.suggestions[0].maxQty, 20);
    assert.equal(JSON.stringify(board).includes("handoffCode"), false);
    const balance = await api(p, "GET", "/integrity");
    assert.equal(balance.ok, true);
    assert.equal(balance.totals.available, 20);
    const bell = "/notifications?unread=1";
    const [{ notifId }] = await api(v, "GET", bell);
    assert.equal((await api(s, "POST", "/notifications/read", { ids: [notifId] })).marked, 0);
    assert.equal((await api(v, "POST", "/notifications/read", { ids: [notifId] })).marked, 1);
    assert.deepEqual(await api(v, "GET", bell), []);

    // A fixture isolates tracking from the team's unfinished pickup transaction.
    const { claimId } = await Claim.create({ bundleId, needId, volunteerId: "v",
        shelterId: "s", providerId: "p", qty: 10, status: "PICKED_UP" });
    assert.equal((await api(v, "GET", "/claims/mine"))[0].claimId, claimId);
    const trip = "/claims/" + claimId + "/track";
    for (const actor of [p, s, v]) assert.equal((await api(actor, "GET", trip)).live, true);
    await api("other:shelter", "GET", trip, undefined, 403);
    await api("s:provider", "GET", trip, undefined, 403);
});

test("Missing profiles return 404 for both edits and location", async () => {
    await api("missing:volunteer", "PATCH", "/me", { name: "Sam" }, 404);
    await api("missing:volunteer", "POST", "/me/location", point, 404);
});

test("Mark all reaches beyond 50, is repeatable and leaves other inboxes alone", async () => {
    const note = { type: "NEW_PICKUP", title: "Pickup", message: "Ready" };
    for (let i = 0; i < 51; i++) await Notification.create({ userId: "p", ...note });
    await Notification.create({ userId: "s", ...note });
    const path = "/notifications/read";
    const bell = "/notifications?unread=true";
    assert.equal((await api(p, "GET", bell)).length, 50);
    assert.equal((await api(p, "POST", path, { all: true })).marked, 51);
    assert.equal((await api(p, "POST", path, { all: true })).marked, 0);
    assert.equal((await api(s, "GET", bell)).length, 1);
    await api(p, "GET", "/notifications?unread=yes", undefined, 400);
});

test("Pickup alerts are unique per volunteer and need in both creation orders", async () => {
    const { Need } = await import("../src/models/need.model.js");
    const { pingNearbyVolunteers } = await import("../src/services/notify.service.js");
    const stock = { itemType: "blanket", category: "kids", qty: 5 };
    const postNeed = () => api(s, "POST", "/needs", { ...stock, urgency: "HIGH" }, 201);
    const alerts = async (needId, id) =>
        (await Notification.findForUser(id)).filter(row => row.type === "NEW_PICKUP" && row.needId === needId);

    await api(v, "POST", "/me/location", point);
    const first = await postNeed();
    const bundle = await api(p, "POST", "/bundles", stock, 201);
    await api(p, "POST", "/bundles", stock, 201);
    assert.equal((await alerts(first.needId, "v")).length, 1);
    assert.deepEqual((await Need.findById(first.needId)).notifiedVolunteerIds, ["v"]);

    const second = await postNeed();
    assert.equal((await alerts(second.needId, "v")).length, 1);
    await User.create({ userId: "v2", role: "volunteer", name: "Other", email: "v2@example.test", ...point });
    await api("v2:volunteer", "POST", "/me/location", point);
    const ping = () => pingNearbyVolunteers(bundle, { type: "NEW_PICKUP", title: "Pickup", message: "Ready" }, second);
    assert.deepEqual((await Promise.all([ping(), ping()])).flat(), ["v2"]);
    assert.deepEqual(await ping(), []);
    assert.equal((await alerts(second.needId, "v2")).length, 1);
    assert.equal((await alerts(second.needId, "v")).length, 1);
    assert.deepEqual((await Need.findById(second.needId)).notifiedVolunteerIds.sort(), ["v", "v2"]);
});

test("Only pickup participants receive volunteer locations during transit", async t => {
    const volunteer = "vol_1:volunteer";
    for (const identity of [volunteer, "shel_1:shelter", "prov_1:provider"]) {
        const [userId, role] = identity.split(":");
        await User.create({ userId, role, name: role, email: userId + "@example.test", ...point });
    }
    const stock = { itemType: "blanket", category: "adult", qty: 2 };
    const { bundleId } = await api("prov_1:provider", "POST", "/bundles", stock, 201);
    const { needId, handoffCode } = await api("shel_1:shelter", "POST", "/needs", { ...stock, urgency: "HIGH" }, 201);
    const { claimId } = await api(volunteer, "POST", "/claims", { bundleId, needId, qty: 2 }, 201);
    const log = t.mock.method(console, "log");
    const updates = () => log.mock.calls.map(c => c.arguments)
        .filter(([target, data]) => target.startsWith("[ws:local]") && JSON.parse(data).type === "location")
        .map(([target, data]) => [target, JSON.parse(data)]);
    const send = () => api(volunteer, "POST", "/me/location", point);
    await send();
    assert.deepEqual(updates(), []);
    await api(volunteer, "POST", "/claims/" + claimId + "/pickup", { counted: 2 });
    const location = await send();
    const event = { type: "location", claimId, ...point, at: location.at };
    assert.ok(location.at);
    assert.deepEqual(updates(), [["[ws:local] -> shel_1", event], ["[ws:local] -> prov_1", event]]);
    await api(volunteer, "POST", "/claims/" + claimId + "/deliver", { code: handoffCode });
    await send();
    assert.equal(updates().length, 2);
    t.mock.method(Claim, "find", async () => { throw new Error("lookup unavailable"); });
    assert.ok((await send()).at);
});

test("New organizations pin their locations before posting, missed timers release inventory once", async () => {
    const { handler } = await import("../src/functions/expireClaim.js");
    const stock = { itemType: "blanket", category: "adult", qty: 3 };
    for (const [role, path, body] of [["provider", "/bundles", stock], ["shelter", "/needs", { ...stock, urgency: "HIGH" }]]) {
        const userId = "new_" + role;
        const actor = userId + ":" + role;
        await User.create({ userId, role, name: role, email: userId + "@example.test" });
        assert.equal((await api(actor, "POST", path, body, 400)).code, "NO_PIN");
        await api(actor, "PATCH", "/me", point);
        await api(actor, "POST", path, body, 201);
    }
    const provider = "new_provider:provider";
    const [{ bundleId }] = await api(provider, "GET", "/bundles/mine");
    const [{ needId }] = await api("new_shelter:shelter", "GET", "/needs/mine");
    const { claimId } = await api(v, "POST", "/claims", { bundleId, needId, qty: 2 }, 201);
    await Claim.findByIdAndUpdate(claimId, { claimExpiresAt: Date.now() - 1000 });
    await api(v, "POST", "/claims/" + claimId + "/pickup", { counted: 2 }, 409);
    await handler({ sweep: true });
    assert.equal((await Claim.findById(claimId)).status, "EXPIRED");
    await handler({ claimId });
    const [bundle] = await api(provider, "GET", "/bundles/mine");
    assert.equal(bundle.reserved, 0);
    assert.equal(bundle.available, 3);
    assert.equal((await User.findById("v")).activeClaims, 0);
});
