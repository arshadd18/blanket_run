import React from "react";
import ReactDOM from "react-dom/client";
import { Amplify } from "aws-amplify";
import conf from "./conf/conf.js";
import App from "./App.jsx";
import "./index.css";
import "leaflet/dist/leaflet.css";

if (conf.userPoolId) {
  Amplify.configure({ Auth: { Cognito: { userPoolId: conf.userPoolId, userPoolClientId: conf.userPoolClientId } } });
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
