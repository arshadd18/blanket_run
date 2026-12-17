import { z } from "zod";
import { ITEM_TYPES, CATEGORIES, URGENCY } from "../constants.js";

const qty = z.number().int().positive().max(10_000);
const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
const itemType = z.enum(ITEM_TYPES);
const category = z.enum(CATEGORIES);
const urgency = z.enum(Object.values(URGENCY));

const schemas = {
    updateMe: z
        .object({ name: z.string().min(1).max(80), phone: z.string().max(20), lat, lng, homeLat: lat, homeLng: lng })
        .partial()
        .strict(),

    location: z.object({ lat, lng }).strict(),

    boardQuery: z.object({ lat: z.coerce.number().optional(), lng: z.coerce.number().optional() }),

    createBundle: z.object({ itemType, category, qty }).strict(),

    adjustBundle: z.object({ qty, reason: z.string().min(3).max(200) }).strict(),

    createNeed: z.object({ itemType, category, qty, urgency }).strict(),

    updateNeed: z
        .object({ qty: z.number().int().min(0).max(10_000), urgency })
        .partial()
        .strict()
        .refine((body) => Object.keys(body).length > 0, "Nothing to update"),

    createClaim: z.object({ bundleId: z.string().min(1), needId: z.string().min(1), qty }).strict(),

    pickup: z.object({ counted: z.number().int().min(0) }).strict(),

    deliver: z.object({ code: z.string().regex(/^\d{4}$/, "Code is 4 digits") }).strict(),

    resolve: z
        .object({ choice: z.enum(["reroute", "return"]), targetNeedId: z.string().optional() })
        .strict()
        .refine((body) => body.choice !== "reroute" || !!body.targetNeedId, "targetNeedId is required to reroute"),

    markRead: z.union([
        z.object({ sks: z.array(z.string()).min(1) }).strict(),
        z.object({ all: z.literal(true) }).strict(),
    ]),
};

export { schemas };
