import React,{useState} from "react";
import {reviewTrade,type TradeSource} from "../../api/trade-review";
import type {Sections} from "../../api/account-sync";
import {marketCatalogue,marketItemUrl} from "../../api/page-context";
import type {GoalProfile} from "../../api/goal-profile";
import type {JumpGuide} from "../../api/jump-guide";
const dollars=(n:number|undefined)=>n===undefined?"Unavailable":(n<0?"−$":"$")+Math.abs(n).toLocaleString();
type Props={core:Sections;extra:Sections;jump:JumpGuide;profile:GoalProfile;now:number;itemId:number;inline?:boolean};
export function TradeReview(props:Props){
 const {core,extra,jump,profile,now,itemId,inline=false}=props;
 const [source,setSource]=useState<TradeSource>("market"),[quantity,setQuantity]=useState("1"),[resale,setResale]=useState("");
 const r=reviewTrade(core,extra,jump,profile,itemId,now,{source,quantity:Number(quantity),resale:resale.trim()?Number(resale):undefined});
 const label=inline?"tcx-search":"tc-label",input=inline?"":"tc-input",line=inline?"tcx-lookup-head":"tc-health-row";
 const row=(name:string,value:string)=><div className={line}><span>{name}</span><strong>{value}</strong></div>;
 return <details className={inline?"tcx-details":"tc-advanced"}><summary>Trade break-even &amp; risk</summary>
 <small>Manual scenario, standard 5% item-market sale tax. No anonymous fee, sale probability or guaranteed execution assumed. Item variants and quality may differ from the lowest listing.</small>
 <label className={label}>Source<select aria-label="Trade source" className={input} value={source} onChange={e=>setSource(e.target.value as TradeSource)}><option value="market">Market quote</option>{r.shopBuy!==undefined&&<option value="shop">Local shop (catalogue)</option>}{r.owned!==undefined&&<option value="owned">Owned items</option>}</select></label>
 <label className={label}>Quantity<input aria-label="Quantity" className={input} min="1" max={r.maxQuantity??10000} type="number" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
 <label className={label}>Hypothetical resale price each<input aria-label="Hypothetical resale price each" className={input} min="1" type="number" placeholder={r.quote?.price.toString()??"Recent listing needed"} value={resale} onChange={e=>setResale(e.target.value)}/></label>
 {r.quote&&row("Lowest observed listing",dollars(r.quote.price)+" × "+r.quote.quantity.toLocaleString()+" · "+new Date(r.quote.at).toLocaleTimeString())}
 {row("Discretionary cash",dollars(r.walletAvailable))}{r.maxQuantity!==undefined&&row(source==="shop"?"Budget limit (not shop stock)":"Observed maximum units",r.maxQuantity.toLocaleString())}
 {r.status==="scenario"?<>{r.cost!==undefined&&row("Purchase cost",dollars(r.cost))}{row("Estimated sale tax",dollars(r.fee))}{row("Sale proceeds (if sold)",dollars(r.netSale))}
 {r.profit!==undefined&&<>{row("Scenario profit / loss",dollars(r.profit))}{row("Break-even per unit",dollars(r.breakEven))}{row("Profit / loss at 10% lower resale",dollars(r.stressProfit))}</>}
 {source==="owned"&&r.shopSell!==undefined&&row("Catalogue local shop payout",dollars(r.shopSell*r.quantity))}</>:<small role="status">{r.reason}</small>}
 {r.status==="scenario"&&<small>{r.reason} Check the actual market/shop manually before acting.</small>}
 </details>;
}
export function TradeReviewPanel({core,extra,jump,profile,now}:{core:Sections;extra:Sections;jump:JumpGuide;profile:GoalProfile;now:number}){
 const items=marketCatalogue(extra,now).filter(i=>extra["quote:"+i.id]?.ok),[selected,setSelected]=useState<number>();
 const item=items.find(i=>i.id===selected)??items[0];
 return <section className="tc-intel-card"><div className="tc-intel-heading"><strong>Trade review</strong><span>Cached quotes only</span></div>{item?<><label className="tc-label">Quoted item<select aria-label="Quoted item" className="tc-input" value={item.id} onChange={e=>setSelected(Number(e.target.value))}>{items.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></label><TradeReview key={item.id} core={core} extra={extra} jump={jump} profile={profile} now={now} itemId={item.id}/><a href={marketItemUrl(item.id)} target="_blank" rel="noreferrer">Review market ↗</a></>:<small>No current quoted catalogue items. Open an item market page or wait for scheduled sync.</small>}</section>;
}
