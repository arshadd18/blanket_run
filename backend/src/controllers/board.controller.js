import { asyncHandler } from "../utils/asyncHandler.js";
import { apiResponse } from "../utils/apiResponse.js";
import { buildBoard, checkIntegrity } from "../services/board.service.js";

const getBoard = asyncHandler(async (req, res) => {
    const board = await buildBoard(req.user, req.validQuery);

    return res.status(200).json(new apiResponse(200, board, "Board fetched"));
});

const getIntegrity = asyncHandler(async (req, res) => {
    const integrity = await checkIntegrity();

    return res.status(200).json(new apiResponse(200, integrity, "Integrity checked"));
});

export { getBoard, getIntegrity };
