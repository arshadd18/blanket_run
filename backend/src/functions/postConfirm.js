import { CognitoIdentityProviderClient, AdminAddUserToGroupCommand } from "@aws-sdk/client-cognito-identity-provider";
import { ROLES } from "../constants.js";
import { User } from "../models/user.model.js";

const cognito = new CognitoIdentityProviderClient({});

// Cognito PostConfirmation: put the user in the group they picked and create their User row
export const handler = async (event) => {
    if (event.triggerSource !== "PostConfirmation_ConfirmSignUp") return event;

    const attributes = event.request.userAttributes;
    const role = Object.values(ROLES).includes(attributes["custom:role"]) ? attributes["custom:role"] : ROLES.VOLUNTEER;

    await cognito.send(
        new AdminAddUserToGroupCommand({ UserPoolId: event.userPoolId, Username: event.userName, GroupName: role })
    );

    const existing = await User.findById(attributes.sub);
    if (!existing) {
        await User.create({
            userId: attributes.sub,
            role,
            name: attributes.name || attributes.email,
            email: attributes.email,
            phone: attributes.phone_number,
        });
    }

    return event;
};
