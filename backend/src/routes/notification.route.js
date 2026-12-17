import { Router } from "express";
import { getMyNotifications, markNotificationsRead } from "../controllers/notification.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";

const router = Router();

router.route("/").get(validate(schemas.notificationQuery, "query"), getMyNotifications);
router.route("/read").post(validate(schemas.markRead), markNotificationsRead);

export default router;
