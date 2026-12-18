import { test } from "node:test";
import assert from "node:assert/strict";
import { tonightLow } from "../src/services/weather.service.js";

test("Local overnight window, concurrent lookups, hourly expiry and outage recovery", async t => {
    const point = { lat: 12.97, lng: 77.59 };
    const now = Date.parse("2026-12-18T10:00Z");
    const request = t.mock.method(globalThis, "fetch", async () => ({
        ok: true, json: async () => ({
            utc_offset_seconds: 19800,
            hourly: {
                time: ["2026-12-18T05:00", "2026-12-18T18:00", "2026-12-19T05:00", "2026-12-19T06:00"],
                temperature_2m: [1, 12, 7, 3],
            },
        }),
    }));
    assert.deepEqual(await Promise.all([tonightLow(point, now), tonightLow(point, now)]), [7, 7]);
    assert.equal(await tonightLow(point, now + 3599999), 7);
    assert.equal(request.mock.callCount(), 1);
    request.mock.mockImplementationOnce(async () => { throw new Error("timeout"); });
    assert.equal(await tonightLow(point, now + 3600000), null);
    assert.equal(await tonightLow(point, now + 3600001), 7);
    assert.equal(request.mock.callCount(), 3);
});
