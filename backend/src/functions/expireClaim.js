import { expireClaim } from "../services/stock.service.js";
import { Claim } from "../models/claim.model.js";

// Fired by EventBridge Scheduler with { claimId }. If the volunteer already picked up, nothing changes.
export const handler = async (event) => {
    if (event?.sweep === true) {
        // Bound recovery work. The conditional transaction also protects against a concurrent timer.
        const stale = await Claim.findStale(Date.now(), 25);
        const failures = [];
        for (const { claimId } of stale) {
            try {
                await expireClaim(claimId);
            } catch (error) {
                if (error.code !== "CLAIM_NOT_ACTIVE") failures.push(error);
            }
        }
        if (failures.length) throw new AggregateError(failures, "Could not release all overdue claims");
        return { checked: stale.length };
    }
    const { claimId } = event || {};
    if (!claimId) return { skipped: true };

    try {
        return await expireClaim(claimId);
    } catch (error) {
        if (error?.statusCode === 409 || error?.code === "NOT_IMPLEMENTED") return { skipped: true, reason: error.code };
        throw error;
    }
};
