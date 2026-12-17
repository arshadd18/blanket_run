import { apiError } from "../utils/apiError.js";

const notFound = (req, res, next) => {
    next(new apiError(404, `No route ${req.method} ${req.path}`, "NOT_FOUND"));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    if (err?.type === "entity.parse.failed") err = new apiError(400, "Body is not valid JSON", "BAD_REQUEST");

    const known = err instanceof apiError;
    const statusCode = known ? err.statusCode : 500;
    if (statusCode >= 500) console.error(`[${req.method} ${req.path}]`, err);

    res.status(statusCode).json({
        success: false,
        message: known ? err.message : "Internal server error",
        code: known ? err.code : "INTERNAL",
        errors: known ? err.errors : [],
    });
};

export { notFound, errorHandler };