// Who is signed in while developing. Mocks or a local backend: a demo user picked on the login page.
// On AWS (user pool set): Cognito, through aws-amplify.
import conf from "../conf/conf.js";

const KEY = "br-dev-user";

const isDevAuth = () => conf.useMocks || !conf.userPoolId;

const getDevUser = () => localStorage.getItem(KEY) || "";

const setDevUser = (value) => {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
};

export { isDevAuth, getDevUser, setDevUser };
