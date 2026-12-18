import { readFileSync } from "node:fs";
import { isAuthorized } from "@cedar-policy/cedar-wasm/nodejs";

const staticPolicies = readFileSync(new URL("./tracking.cedar", import.meta.url), "utf8");
const user = id => ({ type: "User", id });

// Bind data separately from the policy. Only the authenticated identity and stored claim count.
export function canTrackTrip(userId, role, claim) {
    const ids = [userId, role, claim?.claimId, claim?.volunteerId, claim?.shelterId, claim?.providerId];
    if (!ids.every(id => typeof id === "string" && id.trim())) return false;

    const resource = { type: "Claim", id: claim.claimId };
    const result = isAuthorized({
        principal: user(userId),
        action: { type: "Action", id: "trackTrip" },
        resource,
        context: { role },
        policies: { staticPolicies },
        entities: [{
            uid: resource,
            parents: [],
            attrs: {
                volunteer: { __entity: user(claim.volunteerId) },
                shelter: { __entity: user(claim.shelterId) },
                provider: { __entity: user(claim.providerId) },
            },
        }],
    });
    return result.type === "success" && result.response.diagnostics.errors.length === 0
        && result.response.decision === "allow";
}
