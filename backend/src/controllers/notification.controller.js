import { Notification } from "../models/notification.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";

const getMyNotifications = asyncHandler(async (req, res) => {
    const unreadOnly = req.query.unread === "1" || req.query.unread === "true";

    const notifications = await Notification.findForUser(req.user.userId, unreadOnly);

    return res.status(200).json(new apiResponse(200, notifications, "Notifications fetched"));
});

const markNotificationsRead = asyncHandler(async (req, res) => {
    const userId = req.user.userId;

    const sks = req.body.all
        ? (await Notification.findForUser(userId, true)).map((notification) => notification.sk)
        : req.body.sks;

    await Promise.all(sks.map((sk) => Notification.markRead(userId, sk)));

    return res.status(200).json(new apiResponse(200, { marked: sks.length }, "Marked as read"));
});

export { getMyNotifications, markNotificationsRead };
