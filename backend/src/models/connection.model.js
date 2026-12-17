import { Schema, model } from "../utils/dynamoModel.js";
import { ROLES, LIMITS } from "../constants.js";
import { ttlIn } from "../utils/ids.js";

// One row per open WebSocket. TTL cleans up sockets that never sent $disconnect.
const connectionSchema = new Schema(
    {
        connectionId: {
            type: String,
            hashKey: true,
        },

        userId: {
            type: String,
            required: true,
            index: { name: "byUser" },
        },

        role: {
            type: String,
            enum: Object.values(ROLES),
        },

        expiresAt: {
            type: Number,
            default: () => ttlIn({ hours: LIMITS.CONNECTION_TTL_HOURS }),
        },
    },
    {
        timestamps: { updatedAt: false },
        ttl: "expiresAt",
    }
);

connectionSchema.statics.isOnline = async function (userId) {
    return (await this.find({ userId })).length > 0;
};

connectionSchema.statics.findAll = async function () {
    return this.find({});
};

export const Connection = model("Connections", connectionSchema);
