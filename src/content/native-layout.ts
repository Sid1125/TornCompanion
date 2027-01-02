/** Structural placement only. The selectors below describe live Torn shell/root
 * boundaries observed on 2027-01-02; no generated hashes or page data. Choose a
 * unique visible main shell and insert outside native React/control trees. */
import type {PageKind} from "../api/page-context";
export type AdapterId="legacy-heading"|"native-root";
export type MountReason="disabled"|"module-disabled"|"unsupported-route"|"inactive"|"waiting-shell"|"ambiguous-shell"|"waiting-anchor"|"ambiguous-anchor"|"unsafe-placement"|"duplicate-host"|"mounted";
export interface MountDiagnostic{kind?:PageKind;reason:MountReason;adapter?:AdapterId}
export interface Placement{shell:HTMLElement;scope:HTMLElement;anchor:HTMLElement;position:"beforebegin"|"afterend";adapter:AdapterId}
interface Layout {root?:string; legacy?:string; marker?:string}
/** Direct children of the actual .content-wrapper, except explicitly observed
 * contained title wrappers. All modules have a conservative legacy-heading
 * path for older and alternate Torn layouts. Other players' rows are excluded. */
const LAYOUTS:Record<PageKind,Layout>={
 home:{root:":scope > .content.m-top10"},
 gym:{root:":scope > #gymroot"},
 items:{root:":scope > .main-items-cont-wrap",legacy:":scope > .main-items-cont-wrap > .content-title"},
 market:{root:":scope > #item-market-root"},
 bank:{root:":scope > .invest-wrap"},
 stocks:{root:":scope > #stockmarketroot"},
 awards:{root:":scope > #awards-root"},
 education:{root:":scope > #education-root"},
 crimes:{root:":scope > #react-root",marker:":scope > .crimes-app"},
 missions:{root:":scope > #missionsMainContainer"},
 faction:{root:":scope > #factions",legacy:":scope > #factions > .content-title"},
 travel:{root:":scope > #travel-root"},
 museum:{},
 points:{root:":scope > #points-building-root"},
 company:{root:":scope > .company-wrap"},
 racing:{root:":scope > #racingMainContainer"},
 hospital:{root:":scope > .userlist-wrapper.hospital-list-wrapper"},
 jail:{root:":scope > .userlist-wrapper"},
};
const modernRootPreferred=new Set<PageKind>(["market","stocks","awards","education","crimes","travel","points","racing"]);
const SHELL="#mainContainer > .content-wrapper, #mainContainer > main, #mainContainer > [role=main]";
const BLOCKED="form,button,a,[role=button],[role=dialog],[role=link],[role=tablist],nav,aside,header,[contenteditable=true],[hidden],[aria-hidden=true],#sidebar,#sidebarroot,#torn-companion-root,#torn-companion-inline,[data-tc-native-badge]";
export const activePage=()=>document.visibilityState==="visible"&&document.hasFocus();
export function visibleStructure(el:HTMLElement){
 if(!el.isConnected||el.closest(BLOCKED)||!el.getClientRects().length)return false;
 if(typeof el.checkVisibility==="function"&&!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
 const s=getComputedStyle(el);return s.visibility==="visible"&&s.display!=="none"&&Number(s.opacity)>0;
}
function safeParent(el:HTMLElement){
 const parent=el.parentElement;if(!parent||parent.closest(BLOCKED)||!visibleStructure(parent))return false;
 const s=getComputedStyle(parent);
 return !s.display.includes("grid")&&!s.display.includes("table")&&!((s.display==="flex"||s.display==="inline-flex")&&s.flexDirection.startsWith("row"));
}
export function nativePlacement(kind:PageKind):{placement?:Placement;reason:MountReason}{
 if(!activePage())return {reason:"inactive"};
 const shells=Array.from(document.querySelectorAll<HTMLElement>(SHELL)).filter(visibleStructure);
 if(shells.length!==1)return {reason:shells.length?"ambiguous-shell":"waiting-shell"};
 const shell=shells[0],layout=LAYOUTS[kind];
 const roots=layout.root?Array.from(shell.querySelectorAll<HTMLElement>(layout.root)).filter(el=>visibleStructure(el)&&(!layout.marker||!!el.querySelector(layout.marker))):[];
 if(roots.length>1)return {reason:"ambiguous-anchor"};
 const root=roots[0];
 const titles=Array.from(shell.querySelectorAll<HTMLElement>([":scope > .content-title",layout.legacy].filter(Boolean).join(", "))).filter(visibleStructure);
 if(titles.length>1)return {reason:"ambiguous-anchor"};
 const title=titles[0];
 if(root&&modernRootPreferred.has(kind)&&safeParent(root))return {reason:"mounted",placement:{shell,scope:root,anchor:root,position:"beforebegin",adapter:"native-root"}};
 if(title&&safeParent(title))return {reason:"mounted",placement:{shell,scope:root??shell,anchor:title,position:"afterend",adapter:"legacy-heading"}};
 // The native root is a sibling, never a descendant of a framework-owned
 // app, native form, tab list or TornTools/CAT container.
 if(root&&safeParent(root))return {reason:"mounted",placement:{shell,scope:root,anchor:root,position:"beforebegin",adapter:"native-root"}};
 return {reason:title||root?"unsafe-placement":"waiting-anchor"};
}
