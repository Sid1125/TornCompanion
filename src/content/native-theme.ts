import {useEffect,useState} from "react";
import type {CompanionTheme} from "../api/account-settings";
/** Local style matching only, on a visible and focused manually opened Torn
 * page. Never read text or game state, persist/transmit, or produce alerts. */
export function nativeTheme():CompanionTheme{
 if(document.visibilityState!=="visible"||!document.hasFocus())return "native";
 const root=document.documentElement;
 const scheme=getComputedStyle(root).colorScheme.trim();
 if(scheme==="light"||scheme==="dark")return scheme;
 const color=getComputedStyle(document.body??root).backgroundColor;
 const match=color.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
 if(!match||match[4]!==undefined&&Number(match[4])<0.8)return "native";
 const luminance=(0.2126*Number(match[1])+0.7152*Number(match[2])+0.0722*Number(match[3]))/255;
 return luminance>.6?"light":luminance<.4?"dark":"native";
}
export function useCompanionTheme(theme:CompanionTheme,workspace:boolean){
 const [resolved,setResolved]=useState<CompanionTheme>("native");
 useEffect(()=>{if(workspace||theme!=="native")return;
  const update=()=>{if(document.visibilityState==="visible"&&document.hasFocus())setResolved(nativeTheme());};
  update();const media=matchMedia("(prefers-color-scheme: light)");media.addEventListener("change",update);
  const observer=new MutationObserver(update);observer.observe(document.documentElement,{attributes:true,attributeFilter:["class","style","data-theme"]});
  if(document.body)observer.observe(document.body,{attributes:true,attributeFilter:["class","style","data-theme"]});
  window.addEventListener("focus",update);document.addEventListener("visibilitychange",update);
  return()=>{observer.disconnect();media.removeEventListener("change",update);window.removeEventListener("focus",update);document.removeEventListener("visibilitychange",update);};
 },[theme,workspace]);
 return theme==="native"&&!workspace?resolved:theme;
}
