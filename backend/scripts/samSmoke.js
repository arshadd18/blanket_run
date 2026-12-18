// Exercise the SAM build with HTTP API v2 events and disposable DynamoDB Local tables.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CreateTableCommand, DeleteTableCommand } from "@aws-sdk/client-dynamodb";
import { PutCommand } from "@aws-sdk/lib-dynamodb";

Object.assign(process.env, {
    AWS_SAM_LOCAL: "true", AWS_LAMBDA_FUNCTION_NAME: "BlanketApi",
    IS_LOCAL: "false", TABLE_PREFIX: "samtest-" + randomUUID(),
    DDB_ENDPOINT: "http://127.0.0.1:18072", MAIL_TRANSPORT: "log",
    USER_POOL_ID: "", USER_POOL_CLIENT_ID: "", WS_ENDPOINT: "", EXPIRE_FN_ARN: "",
});
const { handler } = await import("../.aws-sam/build/BlanketApi/src/handler.js");
const { ddb } = await import("../.aws-sam/build/BlanketApi/src/utils/ddb.js");
const { Claim, User, Need } = await import("../.aws-sam/build/BlanketApi/src/models/index.js");

async function get(path, actor, expected) {
    const response = await handler({
        version: "2.0", rawPath: path, rawQueryString: "", isBase64Encoded: false,
        headers: actor ? { "x-dev-user": actor } : {},
        requestContext: { http: { method: "GET", path, sourceIp: "127.0.0.1" } },
    }, {});
    assert.equal(response.statusCode, expected, actor || path);
    return JSON.parse(response.body);
}

const tables = [];
try {
    assert.equal((await get("/health", null, 200)).status, "ok");
    for (const [model, Item] of [
        [Claim, { claimId: "c", volunteerId: "v", providerId: "p", shelterId: "s", needId: "n", status: "PICKED_UP" }],
        [User, { userId: "v", lastLat: 23, lastLng: 80, lastSeenAt: new Date().toISOString() }],
        [Need, { needId: "n", lat: 23.1, lng: 80 }],
    ]) {
        const TableName = model.tableName;
        await ddb.send(new CreateTableCommand(model.tableDefinition()));
        tables.push(TableName);
        await ddb.send(new PutCommand({ TableName, Item }));
    }
    const path = "/api/v1/claims/c/track";
    await get(path, null, 401);
    await get(path, "other:shelter", 403);
    await get(path, "s:provider", 403);
    for (const actor of ["s:shelter", "p:provider", "v:volunteer"]) {
        const { data } = await get(path, actor, 200);
        assert.equal(data.live, true);
        assert.equal(data.lat, 23);
    }
    console.log("SAM build passed health and trip access checks with DynamoDB Local.");
} finally {
    await Promise.all(tables.map(TableName => ddb.send(new DeleteTableCommand({ TableName }))));
    ddb.destroy();
}
