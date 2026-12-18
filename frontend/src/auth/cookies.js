// Tiny cookie helpers. SameSite=Strict, and Secure on https.
const secure = () => (location.protocol === "https:" ? "; Secure" : "");

const getCookie = (name) => {
    const found = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
    return found ? decodeURIComponent(found.slice(name.length + 1)) : "";
};

const setCookie = (name, value, days = 7) => {
    const expires = new Date(Date.now() + days * 86_400_000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; Expires=${expires}; Path=/; SameSite=Strict${secure()}`;
};

const removeCookie = (name) => {
    document.cookie = `${name}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Strict${secure()}`;
};

export { getCookie, setCookie, removeCookie };