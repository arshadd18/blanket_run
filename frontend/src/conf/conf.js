// Every env value the frontend reads, in one place.
const conf = {
  apiURL: import.meta.env.VITE_API_URL,
  wsURL: import.meta.env.VITE_WS_URL,
  userPoolId: import.meta.env.VITE_USER_POOL_ID,
  userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID,
  devUser: import.meta.env.VITE_DEV_USER, // local only
};

export default conf;
