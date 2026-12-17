import nodemailer from "nodemailer";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { MAIL, REGION } from "../constants.js";

let transporter;

const getTransporter = () => {
    if (transporter) return transporter;

    if (MAIL.transport === "ses") {
        transporter = nodemailer.createTransport({ SES: { sesClient: new SESv2Client({ region: REGION }), SendEmailCommand } });
    } else if (MAIL.transport === "gmail") {
        transporter = nodemailer.createTransport({ service: "gmail", auth: { user: MAIL.gmailUser, pass: MAIL.gmailPass } });
    } else {
        transporter = { sendMail: async (mail) => console.log("[mail:log]", mail.to, "|", mail.subject) };
    }
    return transporter;
};

// Call after the transaction commits. A failed email never fails the request.
const sendEmail = async ({ to, subject, text }) => {
    if (!to) return false;
    try {
        await getTransporter().sendMail({ from: MAIL.from, to, subject, text });
        return true;
    } catch (error) {
        console.error("Email failed:", to, error?.message);
        return false;
    }
};

export { sendEmail };
