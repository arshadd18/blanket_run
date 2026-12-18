import { canTrackTrip } from "../auth/tracking.js";
import { apiError } from "../utils/apiError.js";
import { haversineKm, roadKm, etaMin, hasPoint } from "../utils/geo.js";
import { LIMITS, ROLES, CLAIM_STATUS } from "../constants.js";
import { User } from "../models/user.model.js";
import { Claim } from "../models/claim.model.js";
import { Need } from "../models/need.model.js";
import { pushToUsers } from "../utils/ws.js";

// All location reads and writes go through here, so the store can move to Redis GEO later.

const saveLocation = async (userId, lat, lng) => {
    const user = await User.saveLocation(userId, lat, lng);
    const location = { lat: user.lastLat, lng: user.lastLng, at: user.lastSeenAt };
    try {
        const claims = await Claim.find({ volunteerId: userId, status: CLAIM_STATUS.PICKED_UP });
        await Promise.all(claims.map(async ({ claimId, shelterId, providerId }) => {
            try {
                await pushToUsers([shelterId, providerId], { type: "location", claimId, ...location });
            } catch (error) {
                console.error("[location] push failed", claimId, error.name);
            }
        }));
    } catch (error) {
        console.error("[location] claim lookup failed", error.name);
    }
    return location;
};

const findNearby = async (point, km) => {
    const volunteers = await User.find({ role: ROLES.VOLUNTEER });

    return volunteers
        .map((volunteer) => {
            const position = volunteer.lastPosition();
            return position ? { volunteer, km: haversineKm(point, position) } : null;
        })
        .filter((entry) => entry && entry.km <= km)
        .sort((a, b) => a.km - b.km)
        .map((entry) => entry.volunteer);
};

const trackTrip = async (userId, claimId, role) => {
    const claim = await Claim.findById(claimId);
    if (!claim) {
        throw new apiError(404, "Claim not found", "NOT_FOUND");
    }
    if (!canTrackTrip(userId, role, claim)) {
        throw new apiError(403, "Not your trip", "FORBIDDEN");
    }
    if (claim.status !== CLAIM_STATUS.PICKED_UP) {
        return { claimId, status: claim.status, live: false };
    }

    const [volunteer, need] = await Promise.all([User.findById(claim.volunteerId), Need.findById(claim.needId)]);
    const position = { lat: volunteer?.lastLat, lng: volunteer?.lastLng };
    if (!hasPoint(position)) {
        return { claimId, status: claim.status, live: false };
    }

    return {
        claimId,
        status: claim.status,
        live: Date.now() - Date.parse(volunteer.lastSeenAt) <= LIMITS.LOCATION_STALE_MS,
        ...position,
        lastSeenAt: volunteer.lastSeenAt,
        kmToShelter: +roadKm(position, need).toFixed(1),
        etaMin: etaMin(position, need),
    };
};

export { saveLocation, findNearby, trackTrip };
