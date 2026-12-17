import { createHmac, timingSafeEqual } from "node:crypto";

// Local testing only. A small signed token: base64url({ userId, role, name, email, exp }).signature
// On AWS, Cognito gives the real tokens and this is never used.
const SECRET = process.env.DEV_TOKEN_SECRET || "blanket-run-local-only";
const TOKEN_DAYS = 7;

const sign = (body) => createHmac("sha256", SECRET).update(body).digest("base64url");

const createDevToken = ({ userId, role, name, email }) => {
    const body = Buffer.from(
        JSON.stringify({ userId, role, name, email, exp: Date.now() + TOKEN_DAYS * 86_400_000 })
    ).toString("base64url");
    return `dev.${body}.${sign(body)}`;
};

// Returns the user, or null if the token is not a valid dev token
const verifyDevToken = (token) => {
    const [prefix, body, signature] = String(token).split(".");
    if (prefix !== "dev" || !body || !signature) return null;

    const expected = Buffer.from(sign(body));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

    const user = JSON.parse(Buffer.from(body, "base64url").toString());
    if (user.exp < Date.now()) return null;
    return user;
};

export { createDevToken, verifyDevToken };
