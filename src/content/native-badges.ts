/** No network, storage, game-state subscriptions, automatic actions or DOM data
 * transmission. Matching is local to an explicitly supported active route.
 * Fail closed for ambiguous names, interactive ancestors and hidden layouts. */
import {pageKind,marketItemId,type PageKind,type ContextView} from "../api/page-context";
import type {NativeBadge} from "../api/native-badges";
import themeCss from "./theme.css?inline";
import type {CompanionTheme} from "../api/account-settings";
const marker="data-tc-native-badge";
const normalized=(s:string)=>s.trim().replace(/\s+/g," ");
const ROW="li,tr,[role=row],article,[role=listitem],section";
const LABEL="h2,h3,h4,h5,h6,[role=heading],th[scope=row],a[href],dt";
const interactive="button,input,select,textarea,form,[role=button],[role=dialog],[role=link],[onclick],[contenteditable=true]";
function visible(el:HTMLElement){
 if(!el.isConnected||el.closest("[hidden],[aria-hidden=true],"+interactive)||!el.getClientRects().length)return false;
 if(typeof el.checkVisibility==="function"&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
 const s=getComputedStyle(el),r=el.getBoundingClientRect();
 // DOM text is read only for actually visible labels on the focused page.
 return s.visibility==="visible"&&s.display!=="none"&&Number(s.opacity)>0&&r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;
}
function labelOf(el:HTMLElement){
 // Read no descendant text/attributes from hidden controls, inputs, native
 // state or unrelated page regions. Leaf visible label only.
 if(Array.from(el.children).some(c=>!c.hasAttribute(marker)))return;
 const label=Array.from(el.childNodes).filter(x=>x.nodeType===Node.TEXT_NODE).map(x=>x.textContent??"").join("");
 if(!label||label.length>160)return;return normalized(label);
}
export function mountNativeBadges(kind:PageKind,read:()=>NativeBadge[],open:(view:ContextView)=>void,theme:()=>CompanionTheme=()=>"dark"){
 let stopped=false,timer:number|undefined;const items=new Map<HTMLElement,{host:HTMLSpanElement;row:NativeBadge;text:HTMLElement;button:HTMLButtonElement}>();
 function clear(){for(const x of items.values())x.host.remove();items.clear();}
 function active(){return !stopped&&document.visibilityState==="visible"&&document.hasFocus()&&pageKind(location.href)===kind;}
 function update(){
  timer=undefined;if(!active()){clear();return;}
  const roots=document.querySelectorAll<HTMLElement>("#mainContainer main, #mainContainer [role=main], #mainContainer .content-wrapper, main[role=main]");
  const root=Array.from(roots).find(r=>r.getClientRects().length>0);if(!root){clear();return;}
  const model=read(),names=new Map(model.map(m=>[normalized(m.label),m])),candidates=new Map<NativeBadge,HTMLElement[]>();
  if(!model.length){clear();return;}
  // Bounded candidate set, no observation of attributes or native state.
  for(const el of Array.from(root.querySelectorAll<HTMLElement>(LABEL)).slice(0,600)){
   if(!active()){clear();return;}
   if(!visible(el)||el.closest("["+marker+"],#torn-companion-inline,#torn-companion-root"))continue;
   const row=el.closest(ROW);if(!row||row===root||!root.contains(row))continue;
   const label=labelOf(el);if(!label)continue;
   const m=names.get(label);if(!m)continue;
   // Only a canonical market item link can be resolved by URL. Other links
   // are not read, and no DOM-derived ID is passed to an API request.
   if(el instanceof HTMLAnchorElement){
    if(kind!=="items"&&kind!=="market")continue;
    if(m.itemId===undefined||marketItemId(el.href)!==m.itemId)continue;
   }
   const target=el instanceof HTMLTableCellElement?el:el.parentElement;
   if(!target||target.closest(interactive+",a")||target.closest(ROW)!==row&&target!==row)continue;
   const style=getComputedStyle(target);if(style.display==="flex"&&style.flexDirection==="row"||style.display.includes("grid")||style.display==="table-row")continue;
   const list=candidates.get(m)??[];list.push(el);candidates.set(m,list);
  }
  const desired=new Map<HTMLElement,NativeBadge>();
  for(const [m,els] of candidates)if(els.length===1&&desired.size<30)desired.set(els[0],m);
  for(const [el,item] of items)if(!desired.has(el)||!item.host.isConnected||item.row.id!==desired.get(el)?.id){item.host.remove();items.delete(el);}
  for(const [el,m] of desired){
   const existing=items.get(el);
   if(existing){existing.text.parentElement?.setAttribute("data-theme",theme());existing.text.parentElement?.classList.toggle("warn",!!m.warn);if(existing.row.text!==m.text||existing.row.detail!==m.detail){existing.text.textContent=m.text;existing.button.title=m.detail;existing.button.setAttribute("aria-label","Review "+m.label+" in Companion. "+m.detail);existing.row=m;}continue;}
   const host=document.createElement("span");host.setAttribute(marker,"");host.style.cssText="display:block;max-width:100%;min-width:0;box-sizing:border-box;margin:3px 0 4px;position:static;";
   const shadow=host.attachShadow({mode:"closed"}),style=document.createElement("style"),wrap=document.createElement("span"),text=document.createElement("span"),button=document.createElement("button");
   style.textContent=themeCss+":host{all:initial;display:block;max-width:100%}.tc-native{display:inline-flex;max-width:100%;box-sizing:border-box;gap:6px;align-items:center;flex-wrap:wrap;padding:3px 8px;border:1px solid var(--tc-line);border-left:2px solid var(--tc-accent);background:var(--tc-surface);color:var(--tc-text);font:12px/1.4 var(--tc-font);border-radius:4px;overflow-wrap:anywhere}.tc-native.warn{border-left-color:var(--tc-warn);background:var(--tc-warn-bg);color:var(--tc-warn)}button{font:inherit;font-weight:650;color:var(--tc-link);background:none;border:0;padding:2px 4px;cursor:pointer;border-radius:3px}button:focus-visible{outline:2px solid var(--tc-focus);outline-offset:1px}";
   wrap.className="tc-native"+(m.warn?" warn":"");wrap.setAttribute("data-theme",theme());text.textContent=m.text;button.type="button";button.textContent="Companion ↗";button.title=m.detail;button.setAttribute("aria-label","Review "+m.label+" in Companion. "+m.detail);
   // Stop bubbling into native rows, which may have delegated click handlers.
   for(const type of ["click","pointerdown","pointerup","keydown","keyup"])host.addEventListener(type,e=>e.stopPropagation());button.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(active())open(m.view);});
   wrap.append(text,button);shadow.append(style,wrap);
   if(el instanceof HTMLTableCellElement)el.append(host);else el.insertAdjacentElement("afterend",host);
   items.set(el,{host,row:m,text,button});
  }
 }
 function schedule(){if(!active()){clear();return;}if(timer===undefined)timer=window.setTimeout(update,120);}
 const observer=new MutationObserver(records=>{if(records.some(r=>!Array.from(r.addedNodes).concat(Array.from(r.removedNodes)).every(n=>n instanceof Element&&n.hasAttribute(marker))))schedule();});
 observer.observe(document.documentElement,{childList:true,subtree:true});
 const onBlur=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;clear();};
 window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule);window.addEventListener("focus",schedule);window.addEventListener("blur",onBlur);
 document.addEventListener("visibilitychange",schedule);window.addEventListener("popstate",schedule);window.addEventListener("hashchange",schedule);
 const tick=window.setInterval(schedule,1000);schedule();
 return ()=>{stopped=true;onBlur();observer.disconnect();clearInterval(tick);window.removeEventListener("scroll",schedule);window.removeEventListener("resize",schedule);window.removeEventListener("focus",schedule);window.removeEventListener("blur",onBlur);document.removeEventListener("visibilitychange",schedule);window.removeEventListener("popstate",schedule);window.removeEventListener("hashchange",schedule);};
}
