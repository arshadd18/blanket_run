import { Router } from "express";
import { getBoard, getIntegrity } from "../controllers/board.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";

const router = Router();

router.route("/board").get(validate(schemas.boardQuery, "query"), getBoard);
router.route("/integrity").get(getIntegrity);

export default router;
