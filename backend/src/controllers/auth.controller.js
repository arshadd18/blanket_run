import { asyncHandler } from "../utils/asyncHandler.js";
import { apiError } from "../utils/apiError.js";
import { apiResponse } from "../utils/apiResponse.js";
import { newId } from "../utils/ids.js";
import { createDevToken } from "../utils/devToken.js";
import { ROLES } from "../constants.js";
import { User } from "../models/user.model.js";

// LOCAL ONLY. On AWS, sign up and log in go through Cognito.

const ID_PREFIX = { [ROLES.VOLUNTEER]: "vol", [ROLES.SHELTER]: "shel", [ROLES.PROVIDER]: "prov" };

const register = asyncHandler(async (req, res) => {
    const { name, email, role, lat, lng, phone } = req.body;

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
        throw new apiError(409, "Email already registered, use /auth/login", "EMAIL_TAKEN");
    }

    const user = await User.create({ userId: newId(ID_PREFIX[role]), name, email, role, lat, lng, phone });
    const token = createDevToken(user);

    return res.status(201).json(new apiResponse(201, { user, token }, "Registered"));
});

// Log in with an email (or a seed userId like vol_1). No password: this only runs on your laptop.
const login = asyncHandler(async (req, res) => {
    const { email, userId } = req.body;

    const user = userId ? await User.findById(userId) : await User.findOne({ email: email.toLowerCase() });
    if (!user) {
        throw new apiError(404, "No user with that email, use /auth/register", "USER_NOT_FOUND");
    }

    const token = createDevToken(user);

    return res.status(200).json(new apiResponse(200, { user, token }, "Logged in"));
});

export { register, login };
