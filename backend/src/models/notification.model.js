import { Schema, model } from "../utils/dynamoModel.js";
import { NOTIFICATION_TYPES, LIMITS } from "../constants.js";
import { newId, ttlIn } from "../utils/ids.js";

const notificationSchema = new Schema(
    {
        userId: {
            type: String,
            hashKey: true,
        },

        sk: {
            type: String,
            rangeKey: true,
        },

        notifId: {
            type: String,
            default: () => newId("ntf"),
        },

        type: {
            type: String,
            required: true,
            enum: Object.values(NOTIFICATION_TYPES),
        },

        title: {
            type: String,
            required: true,
            trim: true,
        },

        message: {
            type: String,
            required: true,
            trim: true,
        },

        claimId: { type: String },
        needId: { type: String },
        bundleId: { type: String },

        read: {
            type: Boolean,
            default: false,
        },

        expiresAt: {
            type: Number,
            default: () => ttlIn({ days: LIMITS.NOTIFICATION_TTL_DAYS }),
        },
    },
    {
        timestamps: { updatedAt: false },
        ttl: "expiresAt",
    }
);

notificationSchema.pre("save", function () {
    this.sk = `${this.createdAt}#${this.notifId}`;
});

notificationSchema.statics.findForUser = async function (userId, unreadOnly = false) {
    const query = unreadOnly ? { userId, read: false } : { userId };
    return this.find(query, { sort: "desc", limit: 50 });
};

notificationSchema.statics.markRead = async function (userId, sk) {
    return this.findByIdAndUpdate({ userId, sk }, { read: true });
};

export const Notification = model("Notifications", notificationSchema);
