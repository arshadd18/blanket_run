import React from "react";
import ReactDOM from "react-dom/client";
import { Amplify } from "aws-amplify";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { CookieStorage } from "aws-amplify/utils";
import conf from "./conf/conf.js";
import App from "./App.jsx";
import "./index.css";
import "leaflet/dist/leaflet.css";

if (conf.userPoolId) {
  Amplify.configure({ Auth: { Cognito: { userPoolId: conf.userPoolId, userPoolClientId: conf.userPoolClientId } } });
  // Keep Cognito tokens in cookies instead of localStorage. They are still sent as Authorization: Bearer,
  // because API Gateway's Cognito check only reads that header.
  cognitoUserPoolsTokenProvider.setKeyValueStorage(
    new CookieStorage({ path: "/", sameSite: "strict", secure: location.protocol === "https:", expires: 30 }),
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);