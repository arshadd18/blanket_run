import { Schema, model } from "../utils/dynamoModel.js";
import { ITEM_TYPES, CATEGORIES, BUCKETS } from "../constants.js";
import { newId } from "../utils/ids.js";

// total = available + reserved + inTransit + delivered + adjusted
// Buckets change only inside stock.service.js transactions.
const bundleSchema = new Schema(
    {
        bundleId: {
            type: String,
            hashKey: true,
            default: () => newId("bdl"),
        },

        providerId: {
            type: String,
            required: true,
            index: { name: "byProvider", rangeKey: "createdAt" },
        },

        itemType: {
            type: String,
            required: true,
            enum: ITEM_TYPES,
        },

        category: {
            type: String,
            required: true,
            enum: CATEGORIES,
        },

        itemKey: {
            type: String,
            index: { name: "byItem", rangeKey: "createdAt" },
        },

        total: {
            type: Number,
            required: true,
            min: 1,
        },

        available: { type: Number, default: 0, min: 0 },
        reserved: { type: Number, default: 0, min: 0 },
        inTransit: { type: Number, default: 0, min: 0 },
        delivered: { type: Number, default: 0, min: 0 },
        adjusted: { type: Number, default: 0, min: 0 },

        lat: {
            type: Number,
            required: true,
        },

        lng: {
            type: Number,
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

bundleSchema.pre("save", function () {
    this.itemKey = `${this.itemType}#${this.category}`;
    if (this.isNew) this.available = this.total;
});

bundleSchema.methods.bucketSum = function () {
    return BUCKETS.reduce((sum, bucket) => sum + (this[bucket] || 0), 0);
};

bundleSchema.methods.isBalanced = function () {
    return this.bucketSum() === this.total && BUCKETS.every((bucket) => (this[bucket] || 0) >= 0);
};

bundleSchema.statics.findAvailable = async function (itemKey) {
    return this.find({ itemKey, available: { $gt: 0 } });
};

export const Bundle = model("Bundles", bundleSchema);
