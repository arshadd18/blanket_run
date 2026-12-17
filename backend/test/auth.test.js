import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGroups } from "../src/middlewares/auth.middleware.js";
import { schemas } from "../src/validators/index.js";

test("parses cognito:groups the way HTTP API sends it", () => {
    assert.deepEqual(parseGroups("[volunteer]"), ["volunteer"]);
    assert.deepEqual(parseGroups("[provider shelter]"), ["provider", "shelter"]);
    assert.deepEqual(parseGroups(["shelter"]), ["shelter"]);
    assert.deepEqual(parseGroups(undefined), []);
});

test("validators reject bad input", () => {
    assert.equal(schemas.createClaim.safeParse({ bundleId: "b", needId: "n", qty: 0 }).success, false);
    assert.equal(schemas.createClaim.safeParse({ bundleId: "b", needId: "n", qty: 3 }).success, true);
    assert.equal(schemas.deliver.safeParse({ code: "12a4" }).success, false);
    assert.equal(schemas.resolve.safeParse({ choice: "reroute" }).success, false);
    assert.equal(schemas.createNeed.safeParse({ itemType: "sock", category: "adult", qty: 2, urgency: "LOW" }).success, false);
});
