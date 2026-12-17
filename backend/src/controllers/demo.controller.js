import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import { runRace } from "../services/demo.service.js";

const raceTest = asyncHandler(async (req, res) => {
    const result = await runRace(req.body);

    return res.status(200).json(new apiResponse(200, result, result.balanced ? "No overbooking" : "Race check failed"));
});

export { raceTest };
