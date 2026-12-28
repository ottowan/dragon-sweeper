import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/kanit/latin-400.css";
import "@fontsource/kanit/latin-600.css";
import "@fontsource/kanit/latin-800.css";
import "@fontsource/kanit/thai-400.css";
import "@fontsource/kanit/thai-600.css";
import "@fontsource/kanit/thai-800.css";
import "./style.css";
import App from "./App";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
