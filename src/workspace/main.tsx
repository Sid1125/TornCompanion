import React from "react";
import { createRoot } from "react-dom/client";

function Workspace() {
  return <main style={{fontFamily:"system-ui",padding:24}}>
    <h1>Torn Companion</h1>
    <p>Workspace shell. Open Torn to see the in-game HUD.</p>
  </main>;
}

createRoot(document.getElementById("root")!).render(<Workspace />);