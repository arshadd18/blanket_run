const ITEM_LABEL = { blanket: "blanket", jacket: "jacket" };

// "12 adult blankets", "1 kids jacket"
const itemLabel = ({ itemType, category }, qty) => {
    const noun = ITEM_LABEL[itemType] || itemType;
    if (qty === undefined) return `${category} ${noun}s`;
    return `${qty} ${category} ${noun}${qty === 1 ? "" : "s"}`;
};

const timeAgo = (iso) => {
    if (!iso) return "";
    const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    return `${Math.round(hours / 24)} d ago`;
};

// What to tell the person for each API error code
const ERROR_TEXT = {
    STOCK_SHORT: (e) => `Someone got there first. Only ${e.errors?.[0]?.availableNow ?? 0} left at this point.`,
    NEED_FULL: (e) => `The shelter now needs only ${e.errors?.[0]?.roomNow ?? 0} more.`,
    CLAIM_LIMIT: () => "You already have the most trips allowed. Finish or cancel one first.",
    BUSY: () => "Lots of people are claiming right now. Try again in a moment.",
    WRONG_CODE: (e) => `That code does not match. ${e.errors?.[0]?.attemptsLeft ?? 0} tries left.`,
    CODE_LOCKED: () => "Too many wrong codes. Ask the shelter to read the code out again.",
    CHANGE_PENDING: () => "The shelter changed its need. Choose what to do with the extra first.",
    NO_PIN: () => "Set your location pin first.",
    NETWORK: () => "Can't reach the server. Check your connection.",
};

const errorText = (error) => {
    const api = error?.api || {};
    const make = ERROR_TEXT[api.code];
    return make ? make(api) : api.message || "Something went wrong.";
};

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export { itemLabel, timeAgo, errorText, capitalize };
