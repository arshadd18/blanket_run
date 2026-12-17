import { CognitoJwtVerifier } from "aws-jwt-verify";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiError } from "../utils/apiError.js";
import { COGNITO, IS_LOCAL, ROLES } from "../constants.js";
import { verifyDevToken } from "../utils/devToken.js";

const verifier =
    COGNITO.userPoolId && COGNITO.clientId
        ? CognitoJwtVerifier.create({ userPoolId: COGNITO.userPoolId, tokenUse: "id", clientId: COGNITO.clientId })
        : null;

// HTTP API sends cognito:groups as a string like "[volunteer]"
const parseGroups = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (!raw) return [];
    return String(raw).replace(/^\[|\]$/g, "").split(/[\s,]+/).filter(Boolean);
};

const userFromClaims = (claims) => {
    const groups = parseGroups(claims["cognito:groups"]);
    const role = groups.find((group) => Object.values(ROLES).includes(group)) || claims["custom:role"];
    return { userId: claims.sub, email: claims.email, name: claims.name, role };
};

// On AWS, API Gateway has already verified the token.
// Locally: a token from POST /auth/login, x-dev-user: <userId>:<role>, or a real Cognito token.
const verifyUser = asyncHandler(async (req, res, next) => {
    const claims = req.event?.requestContext?.authorizer?.jwt?.claims;

    if (claims) {
        req.user = userFromClaims(claims);
    } else if (IS_LOCAL && req.header("x-dev-user")) {
        const [userId, role] = req.header("x-dev-user").split(":");
        req.user = { userId, role, email: `${userId}@dev.local`, name: userId };
    } else if (IS_LOCAL && verifyDevToken(req.header("Authorization")?.replace("Bearer ", ""))) {
        const { userId, role, name, email } = verifyDevToken(req.header("Authorization").replace("Bearer ", ""));
        req.user = { userId, role, name, email };
    } else {
        const token = req.header("Authorization")?.replace("Bearer ", "");
        if (!token || !verifier) throw new apiError(401, "Unauthorized request", "UNAUTHORIZED");
        try {
            req.user = userFromClaims(await verifier.verify(token));
        } catch {
            throw new apiError(401, "Invalid or expired token", "UNAUTHORIZED");
        }
    }

    if (!req.user?.userId || !req.user?.role) {
        throw new apiError(401, "No role on this account", "UNAUTHORIZED");
    }
    next();
});

const allowRoles = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
        return next(new apiError(403, `Only ${roles.join(" or ")} can do this`, "FORBIDDEN"));
    }
    next();
};

export { verifyUser, allowRoles, parseGroups };
