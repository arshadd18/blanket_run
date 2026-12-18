// Who is signed in while developing. Mocks or a local backend: a demo user picked on the login page,
// kept in a cookie. On AWS (user pool set): Cognito, whose tokens are also kept in cookies (see main.jsx).
import conf from "../conf/conf.js";
import { getCookie, setCookie, removeCookie } from "./cookies.js";

const KEY = "br-dev-user";

const isDevAuth = () => conf.useMocks || !conf.userPoolId;

const getDevUser = () => getCookie(KEY);

const setDevUser = (value) => {
    if (value) setCookie(KEY, value);
    else removeCookie(KEY);
};

export { isDevAuth, getDevUser, setDevUser };