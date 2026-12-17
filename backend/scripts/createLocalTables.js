// Creates every table in DynamoDB Local. Safe to re-run. --reset drops and recreates.
import { DynamoDBClient, CreateTableCommand, DeleteTableCommand, ListTablesCommand } from "@aws-sdk/client-dynamodb";
import { allModels } from "../src/models/index.js";
import { REGION } from "../src/constants.js";

const endpoint = process.env.DDB_ENDPOINT || "http://localhost:8000";
const db = new DynamoDBClient({ region: REGION, endpoint, credentials: { accessKeyId: "local", secretAccessKey: "local" } });
const reset = process.argv.includes("--reset");

const { TableNames = [] } = await db.send(new ListTablesCommand({}));

for (const Model of allModels) {
    const exists = TableNames.includes(Model.tableName);

    if (exists && !reset) {
        console.log(`skip   ${Model.tableName}`);
        continue;
    }
    if (exists) await db.send(new DeleteTableCommand({ TableName: Model.tableName }));

    await db.send(new CreateTableCommand(Model.tableDefinition()));
    console.log(`create ${Model.tableName}`);
}

console.log(`Done. DynamoDB Local at ${endpoint}`);
