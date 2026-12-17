class apiError extends Error {
    constructor(statusCode, message = "Something went wrong", code = "", errors = []) {
        super(message);
        this.statusCode = statusCode;
        this.data = null;
        this.message = message;
        this.code = code;
        this.errors = errors;
        this.success = false;
        Error.captureStackTrace(this, this.constructor);
    }
}

export { apiError };
