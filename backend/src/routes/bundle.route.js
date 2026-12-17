import { Router } from "express";
import { getMyBundles, addBundle, adjustBundle, getBundleHistory, getBundleClaims } from "../controllers/bundle.controller.js";
import { allowRoles } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";

const router = Router();

router.use(allowRoles("provider"));

router.route("/mine").get(getMyBundles);
router.route("/").post(validate(schemas.createBundle), addBundle);
router.route("/:bundleId/adjust").post(validate(schemas.adjustBundle), adjustBundle);
router.route("/:bundleId/history").get(getBundleHistory);
router.route("/:bundleId/claims").get(getBundleClaims);

export default router;