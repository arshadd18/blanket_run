import { Schema, model } from "../utils/dynamoModel.js";
import { CLAIM_STATUS, ACTIVE_CLAIM_STATUSES } from "../constants.js";
import { newId } from "../utils/ids.js";

// One trip: one bundle -> one need, carried by one volunteer.
// A reroute or a return creates a child claim with parentClaimId.
const claimSchema = new Schema(
    {
        claimId: {
            type: String,
            hashKey: true,
            default: () => newId("clm"),
        },

        bundleId: {
            type: String,
            required: true,
            index: { name: "byBundle", rangeKey: "createdAt" },
        },

        needId: {
            type: String,
            required: true,
            index: { name: "byNeed", rangeKey: "createdAt" },
        },

        volunteerId: {
            type: String,
            required: true,
            index: { name: "byVolunteer", rangeKey: "createdAt" },
        },

        providerId: {
            type: String,
            required: true,
        },

        shelterId: {
            type: String,
            required: true,
        },

        qty: {
            type: Number,
            required: true,
            min: 0,
        },

        status: {
            type: String,
            enum: Object.values(CLAIM_STATUS),
            default: CLAIM_STATUS.CLAIMED,
            index: { name: "byStatus", rangeKey: "claimExpiresAt" },
        },

        claimExpiresAt: { type: Number },
        scheduleName: { type: String },
        pickedUpAt: { type: String },
        deliveredAt: { type: String },
        parentClaimId: { type: String },

        pendingChange: {
            type: Object,
        },
    },
    {
        timestamps: true,
    }
);

claimSchema.methods.isActive = function () {
    return ACTIVE_CLAIM_STATUSES.includes(this.status);
};

claimSchema.methods.involves = function (userId) {
    return [this.volunteerId, this.shelterId, this.providerId].includes(userId);
};

claimSchema.statics.findStale = async function (now = Date.now()) {
    return this.find({ status: CLAIM_STATUS.CLAIMED, claimExpiresAt: { $lt: now } });
};

export const Claim = model("Claims", claimSchema);
