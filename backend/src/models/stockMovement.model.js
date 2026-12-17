import { Schema, model } from "../utils/dynamoModel.js";
import { BUCKETS, MOVE_REASONS } from "../constants.js";
import { newId } from "../utils/ids.js";

// Append-only ledger. Written in the same transaction as every bucket change. Never updated.
const stockMovementSchema = new Schema(
    {
        bundleId: {
            type: String,
            hashKey: true,
        },

        sk: {
            type: String,
            rangeKey: true,
        },

        moveId: {
            type: String,
            default: () => newId("mov"),
        },

        from: {
            type: String,
            enum: BUCKETS,
        },

        to: {
            type: String,
            required: true,
            enum: BUCKETS,
        },

        qty: {
            type: Number,
            required: true,
            min: 1,
        },

        claimId: { type: String },
        needId: { type: String },
        toNeedId: { type: String },

        actorId: {
            type: String,
            required: true,
        },

        reason: {
            type: String,
            required: true,
            enum: Object.values(MOVE_REASONS),
        },

        note: {
            type: String,
            trim: true,
        },
    },
    {
        timestamps: { updatedAt: false },
    }
);

stockMovementSchema.pre("save", function () {
    this.sk = `${this.createdAt}#${this.moveId}`;
});

export const StockMovement = model("StockMovements", stockMovementSchema);