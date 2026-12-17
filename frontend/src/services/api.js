// One axios instance for the whole app (same idea as BookHub's api.js).
// Cognito handles token refresh, so there is no refresh-token interceptor any more.
import axios from "axios";
import { fetchAuthSession } from "aws-amplify/auth";
import conf from "../conf/conf.js";

const api = axios.create({ baseURL: conf.apiURL });

api.interceptors.request.use(async (config) => {
  if (conf.devUser && !conf.userPoolId) {
    config.headers["x-dev-user"] = conf.devUser; // local backend without Cognito
    return config;
  }
  const { tokens } = await fetchAuthSession();
  if (tokens?.idToken) config.headers.Authorization = `Bearer ${tokens.idToken.toString()}`;
  return config;
});

// Unwrap { success, message, data } so services return data directly.
// Errors keep the API's { code, message, details } on error.api.
api.interceptors.response.use(
  (res) => res.data?.data,
  (err) => {
    err.api = err.response?.data || { code: "NETWORK", message: "Network error" };
    return Promise.reject(err);
  },
);

export default api;
