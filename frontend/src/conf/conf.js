const conf = {
    apiURL: import.meta.env.VITE_API_URL,
    wsURL: import.meta.env.VITE_WS_URL,
    userPoolId: import.meta.env.VITE_USER_POOL_ID,
    userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID,
    useMocks: import.meta.env.VITE_USE_MOCKS === "true",
};

export default conf;
