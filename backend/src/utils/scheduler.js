import { SchedulerClient, CreateScheduleCommand, DeleteScheduleCommand } from "@aws-sdk/client-scheduler";
import { REGION, EXPIRE_FN_ARN, SCHEDULER_ROLE_ARN, IS_LOCAL } from "../constants.js";

const client = EXPIRE_FN_ARN ? new SchedulerClient({ region: REGION }) : null;

const scheduleName = (claimId) => `expire-${claimId}`.slice(0, 64);

const scheduleClaimExpiry = async (claimId, expiresAtMs) => {
    const name = scheduleName(claimId);

    if (!client) {
        if (IS_LOCAL) console.log(`[scheduler:local] ${name} at ${new Date(expiresAtMs).toISOString()}`);
        return name;
    }

    await client.send(
        new CreateScheduleCommand({
            Name: name,
            ScheduleExpression: `at(${new Date(Math.ceil(expiresAtMs / 1000) * 1000).toISOString().slice(0, 19)})`,
            ScheduleExpressionTimezone: "UTC",
            FlexibleTimeWindow: { Mode: "OFF" },
            ActionAfterCompletion: "DELETE",
            Target: { Arn: EXPIRE_FN_ARN, RoleArn: SCHEDULER_ROLE_ARN, Input: JSON.stringify({ claimId }) },
        })
    );
    return name;
};

const cancelClaimExpiry = async (name) => {
    if (!client || !name) return;
    try {
        await client.send(new DeleteScheduleCommand({ Name: name }));
    } catch (error) {
        if (error?.name !== "ResourceNotFoundException") console.error("Schedule delete failed:", name, error?.name);
    }
};

export { scheduleClaimExpiry, cancelClaimExpiry };
