import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./store.jsx";
import { CompareProvider } from "./compare-context.jsx";
import "./style.css";
import "./features.css";
import "./customer-experience.css";
import "./bakery.css";
import "./marketplace.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <CompareProvider><App /></CompareProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

import "./visual-studio.css";
