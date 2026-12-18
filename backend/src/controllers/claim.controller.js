import { Claim } from "../models/claim.model.js";
import { Bundle } from "../models/bundle.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import * as stock from "../services/stock.service.js";
import { trackTrip } from "../services/location.service.js";

const getMyClaims = asyncHandler(async (req, res) => {
    const claims = await Claim.find({ volunteerId: req.user.userId }, { sort: "desc" });

    // Add what is being carried, so the app can say "5 adult blankets"
    const bundleIds = [...new Set(claims.map((claim) => claim.bundleId))];
    const bundles = await Promise.all(bundleIds.map((bundleId) => Bundle.findById(bundleId)));
    const items = Object.fromEntries(bundles.filter(Boolean).map((b) => [b.bundleId, { itemType: b.itemType, category: b.category }]));

    const result = claims.map((claim) => ({ ...claim.toObject(), ...items[claim.bundleId] }));

    return res.status(200).json(new apiResponse(200, result, "Claims fetched"));
});

const createClaim = asyncHandler(async (req, res) => {
    const { bundleId, needId, qty } = req.body;

    const claim = await stock.claim(req.user.userId, bundleId, needId, qty);

    return res.status(201).json(new apiResponse(201, claim, "Claimed"));
});

const cancelClaim = asyncHandler(async (req, res) => {
    const claim = await stock.cancelClaim(req.user.userId, req.params.claimId);

    return res.status(200).json(new apiResponse(200, claim, "Claim cancelled"));
});

const pickupClaim = asyncHandler(async (req, res) => {
    const claim = await stock.pickup(req.user.userId, req.params.claimId, req.body.counted);

    return res.status(200).json(new apiResponse(200, claim, "Picked up"));
});

const deliverClaim = asyncHandler(async (req, res) => {
    const claim = await stock.deliver(req.user.userId, req.params.claimId, req.body.code);

    return res.status(200).json(new apiResponse(200, claim, "Delivered"));
});

const resolveClaimChange = asyncHandler(async (req, res) => {
    const { choice, targetNeedId } = req.body;

    const result = await stock.resolveChange(req.user.userId, req.params.claimId, choice, targetNeedId);

    return res.status(200).json(new apiResponse(200, result, "Change resolved"));
});

const confirmReturn = asyncHandler(async (req, res) => {
    const claim = await stock.confirmReturn(req.user.userId, req.params.claimId);

    return res.status(200).json(new apiResponse(200, claim, "Return confirmed"));
});

const trackClaim = asyncHandler(async (req, res) => {
    const trip = await trackTrip(req.user.userId, req.params.claimId, req.user.role);

    return res.status(200).json(new apiResponse(200, trip, "Trip fetched"));
});

export {
    getMyClaims,
    createClaim,
    cancelClaim,
    pickupClaim,
    deliverClaim,
    resolveClaimChange,
    confirmReturn,
    trackClaim,
};
