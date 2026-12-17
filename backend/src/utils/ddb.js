import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { REGION, DDB_ENDPOINT, IS_LOCAL } from "../constants.js";

const client = new DynamoDBClient({
    region: REGION,
    ...(DDB_ENDPOINT && { endpoint: DDB_ENDPOINT }),
    ...(IS_LOCAL && DDB_ENDPOINT && { credentials: { accessKeyId: "local", secretAccessKey: "local" } }),
});

const ddb = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
});

// Which item of a TransactWrite failed, e.g. ["ConditionalCheckFailed", "None", "None"]
const cancellationCodes = (error) => (error?.CancellationReasons || []).map((reason) => reason.Code || "None");

const isTxCancelled = (error) => error?.name === "TransactionCanceledException";

export { ddb, cancellationCodes, isTxCancelled };

export {
    GetCommand,
    PutCommand,
    UpdateCommand,
    DeleteCommand,
    QueryCommand,
    ScanCommand,
    TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";
