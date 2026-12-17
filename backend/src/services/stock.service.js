import { ddb, TransactWriteCommand } from "../utils/ddb.js";
import { apiError } from "../utils/apiError.js";
import { MOVE_REASONS } from "../constants.js";
import { User } from "../models/user.model.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { notifyNewStock, notifyNewNeed } from "./notify.service.js";

import { ddb, TransactWriteCommand, cancellationCodes, isTxCancelled } from "../utils/ddb.js";
import { apiError } from "../utils/apiError.js";
import { scheduleClaimExpiry } from "../utils/scheduler.js";
import { LIMITS, MOVE_REASONS, NEED_STATUS } from "../constants.js";
import { User } from "../models/user.model.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { Claim } from "../models/claim.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { notifyNewStock, notifyNewNeed, notifyClaimMade } from "./notify.service.js";

// Every change to stock or need quantities lives here, each one a single TransactWriteItems
// that also writes a StockMovement row. Rules: design doc sections 7, 8 and 11.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

const claim = async (volunteerId, bundleId, needId, qty) => {
    const [bundle, need] = await Promise.all([Bundle.findById(bundleId), Need.findById(needId)]);
    if (!bundle) throw new apiError(404, "Bundle not found", "NOT_FOUND");
    if (!need) throw new apiError(404, "Need not found", "NOT_FOUND");
    if (bundle.itemKey !== need.itemKey) {
        throw new apiError(400, "Bundle and need are different items", "ITEM_MISMATCH");
    }

    const claimDoc = new Claim({
        bundleId,
        needId,
        volunteerId,
        providerId: bundle.providerId,
        shelterId: need.shelterId,
        qty,
        claimExpiresAt: Date.now() + LIMITS.CLAIM_WINDOW_MS,
    });

    const movement = new StockMovement({
        bundleId,
        from: "available",
        to: "reserved",
        qty,
        claimId: claimDoc.claimId,
        needId,
        actorId: volunteerId,
        reason: MOVE_REASONS.CLAIM,
    });

    // If this claim takes the last of the need, also mark it COVERED (pre("save") does not run in a transaction)
    const fillsNeed = qty === need.qtyOpen;

    const items = [
        // 0: bundle, available -> reserved
        {
            Update: {
                TableName: Bundle.tableName,
                Key: { bundleId },
                UpdateExpression: "SET #a = #a - :q, #r = #r + :q",
                ConditionExpression: "#a >= :q AND itemKey = :k",
                ExpressionAttributeNames: { "#a": "available", "#r": "reserved" },
                ExpressionAttributeValues: { ":q": qty, ":k": need.itemKey },
            },
        },
        // 1: need, take room
        {
            Update: {
                TableName: Need.tableName,
                Key: { needId },
                UpdateExpression:
                    "SET qtyCommitted = qtyCommitted + :q, qtyOpen = qtyOpen - :q" + (fillsNeed ? ", #s = :covered" : ""),
                ConditionExpression: `#s = :open AND qtyOpen ${fillsNeed ? "=" : ">="} :q`,
                ExpressionAttributeNames: { "#s": "status" },
                ExpressionAttributeValues: {
                    ":q": qty,
                    ":open": NEED_STATUS.OPEN,
                    ...(fillsNeed && { ":covered": NEED_STATUS.COVERED }),
                },
            },
        },
        // 2: volunteer, claim limit
        {
            Update: {
                TableName: User.tableName,
                Key: { userId: volunteerId },
                UpdateExpression: "ADD activeClaims :one",
                ConditionExpression:
                    "attribute_exists(userId) AND (attribute_not_exists(activeClaims) OR activeClaims < :max)",
                ExpressionAttributeValues: { ":one": 1, ":max": LIMITS.MAX_ACTIVE_CLAIMS },
            },
        },
        // 3: the claim, 4: the ledger row
        await claimDoc.toTxPut(),
        await movement.toTxPut(),
    ];

    for (let attempt = 0; ; attempt++) {
        try {
            await ddb.send(new TransactWriteCommand({ TransactItems: items }));
            break;
        } catch (error) {
            if (!isTxCancelled(error)) throw error;
            const codes = cancellationCodes(error);

            if (codes.includes("TransactionConflict") && attempt === 0) {
                await sleep(50 + Math.random() * 100);
                continue;
            }
            if (codes[0] === "ConditionalCheckFailed") {
                const fresh = await Bundle.findById(bundleId);
                const availableNow = fresh?.available ?? 0;
                throw new apiError(409, `Only ${availableNow} left`, "STOCK_SHORT", [{ availableNow }]);
            }
            if (codes[1] === "ConditionalCheckFailed") {
                const fresh = await Need.findById(needId);
                const roomNow = fresh?.status === NEED_STATUS.OPEN ? fresh.qtyOpen : 0;
                throw new apiError(409, `Shelter only needs ${roomNow} more`, "NEED_FULL", [{ roomNow }]);
            }
            if (codes[2] === "ConditionalCheckFailed") {
                throw new apiError(409, "You have too many active claims", "CLAIM_LIMIT");
            }
            throw error;
        }
    }

    // After commit: timer, then notifications. Neither may fail the claim.
    try {
        const scheduleName = await scheduleClaimExpiry(claimDoc.claimId, claimDoc.claimExpiresAt);
        claimDoc.scheduleName = scheduleName;
        await Claim.findByIdAndUpdate(claimDoc.claimId, { scheduleName });
    } catch (error) {
        console.error("Could not schedule claim expiry:", error);
    }

    await notifyClaimMade(claimDoc);
    return claimDoc;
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
