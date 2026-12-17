import { Router } from "express";
import { register, login } from "../controllers/auth.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { schemas } from "../validators/index.js";

const router = Router();

router.route("/register").post(validate(schemas.register), register);
router.route("/login").post(validate(schemas.login), login);

export default router;
