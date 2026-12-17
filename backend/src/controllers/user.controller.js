import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiError } from "../utils/apiError.js";
import { apiResponse } from "../utils/apiResponse.js";
import { saveLocation } from "../services/location.service.js";

// Both profile writes require an existing row. Map only that failed condition.
async function writeProfile(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error.name === "ConditionalCheckFailedException") {
            throw new apiError(404, "Profile not created yet", "NOT_FOUND");
        }
        throw error;
    }
}

const getMe = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.userId);

    if (!user) {
        throw new apiError(404, "Profile not created yet", "NOT_FOUND");
    }

    return res.status(200).json(new apiResponse(200, user, "Profile fetched"));
});

const updateMe = asyncHandler(async (req, res) => {
    const user = await writeProfile(() => User.findByIdAndUpdate(req.user.userId, req.body));

    return res.status(200).json(new apiResponse(200, user, "Profile updated"));
});

const saveMyLocation = asyncHandler(async (req, res) => {
    const { lat, lng } = req.body;

    const location = await writeProfile(() => saveLocation(req.user.userId, lat, lng));

    return res.status(200).json(new apiResponse(200, location, "Location saved"));
});

export { getMe, updateMe, saveMyLocation };
