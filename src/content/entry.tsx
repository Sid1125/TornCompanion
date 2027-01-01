import React from "react";
import { createRoot } from "react-dom/client";
import { CompanionHud } from "./hud/CompanionHud";
import "./styles.css";

const ROOT_ID = "torn-companion-root";

function mount() {
  if (document.getElementById(ROOT_ID)) return;
  const host = document.createElement("div");
  host.id = ROOT_ID;
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.zIndex = "2147483000";
  host.style.pointerEvents = "none";
  document.documentElement.appendChild(host);
  createRoot(host).render(<CompanionHud />);
}

mount();