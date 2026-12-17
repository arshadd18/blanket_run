import { LIMITS, NOTIFICATION_TYPES } from "../constants.js";
import { User } from "../models/user.model.js";
import { Bundle } from "../models/bundle.model.js";
import { Need } from "../models/need.model.js";
import { Notification } from "../models/notification.model.js";
import { pushToUser, pushToUsers, pushToAll } from "../utils/ws.js";
import { sendEmail } from "../utils/mailer.js";
import { findNearby } from "./location.service.js";

// Runs after a transaction commits and never throws: a failed ping must not fail a claim.
// One notification = bell row (always) + WebSocket push (if online) + email (key events only).

const sendNotification = async (userId, { type, title, message, email = false, ...refs }) => {
    try {
        const notification = await Notification.create({ userId, type, title, message, ...refs });

        await pushToUser(userId, { type: "notification", notification });

        if (email) {
            const user = await User.findById(userId);
            await sendEmail({ to: user?.email, subject: `Blanket Run: ${title}`, text: message });
        }
        return notification;
    } catch (error) {
        console.error("Failed to send notification:", error);
    }
};

const notifyBoardChanged = async (refs = {}) => {
    try {
        return await pushToAll({ type: "board.changed", ...refs });
    } catch (error) {
        console.error("Failed to notify board change:", error?.message);
        return 0;
    }
};

// TODO: skip volunteers already in need.notifiedVolunteerIds, then add the pinged ids to the need
const pingNearbyVolunteers = async (bundle, notification) => {
    let volunteers = await findNearby(bundle, LIMITS.NEARBY_KM);
    if (volunteers.length < LIMITS.NEARBY_MIN_VOLUNTEERS) {
        volunteers = await findNearby(bundle, LIMITS.NEARBY_FALLBACK_KM);
    }
    volunteers = volunteers.filter((volunteer) => volunteer.activeClaims < LIMITS.MAX_ACTIVE_CLAIMS);

    await Promise.all(volunteers.map((volunteer) => sendNotification(volunteer.userId, notification)));
    return volunteers.map((volunteer) => volunteer.userId);
};

const notifyNewStock = async (bundle) => {
    try {
        const needs = await Need.findOpenByItem(bundle.itemKey);
        if (needs.length) {
            await pingNearbyVolunteers(bundle, {
                type: NOTIFICATION_TYPES.NEW_PICKUP,
                title: "New pickup near you",
                message: `${bundle.available} ${bundle.category} ${bundle.itemType}s ready to collect`,
                bundleId: bundle.bundleId,
            });
        }
        await notifyBoardChanged({ bundleId: bundle.bundleId });
    } catch (error) {
        console.error("notifyNewStock failed:", error);
    }
};

const notifyNewNeed = async (need) => {
    try {
        const bundles = await Bundle.findAvailable(need.itemKey);
        for (const bundle of bundles) {
            await pingNearbyVolunteers(bundle, {
                type: NOTIFICATION_TYPES.NEW_PICKUP,
                title: need.urgency === "URGENT" ? "Urgent: a shelter needs help" : "A shelter needs help",
                message: `${need.qtyOpen} ${need.category} ${need.itemType}s needed, stock is near you`,
                needId: need.needId,
                bundleId: bundle.bundleId,
                email: need.urgency === "URGENT",
            });
        }
        await notifyBoardChanged({ needId: need.needId });
    } catch (error) {
        console.error("notifyNewNeed failed:", error);
    }
};

const notifyClaimMade = async (claim) => {
    await sendNotification(claim.shelterId, {
        type: NOTIFICATION_TYPES.CLAIM_MADE,
        title: "Help is on the way",
        message: `${claim.qty} items claimed for you`,
        claimId: claim.claimId,
        email: true,
    });
    await sendNotification(claim.providerId, {
        type: NOTIFICATION_TYPES.CLAIM_MADE,
        title: "Pickup coming",
        message: `A volunteer will collect ${claim.qty} items`,
        claimId: claim.claimId,
    });
    await notifyBoardChanged({ claimId: claim.claimId });
};

const notifyClaimUpdated = async (claim) => {
    try {
        await pushToUsers([claim.volunteerId, claim.shelterId, claim.providerId], {
            type: "claim.updated",
            claimId: claim.claimId,
            status: claim.status,
        });
    } catch (error) {
        console.error("notifyClaimUpdated failed:", error);
    }
};

const notifyClaimReleased = async (claim) => {
    await sendNotification(claim.volunteerId, {
        type: NOTIFICATION_TYPES.CLAIM_RELEASED,
        title: claim.status === "EXPIRED" ? "Your claim expired" : "Claim updated",
        message:
            claim.status === "EXPIRED"
                ? `The ${claim.qty} items went back on the board`
                : `Your claim is now ${claim.status === "CLAIMED" ? `${claim.qty} items` : claim.status.toLowerCase()}`,
        claimId: claim.claimId,
    });
    await notifyClaimUpdated(claim);
    await notifyBoardChanged({ claimId: claim.claimId });
};

const notifyPickedUp = async (claim) => {
    await sendNotification(claim.shelterId, {
        type: NOTIFICATION_TYPES.PICKED_UP,
        title: "On the way",
        message: `${claim.qty} items picked up and heading to you`,
        claimId: claim.claimId,
    });
    await notifyClaimUpdated(claim);
};

const notifyDelivered = async (claim) => {
    await sendNotification(claim.providerId, {
        type: NOTIFICATION_TYPES.DELIVERED,
        title: "Your donation arrived",
        message: `${claim.qty} items reached the shelter`,
        claimId: claim.claimId,
        email: true,
    });
    await sendNotification(claim.shelterId, {
        type: NOTIFICATION_TYPES.DELIVERED,
        title: "Delivered",
        message: `${claim.qty} items delivered`,
        claimId: claim.claimId,
    });
    await notifyClaimUpdated(claim);
    await notifyBoardChanged({ claimId: claim.claimId });
};

const notifyNeedChanged = async (claim) => {
    const { dropHere, surplus } = claim.pendingChange;
    await sendNotification(claim.volunteerId, {
        type: NOTIFICATION_TYPES.NEED_CHANGED,
        title: "The shelter needs fewer now",
        message: `Drop ${dropHere} there. Reroute or return the other ${surplus}`,
        claimId: claim.claimId,
        email: true,
    });
    await notifyClaimUpdated(claim);
};

const notifyRerouted = async (claim) => {
    await sendNotification(claim.shelterId, {
        type: NOTIFICATION_TYPES.REROUTED,
        title: "Extra items heading your way",
        message: `${claim.qty} items rerouted to you`,
        claimId: claim.claimId,
        email: true,
    });
    await notifyClaimUpdated(claim);
    await notifyBoardChanged({ claimId: claim.claimId });
};

const notifyReturnComing = async (claim) => {
    await sendNotification(claim.providerId, {
        type: NOTIFICATION_TYPES.RETURN_COMING,
        title: "Items coming back",
        message: `A volunteer is bringing ${claim.qty} items back to you`,
        claimId: claim.claimId,
        email: true,
    });
    await notifyClaimUpdated(claim);
};

export {
    sendNotification,
    notifyNewStock,
    notifyNewNeed,
    notifyClaimMade,
    notifyClaimUpdated,
    notifyBoardChanged,
    notifyClaimReleased,
    notifyPickedUp,
    notifyDelivered,
    notifyNeedChanged,
    notifyRerouted,
    notifyReturnComing,
};
