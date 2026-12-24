import React from "react";
import ReactDOM from "react-dom/client";
import { Resume } from "./resume/Resume";
import { initClarity } from "@/utils/clarity";
import "./site/contour.css";
import "./resume/resume.css";

initClarity();

ReactDOM.createRoot(document.getElementById("resume-root")).render(
  <React.StrictMode>
    <Resume />
  </React.StrictMode>,
);
