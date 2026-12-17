import { expireClaim } from "../services/stock.service.js";

// Fired by EventBridge Scheduler with { claimId }. If the volunteer already picked up, nothing changes.
export const handler = async (event) => {
    const { claimId } = event || {};
    if (!claimId) return { skipped: true };

    try {
        return await expireClaim(claimId);
    } catch (error) {
        if (error?.statusCode === 409 || error?.code === "NOT_IMPLEMENTED") return { skipped: true, reason: error.code };
        throw error;
    }
};
