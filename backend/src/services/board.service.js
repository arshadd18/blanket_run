import { URGENCY_RANK, ROLES, NEED_STATUS, CLAIM_STATUS } from "../constants.js";
import { roadKm, etaMin, hasPoint } from "../utils/geo.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { Claim } from "../models/claim.model.js";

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

// Read-only. 1) every bundle's buckets add up to its total.
// 2) the bundles and needs agree with the claims: reserved = CLAIMED, inTransit = PICKED_UP + RETURNING,
//    a need's qtyCommitted = its CLAIMED + PICKED_UP claims.
const checkIntegrity = async () => {
    const [bundles, needs, claims] = await Promise.all([Bundle.find(), Need.find(), Claim.find()]);

    const broken = bundles
        .filter((bundle) => !bundle.isBalanced())
        .map((bundle) => ({ bundleId: bundle.bundleId, total: bundle.total, sum: bundle.bucketSum() }));

    const sumOf = (list) => list.reduce((sum, claim) => sum + claim.qty, 0);
    const mismatches = [];

    for (const bundle of bundles) {
        const mine = claims.filter((claim) => claim.bundleId === bundle.bundleId);
        const reserved = sumOf(mine.filter((claim) => claim.status === CLAIM_STATUS.CLAIMED));
        const inTransit = sumOf(
            mine.filter((claim) => [CLAIM_STATUS.PICKED_UP, CLAIM_STATUS.RETURNING].includes(claim.status))
        );
        if (reserved !== bundle.reserved || inTransit !== bundle.inTransit) {
            mismatches.push({ bundleId: bundle.bundleId, reserved: [bundle.reserved, reserved], inTransit: [bundle.inTransit, inTransit] });
        }
    }

    for (const need of needs) {
        const committed = sumOf(
            claims.filter(
                (claim) =>
                    claim.needId === need.needId && [CLAIM_STATUS.CLAIMED, CLAIM_STATUS.PICKED_UP].includes(claim.status)
            )
        );
        if (committed !== need.qtyCommitted) {
            mismatches.push({ needId: need.needId, qtyCommitted: [need.qtyCommitted, committed] });
        }
    }

    const totals = { total: 0, available: 0, reserved: 0, inTransit: 0, delivered: 0, adjusted: 0 };
    for (const bundle of bundles) {
        for (const key of Object.keys(totals)) totals[key] += bundle[key] || 0;
    }

    if (broken.length || mismatches.length) console.error("[integrity]", JSON.stringify({ broken, mismatches }));
    return { ok: !broken.length && !mismatches.length, bundles: bundles.length, broken, mismatches, totals };
};

export { buildSuggestions, buildBoard, checkIntegrity };