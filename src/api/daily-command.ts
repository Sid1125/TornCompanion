export interface DailySignals {
  energy?: number; energyMax?: number; nerve?: number; nerveMax?: number;
  cooldowns?: Array<{ name: string; remainingSeconds: number }>;
  goals?: Array<{ name: string; remaining: number; priority?: number }>;
  reminders?: Array<{ name: string; dueAt: number; enabled: boolean }>;
  now?: number;
}
export interface DailyAction { id:string; title:string; reason:string; score:number; dueAt?:number; category:"bar"|"cooldown"|"goal"|"reminder"; confidence:"high"|"medium"|"low"; }
export function prioritiseDailyActions(input:DailySignals):DailyAction[]{
 const now=input.now??Date.now(); const out:DailyAction[]=[];
 if(typeof input.energy==="number"&&typeof input.energyMax==="number"&&input.energyMax>0){
  const pct=Math.max(0,Math.min(1,input.energy/input.energyMax));
  out.push({id:"energy",title:"Use or plan available energy",reason:`Energy is ${Math.round(pct*100)}% full.`,score:Math.round(30+pct*50),category:"bar",confidence:"high"});
 }
 if(typeof input.nerve==="number"&&typeof input.nerveMax==="number"&&input.nerveMax>0){
  const pct=Math.max(0,Math.min(1,input.nerve/input.nerveMax));
  out.push({id:"nerve",title:"Use available nerve",reason:`Nerve is ${Math.round(pct*100)}% full.`,score:Math.round(25+pct*45),category:"bar",confidence:"high"});
 }
 for(const c of input.cooldowns??[]) if(Number.isFinite(c.remainingSeconds)&&c.remainingSeconds<=3600&&c.remainingSeconds>=0)
  out.push({id:"cooldown:"+c.name,title:c.name+" cooldown",reason:c.remainingSeconds===0?"Available now.":`Ready in about ${Math.ceil(c.remainingSeconds/60)} min.`,score:c.remainingSeconds===0?85:Math.max(35,75-c.remainingSeconds/90),dueAt:now+c.remainingSeconds*1000,category:"cooldown",confidence:"high"});
 for(const g of input.goals??[]) if(Number.isFinite(g.remaining)&&g.remaining>0)
  out.push({id:"goal:"+g.name,title:"Progress: "+g.name,reason:`${g.remaining.toLocaleString()} remaining.`,score:Math.max(10,Math.min(90,g.priority??40)),category:"goal",confidence:"medium"});
 for(const r of input.reminders??[]) if(r.enabled)
  out.push({id:"reminder:"+r.name,title:r.name,reason:r.dueAt<=now?"Reminder due.":`Due ${new Date(r.dueAt).toLocaleString()}.`,score:r.dueAt<=now?95:Math.max(5,50-(r.dueAt-now)/3600000),dueAt:r.dueAt,category:"reminder",confidence:"high"});
 return out.sort((a,b)=>b.score-a.score);
}
