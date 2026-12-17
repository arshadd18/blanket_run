import { test } from "node:test";
import assert from "node:assert/strict";
import { ddb } from "../src/utils/ddb.js";
import { allModels, Bundle, Need, Claim, StockMovement, Notification, User } from "../src/models/index.js";

const capture = async (fn) => {
    const calls = [];
    const original = ddb.send;
    ddb.send = async (command) => {
        calls.push(command.input);
        return { Items: [], Item: undefined, Attributes: {} };
    };
    try {
        await fn();
    } finally {
        ddb.send = original;
    }
    return calls;
};

test("bundle: pre save sets itemKey and available, buckets balance", async () => {
    const bundle = new Bundle({ providerId: "p1", itemType: "blanket", category: "adult", total: 30, lat: 1, lng: 2 });
    await bundle.validate();

    assert.match(bundle.bundleId, /^bdl_/);
    assert.equal(bundle.itemKey, "blanket#adult");
    assert.equal(bundle.available, 30);
    assert.ok(bundle.isBalanced());

    bundle.reserved = 1;
    assert.ok(!bundle.isBalanced());
});

test("bundle: validation errors are 400s", async () => {
    const bad = new Bundle({ providerId: "p1", itemType: "sock", category: "adult", total: 3, lat: 1, lng: 2 });
    await assert.rejects(bad.validate(), { statusCode: 400, code: "VALIDATION" });

    const missing = new Bundle({ itemType: "blanket", category: "adult", total: 3, lat: 1, lng: 2 });
    await assert.rejects(missing.validate(), /providerId is required/);
});

test("need: qtyOpen, status and hidden handoff code", async () => {
    const need = new Need({ shelterId: "s1", itemType: "jacket", category: "kids", qtyNeeded: 20, urgency: "URGENT", lat: 1, lng: 2 });
    await need.validate();

    assert.equal(need.qtyOpen, 20);
    assert.equal(need.status, "OPEN");
    assert.match(need.handoffCode, /^\d{4}$/);
    assert.equal(need.toPublic().handoffCode, undefined);

    need.qtyCommitted = 20;
    await need.validate();
    assert.equal(need.status, "COVERED");

    need.qtyCommitted = 0;
    need.qtyDelivered = 20;
    await need.validate();
    assert.equal(need.status, "FULFILLED");
});

test("ledger and notification sort keys start with the time", async () => {
    const movement = new StockMovement({ bundleId: "b1", to: "available", qty: 3, actorId: "p1", reason: "donation" });
    await movement.validate();
    assert.ok(movement.sk.startsWith(movement.createdAt + "#"));
    assert.equal(movement.updatedAt, undefined);

    const notification = new Notification({ userId: "u1", type: "NEW_PICKUP", title: "t", message: "m" });
    await notification.validate();
    assert.ok(notification.sk.startsWith(notification.createdAt + "#"));
    assert.ok(notification.expiresAt > Date.now() / 1000);
});

test("toTxPut refuses to overwrite an existing item", async () => {
    const claim = new Claim({ bundleId: "b1", needId: "n1", volunteerId: "v1", providerId: "p1", shelterId: "s1", qty: 5 });
    const { Put } = await claim.toTxPut();

    assert.equal(Put.TableName, "br-dev-Claims");
    assert.equal(Put.ConditionExpression, "attribute_not_exists(#pk)");
    assert.equal(Put.ExpressionAttributeNames["#pk"], "claimId");
    assert.equal(Put.Item.status, "CLAIMED");
});

test("find picks the right index and builds filters", async () => {
    const calls = await capture(async () => {
        await Bundle.find({ providerId: "p1" }, { sort: "desc" });
        await Bundle.findAvailable("blanket#adult");
        await Claim.findStale(1000);
        await User.find({ role: "volunteer" });
        await Bundle.find();
    });

    assert.equal(calls[0].IndexName, "byProvider");
    assert.equal(calls[0].ScanIndexForward, false);

    assert.equal(calls[1].IndexName, "byItem");
    assert.equal(calls[1].FilterExpression, "#f1 > :v1");

    assert.equal(calls[2].IndexName, "byStatus");
    assert.equal(calls[2].KeyConditionExpression, "#f0 = :v0 AND #f1 < :v1");

    assert.equal(calls[3].IndexName, "byRole");
    assert.equal(calls[4].KeyConditionExpression, undefined, "no key = scan");
});

test("every model produces a valid table definition", () => {
    assert.equal(allModels.length, 7);

    for (const Model of allModels) {
        const table = Model.tableDefinition();
        const defined = new Set(table.AttributeDefinitions.map((attribute) => attribute.AttributeName));
        const used = [...table.KeySchema, ...(table.GlobalSecondaryIndexes || []).flatMap((index) => index.KeySchema)].map(
            (key) => key.AttributeName
        );

        for (const name of used) assert.ok(defined.has(name), `${Model.modelName}: ${name} defined`);
        assert.equal(defined.size, new Set(used).size, `${Model.modelName}: no unused definitions`);
    }

    const claims = Claim.tableDefinition();
    const expiry = claims.AttributeDefinitions.find((attribute) => attribute.AttributeName === "claimExpiresAt");
    assert.equal(expiry.AttributeType, "N");
});
