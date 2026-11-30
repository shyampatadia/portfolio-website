import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./site/Site";
import { initClarity } from "@/utils/clarity";

initClarity();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
