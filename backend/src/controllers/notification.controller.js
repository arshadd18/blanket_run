import { Notification } from "../models/notification.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";

const getMyNotifications = asyncHandler(async (req, res) => {
    const notifications = await Notification.findForUser(req.user.userId, req.validQuery.unread);

    return res.status(200).json(new apiResponse(200, notifications, "Notifications fetched"));
});

const markNotificationsRead = asyncHandler(async (req, res) => {
    const userId = req.user.userId;

    // Resolve public notification IDs only within the signed-in user's inbox.
    // A full query also lets "all" reach beyond the 50-row bell preview.
    const unread = await Notification.find({ userId, read: false });
    const requested = new Set(req.body.ids ?? req.body.sks);
    const selected = unread.filter(({ notifId, sk }) =>
        req.body.all || requested.has(req.body.ids ? notifId : sk)
    );

    // Bound simultaneous writes for users with a large backlog.
    for (let i = 0; i < selected.length; i += 10) {
        await Promise.all(selected.slice(i, i + 10).map(({ sk }) => Notification.markRead(userId, sk)));
    }

    return res.status(200).json(new apiResponse(200, { marked: selected.length }, "Marked as read"));
});

export { getMyNotifications, markNotificationsRead };
