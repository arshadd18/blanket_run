import { randomInt } from "node:crypto";
import { ulid } from "ulid";

const newId = (prefix) => `${prefix}_${ulid()}`;

const handoffCode = () => String(randomInt(0, 10_000)).padStart(4, "0");

const ttlIn = ({ days = 0, hours = 0 }) => Math.floor(Date.now() / 1000) + days * 86400 + hours * 3600;

export { newId, handoffCode, ttlIn };
