import { CognitoJwtVerifier } from "aws-jwt-verify";
import { COGNITO } from "../constants.js";
import { Connection } from "../models/connection.model.js";
import { parseGroups } from "../middlewares/auth.middleware.js";

const verifier = CognitoJwtVerifier.create({ userPoolId: COGNITO.userPoolId, tokenUse: "id", clientId: COGNITO.clientId });

// Browser connects with wss://...?token=<id token>. WebSocket APIs have no JWT authorizer, so we verify here.
export const handler = async (event) => {
    const token = event.queryStringParameters?.token;
    if (!token) return { statusCode: 401, body: "Missing token" };

    try {
        const claims = await verifier.verify(token);
        const role = parseGroups(claims["cognito:groups"])[0] || claims["custom:role"];

        await Connection.create({ connectionId: event.requestContext.connectionId, userId: claims.sub, role });
        return { statusCode: 200, body: "Connected" };
    } catch {
        return { statusCode: 401, body: "Invalid token" };
    }
};
