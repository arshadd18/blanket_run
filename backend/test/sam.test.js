import { test } from "node:test";
import assert from "node:assert/strict";
import { GeoRoutesClient } from "@aws-sdk/client-geo-routes";

test("SAM Local always estimates routes without contacting Amazon Location", async t => {
    Object.assign(process.env, {
        AWS_SAM_LOCAL: "true", AWS_LAMBDA_FUNCTION_NAME: "BlanketApi", ENABLE_ROAD_ROUTES: "true",
    });
    const calls = t.mock.method(GeoRoutesClient.prototype, "send", async () => ({}));
    const { roadRoute, roadKm } = await import("../src/utils/geo.js");
    const from = { lat: 23, lng: 80 }, to = { lat: 23.1, lng: 80 };
    assert.equal((await roadRoute(from, to)).km, roadKm(from, to));
    assert.equal(calls.mock.callCount(), 0);
});
