import { Connection } from "../models/connection.model.js";

export const handler = async (event) => {
    await Connection.deleteById(event.requestContext.connectionId);
    return { statusCode: 200, body: "Disconnected" };
};
