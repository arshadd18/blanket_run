import { Router } from "express";
import { getMe, updateMe, saveMyLocation } from "../controllers/user.controller.js";
import { allowRoles } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";

const router = Router();

router.route("/").get(getMe);
router.route("/").patch(validate(schemas.updateMe), updateMe);
router.route("/location").post(allowRoles("volunteer"), validate(schemas.location), saveMyLocation);

export default router;
