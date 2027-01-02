import React from "react";
import { createRoot } from "react-dom/client";
import { CompanionHud } from "./hud/CompanionHud";
import css from "./styles.css?inline";
const ROOT_ID = "torn-companion-root";
function mount() {
  if (document.getElementById(ROOT_ID)) return;
  const host = document.createElement("div");
  host.id = ROOT_ID;
  host.style.cssText = "position:fixed;inset:0;z-index:2147483000;pointer-events:none";
  const shadow = host.attachShadow({mode:"closed"});
  const style=document.createElement("style");style.textContent=css;
  const root=document.createElement("div");shadow.append(style,root);
  document.documentElement.appendChild(host);
  createRoot(root).render(<CompanionHud />);
}
mount();
