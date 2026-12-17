import { Router } from "express";
import { raceTest } from "../controllers/demo.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";
import { apiError } from "../utils/apiError.js";
import { DEMO_MODE } from "../constants.js";

const router = Router();

// Only exists when DEMO_MODE=true
router.use((req, res, next) => next(DEMO_MODE ? undefined : new apiError(404, "Not found", "NOT_FOUND")));

router.route("/race").post(validate(schemas.raceTest), raceTest);

export default router;
