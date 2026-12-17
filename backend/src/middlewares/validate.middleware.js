import { apiError } from "../utils/apiError.js";

const validate = (schema, source = "body") => (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
        }));
        return next(new apiError(400, "Invalid request", "BAD_REQUEST", errors));
    }

    if (source === "body") req.body = result.data;
    else req.validQuery = result.data;
    next();
};

export { validate };
