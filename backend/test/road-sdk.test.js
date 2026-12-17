import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";

test("Lambda routing uses signed SDK requests without an API key", async t => {
    let observed;
    const server = createServer(async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        observed = { path: req.url, auth: req.headers.authorization, body: JSON.parse(body) };
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ Routes: [{ Summary: { Distance: 3720, Duration: 660 } }] }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
        server.close();
        server.closeAllConnections();
    });

    // Node's test runner isolates this file. Use synthetic credentials and a loopback endpoint.
    Object.assign(process.env, {
        AWS_LAMBDA_FUNCTION_NAME: "local-test",
        AWS_REGION: "ap-south-1",
        AWS_ACCESS_KEY_ID: "local",
        AWS_SECRET_ACCESS_KEY: "local",
        AWS_ENDPOINT_URL: "http://127.0.0.1:" + server.address().port,
        AWS_IGNORE_CONFIGURED_ENDPOINT_URLS: "false",
    });
    delete process.env.AWS_SESSION_TOKEN;
    delete process.env.AWS_PROFILE;
    delete process.env.AWS_ENDPOINT_URL_GEO_ROUTES;
    delete process.env.ENABLE_ROAD_ROUTES;
    const { roadRoute } = await import("../src/utils/geo.js");
    const route = await roadRoute({ lat: 12, lng: 77 }, { lat: 13, lng: 78 });
    assert.equal(observed.path, "/v2/routes");
    assert.match(observed.auth, /^AWS4-HMAC-SHA256 Credential=local\//);
    assert.deepEqual(observed.body.Origin, [77, 12]);
    assert.deepEqual(observed.body.Destination, [78, 13]);
    assert.equal(observed.body.Key, undefined);
    assert.deepEqual(route, { km: 3.72, minutes: 11 });
});
