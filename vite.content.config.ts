import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins:[react()],
  define:{"process.env.NODE_ENV":JSON.stringify("production")},
  build:{
    target:"es2022",emptyOutDir:false,copyPublicDir:false,
    lib:{entry:"src/content/entry.tsx",name:"TornCompanion",formats:["iife"],fileName:()=>"content.js"}
  }
});
