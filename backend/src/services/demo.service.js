import { ddb, TransactWriteCommand } from "../utils/ddb.js";
import { MOVE_REASONS, ROLES, URGENCY, CLAIM_STATUS } from "../constants.js";
import { User } from "../models/user.model.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { Claim } from "../models/claim.model.js";
import { StockMovement } from "../models/stockMovement.model.js";
import { claim, cancelClaim, adjustStock, changeNeed } from "./stock.service.js";

// Race test for the demo: N volunteers claim the same bundle at the same moment, through the real claim().
// Uses its own provider, shelter and volunteers (no location, so nobody real is pinged), then cleans up.

const DEMO_PROVIDER = { userId: "demo_prov", role: ROLES.PROVIDER, name: "Race Test Collection Point", email: "race-prov@example.com", lat: 23.18, lng: 79.95 };
const DEMO_SHELTER = { userId: "demo_shel", role: ROLES.SHELTER, name: "Race Test Shelter", email: "race-shel@example.com", lat: 23.17, lng: 79.96 };

const ensureUser = async (user) => (await User.findById(user.userId)) || User.create(user);

const runRace = async ({ stock, volunteers, qty }) => {
    const volunteerIds = Array.from({ length: volunteers }, (_, i) => `demo_vol_${i + 1}`);
    await Promise.all([
        ensureUser(DEMO_PROVIDER),
        ensureUser(DEMO_SHELTER),
        ...volunteerIds.map((userId) =>
            ensureUser({ userId, role: ROLES.VOLUNTEER, name: `Race Volunteer ${userId.split("_")[2]}`, email: `${userId}@example.com` })
        ),
    ]);

    // Fresh bundle with `stock` items, and a need big enough that only the bundle limits the race
    const bundle = new Bundle({ providerId: DEMO_PROVIDER.userId, itemType: "blanket", category: "adult", total: stock, lat: DEMO_PROVIDER.lat, lng: DEMO_PROVIDER.lng });
    const donation = new StockMovement({ bundleId: bundle.bundleId, to: "available", qty: stock, actorId: DEMO_PROVIDER.userId, reason: MOVE_REASONS.DONATION });
    await ddb.send(new TransactWriteCommand({ TransactItems: [await bundle.toTxPut(), await donation.toTxPut()] }));

    const need = await Need.create({
        shelterId: DEMO_SHELTER.userId,
        itemType: "blanket",
        category: "adult",
        qtyNeeded: volunteers * qty,
        urgency: URGENCY.LOW,
        lat: DEMO_SHELTER.lat,
        lng: DEMO_SHELTER.lng,
    });

    // The race: every claim starts at once. BUSY means "try again", so each volunteer taps again up to 3 times.
    const started = Date.now();
    const attempts = await Promise.all(
        volunteerIds.map(async (volunteerId) => {
            const t = Date.now();
            let retries = 0;
            for (;;) {
                try {
                    const made = await claim(volunteerId, bundle.bundleId, need.needId, qty);
                    return { volunteerId, won: true, claimId: made.claimId, retries, ms: Date.now() - t };
                } catch (error) {
                    if (error.code === "BUSY" && retries < 3) {
                        retries++;
                        await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 300));
                        continue;
                    }
                    return { volunteerId, won: false, code: error.code || error.name || "ERROR", retries, ms: Date.now() - t };
                }
            }
        })
    );
    const tookMs = Date.now() - started;

    // Read back what the database says
    const [after, needAfter, claims] = await Promise.all([
        Bundle.findById(bundle.bundleId),
        Need.findById(need.needId),
        Claim.find({ bundleId: bundle.bundleId }),
    ]);

    const winners = attempts.filter((a) => a.won);
    const rejected = attempts.filter((a) => !a.won);
    const byCode = rejected.reduce((count, a) => ({ ...count, [a.code]: (count[a.code] || 0) + 1 }), {});
    const activeClaims = claims.filter((c) => c.status === CLAIM_STATUS.CLAIMED);
    const buckets = after.available + after.reserved + after.inTransit + after.delivered + after.adjusted;
    const expectedWinners = Math.min(Math.floor(stock / qty), volunteers);

    const result = {
        stock,
        volunteers,
        qtyEach: qty,
        requested: volunteers * qty,
        won: winners.length,
        expectedWinners,
        rejected: rejected.length,
        rejectedBy: byCode,
        reserved: after.reserved,
        leftOnShelf: after.available,
        oversold: Math.max(0, after.reserved - stock),
        claimRows: activeClaims.length,
        retries: attempts.reduce((sum, a) => sum + a.retries, 0),
        tookMs,
        // Safety: nothing sold twice and every number agrees. These decide pass or fail.
        checks: {
            nothingOversold: after.reserved <= stock,
            bucketsAddUp: buckets === after.total,
            claimsMatchReserved: activeClaims.reduce((sum, c) => sum + c.qty, 0) === after.reserved,
            needMatchesReserved: needAfter.qtyCommitted === after.reserved,
            onlyExpectedErrors: rejected.every((a) => ["STOCK_SHORT", "BUSY"].includes(a.code)),
        },
        // Fairness: did all the stock get claimed? Can be lower on AWS if a claim stayed BUSY.
        allStockClaimed: winners.length === expectedWinners,
        attempts,
    };
    result.balanced = Object.values(result.checks).every(Boolean);

    // Clean up through the normal flows, so the ledger stays complete: release, write off, cancel the need
    try {
        for (const winner of winners) await cancelClaim(winner.volunteerId, winner.claimId);
        await adjustStock(DEMO_PROVIDER.userId, bundle.bundleId, stock, "race test cleanup");
        await changeNeed(DEMO_SHELTER.userId, need.needId, { cancel: true });
        result.cleanedUp = true;
    } catch (error) {
        console.error("Race cleanup failed:", error);
        result.cleanedUp = false;
    }

    return result;
};

export { runRace };
