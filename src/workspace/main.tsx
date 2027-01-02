import React from "react";
import { createRoot } from "react-dom/client";
import { CompanionHud } from "../content/hud/CompanionHud";
import "../content/styles.css";
document.documentElement.classList.add("tc-workspace-page");
createRoot(document.getElementById("root")!).render(<CompanionHud workspace />);
