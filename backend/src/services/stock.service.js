import { ddb, TransactWriteCommand } from "../utils/ddb.js";
import { apiError } from "../utils/apiError.js";
import { MOVE_REASONS } from "../constants.js";
import { User } from "../models/user.model.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { notifyNewStock, notifyNewNeed } from "./notify.service.js";

// Every change to stock or need quantities lives here, each one a single TransactWriteItems
// that also writes a StockMovement row. Rules: design doc sections 7, 8 and 11.

const getPin = async (userId) => {
    const user = await User.findById(userId);
    if (!user?.hasPin()) {
        throw new apiError(400, "Set your location pin first (PATCH /me)", "NO_PIN");
    }
    return user;
};

const addStock = async (providerId, { itemType, category, qty }) => {
    const provider = await getPin(providerId);

    const bundle = new Bundle({
        providerId,
        itemType,
        category,
        total: qty,
        lat: provider.lat,
        lng: provider.lng,
    });

    const movement = new StockMovement({
        bundleId: bundle.bundleId,
        to: "available",
        qty,
        actorId: providerId,
        reason: MOVE_REASONS.DONATION,
    });

    await ddb.send(
        new TransactWriteCommand({
            TransactItems: [await bundle.toTxPut(), await movement.toTxPut()],
        })
    );

    await notifyNewStock(bundle);
    return bundle;
};

const createNeed = async (shelterId, { itemType, category, qty, urgency }) => {
    const shelter = await getPin(shelterId);

    const need = await Need.create({
        shelterId,
        itemType,
        category,
        qtyNeeded: qty,
        urgency,
        lat: shelter.lat,
        lng: shelter.lng,
    });

    await notifyNewNeed(need);
    return need;
};

// TODO (GK, Day 1). One transaction, items in this order (the index tells you which condition failed):
// 0 Bundles:  available -= q, reserved += q        IF available >= :q AND itemKey = :k
// 1 Needs:    qtyCommitted += q, qtyOpen -= q        IF #status = OPEN AND qtyOpen >= :q
// 2 Users:    activeClaims += 1                      IF activeClaims < :max
// 3 Claims:   await new Claim({...}).toTxPut()
// 4 StockMovements: available -> reserved
// On TransactionCanceledException, cancellationCodes(err):
//   [0] 409 STOCK_SHORT { availableNow }   [1] 409 NEED_FULL { roomNow }   [2] 409 CLAIM_LIMIT
//   TransactionConflict: retry once after 50-150 ms
// After commit: scheduleClaimExpiry, save scheduleName on the claim, notifyClaimMade.
const claim = async (volunteerId, bundleId, needId, qty) => {
    throw new apiError(501, "Not implemented yet: claim", "NOT_IMPLEMENTED");
};

// TODO: CLAIMED -> CANCELLED. reserved -> available, need gets the room back, activeClaims -= 1
const cancelClaim = async (volunteerId, claimId) => {
    throw new apiError(501, "Not implemented yet: cancelClaim", "NOT_IMPLEMENTED");
};

// TODO: same as cancel, status EXPIRED, actor "system", IF claimExpiresAt <= now. Called by the scheduler.
const expireClaim = async (claimId) => {
    throw new apiError(501, "Not implemented yet: expireClaim", "NOT_IMPLEMENTED");
};

// TODO: CLAIMED -> PICKED_UP. reserved -> inTransit (counted), shortfall reserved -> adjusted. Delete the timer.
const pickup = async (volunteerId, claimId, counted) => {
    throw new apiError(501, "Not implemented yet: pickup", "NOT_IMPLEMENTED");
};

// TODO: PICKED_UP -> DELIVERED IF code matches. inTransit -> delivered. 5 wrong codes = locked.
const deliver = async (volunteerId, claimId, code) => {
    throw new apiError(501, "Not implemented yet: deliver", "NOT_IMPLEMENTED");
};

// TODO: raise = more room. Lower or cancel = shrink CLAIMED claims newest first,
// then set pendingChange on PICKED_UP claims (WF7)
const changeNeed = async (shelterId, needId, { qty, urgency, cancel = false }) => {
    throw new apiError(501, "Not implemented yet: changeNeed", "NOT_IMPLEMENTED");
};

// TODO: reroute = child claim to targetNeedId, return = child claim RETURNING (WF7)
const resolveChange = async (volunteerId, claimId, choice, targetNeedId) => {
    throw new apiError(501, "Not implemented yet: resolveChange", "NOT_IMPLEMENTED");
};

// TODO: RETURNING -> RETURNED. inTransit -> available
const confirmReturn = async (providerId, claimId) => {
    throw new apiError(501, "Not implemented yet: confirmReturn", "NOT_IMPLEMENTED");
};

// TODO: available -> adjusted with a reason. Fails if available < qty.
const adjustStock = async (providerId, bundleId, qty, reason) => {
    throw new apiError(501, "Not implemented yet: adjustStock", "NOT_IMPLEMENTED");
};

export {
    addStock,
    createNeed,
    claim,
    cancelClaim,
    expireClaim,
    pickup,
    deliver,
    changeNeed,
    resolveChange,
    confirmReturn,
    adjustStock,
};
