import { test, mock } from "node:test";
import assert from "node:assert/strict";

process.env.IS_LOCAL = "false";
process.env.USER_POOL_ID = "ap-south-1_Example123";
process.env.USER_POOL_CLIENT_ID = "example";
const { handler } = await import("../src/handler.js");
const { ddb } = await import("../src/utils/ddb.js");

async function invoke(path, claims, body) {
    const method = body ? "POST" : "GET";
    const res = await handler({
        version: "2.0", rawPath: path, rawQueryString: "",
        headers: { "content-type": "application/json", "x-dev-user": "fake:provider" },
        requestContext: {
            http: { method, path, sourceIp: "127.0.0.1" },
            authorizer: claims ? { jwt: { claims } } : undefined,
        },
        body: JSON.stringify(body), isBase64Encoded: false,
    }, {});
    return [res.statusCode, JSON.parse(res.body)];
}

test("Lambda health works and dev headers alone cannot authenticate", async () => {
    assert.deepEqual(await invoke("/health"), [200, { status: "ok" }]);
    assert.equal((await invoke("/api/v1/me"))[0], 401);
});

test("API Gateway identity determines the DynamoDB profile key", async t => {
    const db = t.mock.method(ddb, "send", async command => ({ Item: command.input.Key }));
    const [status, json] = await invoke("/api/v1/me", { sub: "real", "cognito:groups": "[volunteer]" });
    assert.equal(status, 200);
    assert.equal(json.data.userId, "real");
    assert.equal(db.mock.callCount(), 1);
});

test("Cognito groups control access, including when the body is invalid", async () => {
    const post = groups => invoke("/api/v1/bundles", { sub: "u", "cognito:groups": groups }, { qty: 0 });
    assert.equal((await post("[volunteer]"))[0], 403);
    assert.equal((await post("[provider]"))[0], 400);
});
