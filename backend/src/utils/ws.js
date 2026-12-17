import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi";
import { WS_ENDPOINT, REGION, IS_LOCAL } from "../constants.js";
import { Connection } from "../models/connection.model.js";

const client = WS_ENDPOINT ? new ApiGatewayManagementApiClient({ region: REGION, endpoint: WS_ENDPOINT }) : null;

const pushToUser = async (userId, payload) => {
    if (!client) {
        if (IS_LOCAL) console.log(`[ws:local] -> ${userId}`, JSON.stringify(payload));
        return 0;
    }

    const connections = await Connection.find({ userId });
    const data = Buffer.from(JSON.stringify(payload));
    let sent = 0;

    await Promise.all(
        connections.map(async ({ connectionId }) => {
            try {
                await client.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: data }));
                sent++;
            } catch (error) {
                if (error?.name === "GoneException") await Connection.deleteById(connectionId);
                else console.error("[ws] push failed", connectionId, error?.name);
            }
        })
    );
    return sent;
};

const pushToAll = async (payload) => {
    if (!client) {
        if (IS_LOCAL) console.log("[ws:local] -> all", JSON.stringify(payload));
        return 0;
    }

    const connections = await Connection.findAll();
    const data = Buffer.from(JSON.stringify(payload));
    let sent = 0;

    await Promise.all(
        connections.map(async ({ connectionId }) => {
            try {
                await client.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: data }));
                sent++;
            } catch (error) {
                if (error?.name === "GoneException") await Connection.deleteById(connectionId);
                else console.error("[ws] push failed", connectionId, error?.name);
            }
        })
    );
    return sent;
};

const pushToUsers = (userIds, payload) => Promise.all([...new Set(userIds)].map((userId) => pushToUser(userId, payload)));

export { pushToUser, pushToUsers, pushToAll };
