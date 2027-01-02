/** No network, storage, game-state subscriptions, automatic actions or DOM data
 * transmission. Matching is local to an explicitly supported active route.
 * Fail closed for ambiguous labels, interactive ancestors and unsafe layouts. */
import {pageKind,marketItemId,type PageKind,type ContextView} from "../api/page-context";
import type {NativeBadge} from "../api/native-badges";
import themeCss from "./theme.css?inline";
import type {CompanionTheme} from "../api/account-settings";
import {activePage} from "./native-layout";
export type BadgeStatus="waiting-panel"|"disabled"|"disconnected"|"inactive"|"panel-only"|"no-evidence"|"no-match"|"unsafe-row"|"ambiguous"|"attached";
const marker="data-tc-native-badge";
const normalized=(s:string)=>s.trim().replace(/\s+/g," ");
const ROW="li,tr,[role=row],article,[role=listitem],section";
const LABEL="h2,h3,h4,h5,h6,[role=heading],th[scope=row],a[href],dt";
const interactive="button,input,select,textarea,form,[role=button],[role=dialog],[role=link],[role=tab],[role=tablist],[onclick],[contenteditable=true]";
const panelOnly=new Set<PageKind>(["home","company","points","hospital","jail"]);
/** Specific semantic CSS module prefixes actually observed on real Torn.
 * Generated suffixes are deliberately not hardcoded. Generic semantic labels
 * are retained for legacy/alternate layouts inside the verified page scope. */
const special:Partial<Record<PageKind,string>>={
 market:'li > [class^="itemTile___"] [class^="name___"]',
 awards:'li[class^="honor___"] .honor-text:not(.honor-text-svg),li[class^="honor___"] p[class^="description___"]',
 stocks:'li[class^="stockName___"] > [class^="nameContainer___"]',
};
function visible(el:HTMLElement){
 if(!el.isConnected||el.closest("[hidden],[aria-hidden=true],"+interactive)||!el.getClientRects().length)return false;
 if(typeof el.checkVisibility==="function"&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
 const s=getComputedStyle(el),r=el.getBoundingClientRect();
 // Read only actually visible labels on the focused page, never hidden
 // accessibility mirrors, SVG glyph reconstruction or tooltip attributes.
 return s.visibility==="visible"&&s.display!=="none"&&Number(s.opacity)>0&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
}
function labelOf(el:HTMLElement,stockName:boolean){
 // Direct text nodes only; ignore our own marker and the observed TornTools
 // acronym decoration on the stock name container without reading its text.
 if(Array.from(el.children).some(c=>!c.hasAttribute(marker)&&!(stockName&&c.matches("span.tt-acronym"))))return;
 const label=Array.from(el.childNodes).filter(x=>x.nodeType===Node.TEXT_NODE).map(x=>x.textContent??"").join("");
 if(!label||label.length>160)return;return normalized(label);
}
type Target={anchor:HTMLElement;position:"afterend"|"beforeend";parent:HTMLElement};
function targetFor(el:HTMLElement,row:HTMLElement,kind:PageKind):Target|undefined{
 let anchor=el,position:Target["position"]="afterend";
 if(el instanceof HTMLTableCellElement)position="beforeend";
 // Real gym title sits beside a native value in a flex row; use the outer
 // title block only if its containing stat row can safely grow vertically.
 else if(kind==="gym"&&el.matches('h3[class^="title___"]')&&el.parentElement?.matches('[class^="propertyTitle___"]'))anchor=el.parentElement;
 // Avoid adding another direct stock cell to the horizontal price grid.
 else if(kind==="stocks"&&el.matches('[class^="nameContainer___"]'))position="beforeend";
 const parent=position==="beforeend"?anchor:anchor.parentElement;
 if(!parent||parent.closest(interactive+",a")||(!row.contains(parent)&&parent!==row)||parent.closest(ROW)!==row&&parent!==row)return;
 const style=getComputedStyle(parent);
 if((style.display==="flex"||style.display==="inline-flex")&&style.flexDirection.startsWith("row")||style.display.includes("grid")||style.display==="table-row"||["hidden","clip"].includes(style.overflowY))return;
 return {anchor,position,parent};
}
export function mountNativeBadges(kind:PageKind,scope:HTMLElement,read:()=>NativeBadge[],open:(view:ContextView)=>void,theme:()=>CompanionTheme=()=>"dark",report:(state:BadgeStatus)=>void=()=>{}){
 if(panelOnly.has(kind)){report("panel-only");return;}
 let stopped=false,timer:number|undefined;const items=new Map<HTMLElement,{host:HTMLSpanElement;row:NativeBadge;text:HTMLElement;button:HTMLButtonElement}>();
 function clear(){for(const x of items.values())x.host.remove();items.clear();}
 function active(){return !stopped&&scope.isConnected&&activePage()&&pageKind(location.href)===kind;}
 function update(){
  timer=undefined;if(!active()){clear();report("inactive");return;}
  const model=read(),names=new Map<string,NativeBadge[]>(),descriptions=new Map<string,NativeBadge[]>();
  for(const m of model){for(const key of new Set([m.label,...(m.aliases??[])].map(normalized)))names.set(key,[...(names.get(key)??[]),m]);if(kind==="awards"&&m.description){const k=normalized(m.description);descriptions.set(k,[...(descriptions.get(k)??[]),m]);}}
  if(!model.length){clear();report("no-evidence");return;}
  const candidates=new Map<NativeBadge,Map<HTMLElement,{el:HTMLElement;target:Target}>>();const seenRows=new Map<NativeBadge,Set<HTMLElement>>();let unsafe=false,ambiguous=false;
  const selector=[special[kind],LABEL].filter(Boolean).join(",");
  // Bound scanning to the verified page scope. Focus is checked before each
  // text read; no game data is exported or passed to the API.
  for(const el of Array.from(scope.querySelectorAll<HTMLElement>(selector)).slice(0,600)){
   if(!active()){clear();report("inactive");return;}
   if(!visible(el)||el.closest("["+marker+"],#torn-companion-inline,#torn-companion-root"))continue;
   const row=el.closest<HTMLElement>(ROW);if(!row||row===scope||!scope.contains(row))continue;
   const label=labelOf(el,kind==="stocks"&&el.matches('[class^="nameContainer___"]'));if(!label)continue;
   const desc=kind==="awards"&&el.matches('p[class^="description___"]');
   const matches=(desc?descriptions:names).get(label);if(!matches)continue;
   if(matches.length!==1){ambiguous=true;continue;}const m=matches[0];
   if(el instanceof HTMLAnchorElement){
    if(kind!=="items"&&kind!=="market")continue;
    if(m.itemId===undefined||marketItemId(el.href)!==m.itemId)continue;
   }
   const seen=seenRows.get(m)??new Set<HTMLElement>();seen.add(row);seenRows.set(m,seen);
   const target=targetFor(el,row,kind);if(!target){unsafe=true;continue;}
   // Different visible labels in the same verified row represent the same
   // item; duplicates across distinct rows remain ambiguous.
   const list=candidates.get(m)??new Map();if(!list.has(row))list.set(row,{el,target});candidates.set(m,list);
  }
  const desired=new Map<HTMLElement,{m:NativeBadge;target:Target}>();
  for(const [m,rows] of candidates){if(rows.size!==1||seenRows.get(m)?.size!==1){ambiguous=true;continue;}if(desired.size<30){const {el,target}=rows.values().next().value!;desired.set(el,{m,target});}}
  for(const [el,item] of items){const wanted=desired.get(el);if(!wanted||!item.host.isConnected||item.host.parentElement!==wanted.target.parent||item.row.id!==wanted.m.id){item.host.remove();items.delete(el);}}
  for(const [el,{m,target}] of desired){
   const existing=items.get(el);
   if(existing){existing.text.parentElement?.setAttribute("data-theme",theme());existing.text.parentElement?.classList.toggle("warn",!!m.warn);if(existing.row.text!==m.text||existing.row.detail!==m.detail){existing.text.textContent=m.text;existing.button.title=m.detail;existing.button.setAttribute("aria-label","Review "+m.label+" in Companion. "+m.detail);existing.row=m;}continue;}
   if(!active())break;
   const host=document.createElement("span");host.setAttribute(marker,"");host.style.cssText="display:block;max-width:100%;min-width:0;box-sizing:border-box;margin:3px 0 4px;position:static;";
   const shadow=host.attachShadow({mode:"closed"}),style=document.createElement("style"),wrap=document.createElement("span"),text=document.createElement("span"),button=document.createElement("button");
   style.textContent=themeCss+":host{all:initial;display:block;max-width:100%}.tc-native{display:inline-flex;max-width:100%;box-sizing:border-box;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 8px;border:0;border-bottom:1px solid var(--tc-line);background:var(--tc-bg);color:var(--tc-text);font:12px/1.4 var(--tc-font);border-radius:0;overflow-wrap:anywhere}.tc-native.warn{color:var(--tc-warn)}button{font:inherit;font-weight:650;color:var(--tc-link);background:none;border:0;padding:2px 4px;cursor:pointer;border-radius:3px}button:focus-visible{outline:2px solid var(--tc-focus);outline-offset:1px}";
   wrap.className="tc-native"+(m.warn?" warn":"");wrap.setAttribute("data-theme",theme());text.textContent=m.text;button.type="button";button.textContent="Companion ↗";button.title=m.detail;button.setAttribute("aria-label","Review "+m.label+" in Companion. "+m.detail);
   for(const type of ["click","pointerdown","pointerup","keydown","keyup"])host.addEventListener(type,e=>e.stopPropagation());button.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(active())open(m.view);});
   wrap.append(text,button);shadow.append(style,wrap);
   target.anchor.insertAdjacentElement(target.position,host);
   items.set(el,{host,row:m,text,button});
  }
  report(items.size?"attached":ambiguous?"ambiguous":unsafe?"unsafe-row":"no-match");
 }
 function schedule(){if(!active()){clear();report("inactive");return;}if(timer===undefined)timer=window.setTimeout(update,120);}
 const observer=new MutationObserver(records=>{if(records.some(r=>!Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).every(n=>n instanceof Element&&n.hasAttribute(marker))))schedule();});
 observer.observe(scope,{childList:true,subtree:true});
 const onBlur=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;clear();report("inactive");};
 window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule);window.addEventListener("focus",schedule);window.addEventListener("blur",onBlur);
 document.addEventListener("visibilitychange",schedule);window.addEventListener("popstate",schedule);window.addEventListener("hashchange",schedule);
 const tick=window.setInterval(()=>{if(activePage())schedule();},1000);schedule();
 return ()=>{stopped=true;onBlur();observer.disconnect();clearInterval(tick);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);window.removeEventListener("focus",schedule);window.removeEventListener("blur",onBlur);document.removeEventListener("visibilitychange",schedule);window.removeEventListener("popstate",schedule);window.removeEventListener("hashchange",schedule);};
}
