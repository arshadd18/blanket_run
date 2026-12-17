import { Schema, model } from "../utils/dynamoModel.js";
import { ITEM_TYPES, CATEGORIES, URGENCY, NEED_STATUS } from "../constants.js";
import { newId, handoffCode } from "../utils/ids.js";

// qtyOpen = qtyNeeded - qtyCommitted - qtyDelivered, kept in sync so a
// transaction condition can say "qtyOpen >= :q"
const needSchema = new Schema(
    {
        needId: {
            type: String,
            hashKey: true,
            default: () => newId("ned"),
        },

        shelterId: {
            type: String,
            required: true,
            index: { name: "byShelter", rangeKey: "createdAt" },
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

        qtyNeeded: {
            type: Number,
            required: true,
            min: 0,
        },

        qtyCommitted: { type: Number, default: 0, min: 0 },
        qtyDelivered: { type: Number, default: 0, min: 0 },
        qtyOpen: { type: Number, default: 0, min: 0 },

        urgency: {
            type: String,
            enum: Object.values(URGENCY),
            default: URGENCY.LOW,
        },

        status: {
            type: String,
            enum: Object.values(NEED_STATUS),
            default: NEED_STATUS.OPEN,
            index: { name: "byStatus", rangeKey: "createdAt" },
        },

        handoffCode: {
            type: String,
            default: handoffCode,
        },

        codeAttempts: {
            type: Number,
            default: 0,
        },

        notifiedVolunteerIds: {
            type: Array,
            default: [],
        },

        lat: {
            type: Number,
            required: true,
        },

        lng: {
            type: Number,
            required: true,
        },

        version: {
            type: Number,
            default: 1,
        },
    },
    {
        timestamps: true,
    }
);

needSchema.pre("save", function () {
    this.itemKey = `${this.itemType}#${this.category}`;
    this.qtyOpen = Math.max(0, this.qtyNeeded - this.qtyCommitted - this.qtyDelivered);
    this.status = this.computeStatus();
});

needSchema.methods.computeStatus = function () {
    if (this.status === NEED_STATUS.CANCELLED) return NEED_STATUS.CANCELLED;
    if (this.qtyDelivered >= this.qtyNeeded) return NEED_STATUS.FULFILLED;
    if (this.qtyOpen <= 0) return NEED_STATUS.COVERED;
    return NEED_STATUS.OPEN;
};

// What everyone except the owning shelter sees
needSchema.methods.toPublic = function () {
    // eslint-disable-next-line no-unused-vars
    const { handoffCode, codeAttempts, notifiedVolunteerIds, ...rest } = this.toObject();
    return rest;
};

needSchema.statics.findOpen = async function () {
    return this.find({ status: NEED_STATUS.OPEN });
};

needSchema.statics.findOpenByItem = async function (itemKey) {
    return this.find({ itemKey, status: NEED_STATUS.OPEN });
};

export const Need = model("Needs", needSchema);
