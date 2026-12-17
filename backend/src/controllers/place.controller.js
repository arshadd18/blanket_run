import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import { ROLES } from "../constants.js";
import { User } from "../models/user.model.js";

// Names and pins of every collection point and shelter, so the app can show names instead of ids
const getPlaces = asyncHandler(async (req, res) => {
    const [providers, shelters] = await Promise.all([
        User.find({ role: ROLES.PROVIDER }),
        User.find({ role: ROLES.SHELTER }),
    ]);

    const places = [...providers, ...shelters].map(({ userId, role, name, lat, lng }) => ({ userId, role, name, lat, lng }));

    return res.status(200).json(new apiResponse(200, places, "Places fetched"));
});

export { getPlaces };
