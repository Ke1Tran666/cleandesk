import React from "react";
import ReactDOM from "react-dom/client";
import { applyThemeToDocument, getInitialStoredTheme } from "@/lib/theme";
import App from "./App";
import "./index.css";

applyThemeToDocument(getInitialStoredTheme());

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
