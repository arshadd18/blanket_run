import {
    ddb,
    GetCommand,
    PutCommand,
    UpdateCommand,
    DeleteCommand,
    QueryCommand,
    ScanCommand,
} from "./ddb.js";
import { apiError } from "./apiError.js";
import { TABLE_PREFIX } from "../constants.js";

// A small Mongoose-style layer over DynamoDB: Schema, pre("save"), methods, statics, model().
// Keys and indexes are declared on fields, so the schema also generates the table.

const OPERATORS = { $gt: ">", $gte: ">=", $lt: "<", $lte: "<=", $ne: "<>" };

class Schema {
    constructor(fields, options = {}) {
        this.fields = fields;
        this.options = options;
        this.hooks = { save: [] };
        this.methods = {};
        this.statics = {};

        this.hashKey = Object.keys(fields).find((key) => fields[key].hashKey);
        this.rangeKey = Object.keys(fields).find((key) => fields[key].rangeKey);
        this.indexes = Object.entries(fields)
            .filter(([, field]) => field.index)
            .map(([key, field]) => ({ name: field.index.name, hashKey: key, rangeKey: field.index.rangeKey }));

        const timestamps = options.timestamps;
        this.timestamps = {
            createdAt: !!timestamps,
            updatedAt: !!timestamps && timestamps.updatedAt !== false,
        };

        if (!this.hashKey) throw new Error("Schema needs one field with hashKey: true");
    }

    pre(event, fn) {
        this.hooks[event].push(fn);
        return this;
    }

    attributeType(key) {
        if (key === "createdAt" || key === "updatedAt") return "S";
        return this.fields[key]?.type === Number ? "N" : "S";
    }

    tableDefinition(TableName) {
        const keys = new Set([this.hashKey, this.rangeKey]);
        this.indexes.forEach((index) => keys.add(index.hashKey).add(index.rangeKey));
        keys.delete(undefined);

        const keySchema = (hashKey, rangeKey) => [
            { AttributeName: hashKey, KeyType: "HASH" },
            ...(rangeKey ? [{ AttributeName: rangeKey, KeyType: "RANGE" }] : []),
        ];

        return {
            TableName,
            BillingMode: "PAY_PER_REQUEST",
            AttributeDefinitions: [...keys].map((key) => ({ AttributeName: key, AttributeType: this.attributeType(key) })),
            KeySchema: keySchema(this.hashKey, this.rangeKey),
            ...(this.indexes.length && {
                GlobalSecondaryIndexes: this.indexes.map((index) => ({
                    IndexName: index.name,
                    KeySchema: keySchema(index.hashKey, index.rangeKey),
                    Projection: { ProjectionType: "ALL" },
                })),
            }),
        };
    }
}

const fail = (modelName, key, message) => {
    throw new apiError(400, `${modelName}.${key} ${message}`, "VALIDATION");
};

const model = (modelName, schema) => {
    const TableName = `${TABLE_PREFIX}-${modelName}`;
    const { hashKey, rangeKey } = schema;

    class Model {
        constructor(data = {}, isNew = true) {
            Object.defineProperty(this, "isNew", { value: isNew, writable: true, enumerable: false });
            Object.assign(this, data);

            if (!isNew) return;

            for (const [key, field] of Object.entries(schema.fields)) {
                if (this[key] === undefined && field.default !== undefined) {
                    this[key] = typeof field.default === "function" ? field.default() : structuredClone(field.default);
                }
            }
            const now = new Date().toISOString();
            if (schema.timestamps.createdAt && !this.createdAt) this.createdAt = now;
            if (schema.timestamps.updatedAt && !this.updatedAt) this.updatedAt = now;
        }

        async validate() {
            for (const hook of schema.hooks.save) await hook.call(this);

            for (const [key, field] of Object.entries(schema.fields)) {
                let value = this[key];

                if (typeof value === "string") {
                    if (field.trim) value = value.trim();
                    if (field.lowercase) value = value.toLowerCase();
                    this[key] = value;
                }

                if (value === undefined || value === null || value === "") {
                    if (field.required) fail(modelName, key, "is required");
                    continue;
                }

                if (field.type === Number && !Number.isFinite(value)) fail(modelName, key, "must be a number");
                if (field.type === String && typeof value !== "string") fail(modelName, key, "must be a string");
                if (field.type === Boolean && typeof value !== "boolean") fail(modelName, key, "must be true or false");
                if (field.type === Array && !Array.isArray(value)) fail(modelName, key, "must be a list");
                if (field.enum && !field.enum.includes(value)) fail(modelName, key, `must be one of ${field.enum.join(", ")}`);
                if (field.min !== undefined && value < field.min) fail(modelName, key, `must be at least ${field.min}`);
            }

            if (schema.timestamps.updatedAt && !this.isNew) this.updatedAt = new Date().toISOString();
            return this;
        }

        toObject() {
            return { ...this };
        }

        // For TransactWriteItems: { Put: ... } that fails if the item already exists
        async toTxPut() {
            await this.validate();
            return {
                Put: {
                    TableName,
                    Item: this.toObject(),
                    ConditionExpression: "attribute_not_exists(#pk)",
                    ExpressionAttributeNames: { "#pk": hashKey },
                },
            };
        }

        async save() {
            await this.validate();
            await ddb.send(
                new PutCommand({
                    TableName,
                    Item: this.toObject(),
                    ...(this.isNew && {
                        ConditionExpression: "attribute_not_exists(#pk)",
                        ExpressionAttributeNames: { "#pk": hashKey },
                    }),
                })
            );
            this.isNew = false;
            return this;
        }

        static key(hash, range) {
            if (typeof hash === "object") return hash;
            return rangeKey ? { [hashKey]: hash, [rangeKey]: range } : { [hashKey]: hash };
        }

        static async create(data) {
            return new Model(data).save();
        }

        static async findById(hash, range) {
            const { Item } = await ddb.send(new GetCommand({ TableName, Key: Model.key(hash, range) }));
            return Item ? new Model(Item, false) : null;
        }

        // Bundle.find({ providerId }) picks the table key or the GSI whose hash key is in the query.
        // Other fields become filters. Operators: { available: { $gt: 0 } }
        static async find(query = {}, { sort = "asc", limit } = {}) {
            const names = {};
            const values = {};
            let count = 0;

            const condition = (key, value) => {
                const name = `#f${count}`;
                const placeholder = `:v${count}`;
                count++;
                names[name] = key;
                if (value && typeof value === "object" && !Array.isArray(value)) {
                    const [operator, operand] = Object.entries(value)[0];
                    values[placeholder] = operand;
                    return `${name} ${OPERATORS[operator]} ${placeholder}`;
                }
                values[placeholder] = value;
                return `${name} = ${placeholder}`;
            };

            const target =
                query[hashKey] !== undefined
                    ? { hashKey, rangeKey }
                    : schema.indexes.find((index) => query[index.hashKey] !== undefined);

            const rest = { ...query };
            const params = { TableName };
            let Command = ScanCommand;

            if (target) {
                Command = QueryCommand;
                if (target.name) params.IndexName = target.name;

                const keyParts = [condition(target.hashKey, rest[target.hashKey])];
                delete rest[target.hashKey];
                if (target.rangeKey && rest[target.rangeKey] !== undefined) {
                    keyParts.push(condition(target.rangeKey, rest[target.rangeKey]));
                    delete rest[target.rangeKey];
                }
                params.KeyConditionExpression = keyParts.join(" AND ");
                params.ScanIndexForward = sort !== "desc";
            }

            const filters = Object.entries(rest).map(([key, value]) => condition(key, value));
            if (filters.length) params.FilterExpression = filters.join(" AND ");
            if (count) {
                params.ExpressionAttributeNames = names;
                params.ExpressionAttributeValues = values;
            }

            const items = [];
            let ExclusiveStartKey;
            do {
                if (limit && !params.FilterExpression) params.Limit = limit - items.length;
                const result = await ddb.send(new Command({ ...params, ExclusiveStartKey }));
                items.push(...(result.Items || []));
                ExclusiveStartKey = result.LastEvaluatedKey;
            } while (ExclusiveStartKey && (!limit || items.length < limit));

            return items.slice(0, limit || items.length).map((item) => new Model(item, false));
        }

        static async findOne(query) {
            const [doc] = await Model.find(query);
            return doc || null;
        }

        // Plain SET of the given fields. Anything with a condition belongs in a service transaction.
        static async findByIdAndUpdate(id, fields) {
            const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
            if (schema.timestamps.updatedAt) entries.push(["updatedAt", new Date().toISOString()]);

            const { Attributes } = await ddb.send(
                new UpdateCommand({
                    TableName,
                    Key: Model.key(id),
                    UpdateExpression: "SET " + entries.map((_, i) => `#k${i} = :v${i}`).join(", "),
                    ExpressionAttributeNames: Object.fromEntries(entries.map(([key], i) => [`#k${i}`, key])),
                    ExpressionAttributeValues: Object.fromEntries(entries.map(([, value], i) => [`:v${i}`, value])),
                    ConditionExpression: `attribute_exists(${hashKey})`,
                    ReturnValues: "ALL_NEW",
                })
            );
            return new Model(Attributes, false);
        }

        static async deleteById(hash, range) {
            await ddb.send(new DeleteCommand({ TableName, Key: Model.key(hash, range) }));
        }
    }

    Object.defineProperty(Model, "name", { value: modelName });
    Model.modelName = modelName;
    Model.tableName = TableName;
    Model.schema = schema;
    Model.ttl = schema.options.ttl;
    Model.tableDefinition = () => schema.tableDefinition(TableName);

    Object.assign(Model.prototype, schema.methods);
    for (const [name, fn] of Object.entries(schema.statics)) Model[name] = fn.bind(Model);

    return Model;
};

export { Schema, model };
