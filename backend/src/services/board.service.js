import { URGENCY_RANK, ROLES, NEED_STATUS } from "../constants.js";
import { roadKm, etaMin, hasPoint } from "../utils/geo.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";

// Match: same itemKey, bundle has stock, need has room.
// Rank: urgency -> oldest need -> donor-to-shelter km + volunteer-to-donor km.
// Amount: min(bundle.available, need.qtyOpen)
const buildSuggestions = (needs, bundles, volunteerAt) => {
    const bundlesByItem = new Map();
    for (const bundle of bundles) {
        if (bundle.available <= 0) continue;
        if (!bundlesByItem.has(bundle.itemKey)) bundlesByItem.set(bundle.itemKey, []);
        bundlesByItem.get(bundle.itemKey).push(bundle);
    }

    const suggestions = [];
    for (const need of needs) {
        if (need.status !== NEED_STATUS.OPEN || need.qtyOpen <= 0) continue;

        for (const bundle of bundlesByItem.get(need.itemKey) || []) {
            const tripKm = roadKm(bundle, need);
            const toDonorKm = hasPoint(volunteerAt) ? roadKm(volunteerAt, bundle) : null;

            suggestions.push({
                bundle,
                need: need.toPublic(),
                maxQty: Math.min(bundle.available, need.qtyOpen),
                tripKm: +tripKm.toFixed(1),
                toDonorKm: toDonorKm === null ? null : +toDonorKm.toFixed(1),
                etaMin: etaMin(hasPoint(volunteerAt) ? volunteerAt : bundle, need),
            });
        }
    }

    suggestions.sort(
        (a, b) =>
            URGENCY_RANK[a.need.urgency] - URGENCY_RANK[b.need.urgency] ||
            a.need.createdAt.localeCompare(b.need.createdAt) ||
            a.tripKm + (a.toDonorKm ?? 0) - (b.tripKm + (b.toDonorKm ?? 0))
    );
    return suggestions;
};

const buildBoard = async (user, at = {}) => {
    const needs = await Need.findOpen();
    const itemKeys = [...new Set(needs.map((need) => need.itemKey))];
    const bundles = (await Promise.all(itemKeys.map((itemKey) => Bundle.findAvailable(itemKey)))).flat();

    return {
        needs: needs.map((need) => need.toPublic()),
        bundles,
        suggestions: user.role === ROLES.VOLUNTEER ? buildSuggestions(needs, bundles, hasPoint(at) ? at : null) : [],
    };
};

const checkIntegrity = async () => {
    const bundles = await Bundle.find();

    const broken = bundles
        .filter((bundle) => !bundle.isBalanced())
        .map((bundle) => ({ bundleId: bundle.bundleId, total: bundle.total, sum: bundle.bucketSum() }));

    const totals = { total: 0, available: 0, reserved: 0, inTransit: 0, delivered: 0, adjusted: 0 };
    for (const bundle of bundles) {
        for (const key of Object.keys(totals)) totals[key] += bundle[key] || 0;
    }

    if (broken.length) console.error("[integrity] broken bundles", broken);
    return { ok: broken.length === 0, bundles: bundles.length, broken, totals };
};

export { buildSuggestions, buildBoard, checkIntegrity };
