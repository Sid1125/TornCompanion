"""Production worker in Chromium, native fetch intercepted (synthetic API).
Run same script with TC_BASELINE=1 and TC_DIST=baseline/dist for RC15.
No live account or key. Simulated clients use the same worker sender roles.
"""
import json, os, pathlib, time, mimetypes
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
DIST=pathlib.Path(os.environ.get("TC_DIST",ROOT/"dist")).resolve()
FIX=json.loads((ROOT/"fixtures/account.json").read_text())["responses"]
BASELINE=os.environ.get("TC_BASELINE")=="1"
WRAPPER=r"""
const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn)}});
const storage=()=>{const all={};return {get:async(keys)=>keys===null?{...all}:Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in all).map(k=>[k,all[k]])),set:async(v)=>Object.assign(all,v),remove:async(keys)=>{for(const k of Array.isArray(keys)?keys:[keys])delete all[k]},setAccessLevel:async()=>{}}};
const alarms=new Map(),onMessage=event(),id='fixture-extension';
globalThis.chrome={storage:{local:storage(),session:storage(),onChanged:event()},runtime:{id,getURL:p=>'chrome-extension://'+id+'/'+p,onMessage,onInstalled:event(),onStartup:event()},action:{onClicked:event()},tabs:{create:async()=>{}},alarms:{onAlarm:event(),getAll:async()=>Array.from(alarms.values()),clear:async n=>alarms.delete(n),create:async(name,info)=>alarms.set(name,{name,scheduledTime:info.when??Date.now()+300000})},notifications:{getAll:cb=>cb({}),clear:async()=>true,create:(_id,_options,cb)=>cb(),onClicked:event(),onButtonClicked:event()}};
let calls=0,messages=0,now=FIXTURE_TIME;
Date.now=()=>now;
const realFetch=globalThis.fetch;
globalThis.fetch=(...args)=>{calls++;return realFetch(...args)};
const send=(msg,url='chrome-extension://'+id+'/index.html')=>{messages++;return new Promise(resolve=>{if(!onMessage.listeners[0](msg,{id,url},value=>resolve(structuredClone(value))))resolve({rejected:true})})};
const baseline=BASE_MODE;
let mode=new URL(location.href).searchParams.get('mode');
const surfaces=['chrome-extension://'+id+'/index.html','https://www.torn.com/gym.php','https://www.torn.com/item.php','https://www.torn.com/page.php?sid=awards'];
const measure=async(name,fn)=>{const a=calls,m=messages,t=performance.now();const data=await fn();return {name,fetches:calls-a,messages:messages-m,latencyMs:Math.round(performance.now()-t),...data}};
const read=async(url)=>{if(baseline){const s=await send({type:'COMPANION_GET_STATUS'},url);const [c,e]=await Promise.all([send({type:'COMPANION_REFRESH',automatic:true},url),send({type:'COMPANION_ACCOUNT_SYNC',automatic:true},url)]);return {ready:c.data?.bars?.ok===true,extra:!!e.data?.itemCatalogue,updatedAt:c.updatedAt}}const r=await send({type:'COMPANION_SNAPSHOT',active:true},url);return {ready:r.snapshot?.core?.bars?.ok===true,extra:!!r.snapshot?.extras?.itemCatalogue,updatedAt:r.snapshot?.updatedAt,queued:r.health?.queued,metrics:r.health?.metrics?.reduce((a,x)=>({hits:a.hits+x.hits,misses:a.misses+x.misses,requests:a.requests+x.requests}),{hits:0,misses:0,requests:0})}};
try{
 await import('/worker.js');
 const rows=[];
 if(mode==='seed'){
  rows.push(await measure('cold connect and sync',async()=>{const r=await send({type:'COMPANION_SET_KEY',key:'FixtureOnly12345',remember:true});if(!r.ok)throw Error('connect failed');const c=await send({type:'COMPANION_REFRESH'});const e=await send({type:'COMPANION_ACCOUNT_SYNC'});return {ready:c.data?.bars?.ok,extra:!!e.data?.itemCatalogue,updatedAt:c.updatedAt}}));
  rows.push(await measure('four warm surfaces',async()=>({clients:await Promise.all(surfaces.map(read))})));
  rows.push(await measure('twenty category changes (no mount)',async()=>{for(let i=0;i<20;i++)await Promise.resolve();return {switches:20}}));
  rows.push(await measure('reload one surface',async()=>await read(surfaces[1])));
 }else{
  rows.push(await measure('worker + session restart, remembered connection',async()=>await read(surfaces[0])));
  if(!baseline){now+=31_000;rows.push(await measure('expiry, simultaneous clients',async()=>{await Promise.all(surfaces.map(read));for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,50));const s=await send({type:'COMPANION_SNAPSHOT'});if(s.snapshot?.core?.bars?.updatedAt===now)break}return {ready:(await send({type:'COMPANION_SNAPSHOT'})).snapshot?.core?.bars?.updatedAt===now}}));}
 }
 postMessage({rows,total:calls});
}catch(e){postMessage({error:e.name+': '+e.message})}
"""
def main():
 requests=[]
 stamp=int(time.time())//900*900+60
 def route_handler(route):
  u=urlsplit(route.request.url)
  if u.netloc=="companion.test":
   if u.path=="/":route.fulfill(status=200,content_type="text/html",body="<html><body>cache benchmark</body></html>")
   elif u.path=="/fixture-worker.js":route.fulfill(status=200,content_type="application/javascript",body=WRAPPER.replace("FIXTURE_TIME",str(stamp*1000)).replace("BASE_MODE",str(BASELINE).lower()))
   else:
    p=DIST/u.path.lstrip("/")
    if p.is_file() and DIST in p.resolve().parents:route.fulfill(status=200,content_type=mimetypes.guess_type(str(p))[0] or "application/javascript",body=p.read_bytes())
    else:route.abort()
   return
  if u.netloc=="api.torn.com":
   headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"authorization"}
   if route.request.method=="OPTIONS":route.fulfill(status=204,headers=headers,body="");return
   assert route.request.method=="GET" and route.request.headers.get("authorization")=="ApiKey FixtureOnly12345"
   k=u.path.removeprefix("/v2/");qs=parse_qs(u.query)
   assert "key" not in qs and "api_key" not in qs
   key=k+"?cat="+qs["cat"][0] if "cat" in qs and k!="torn/items" else k
   result=FIX.get(key,{"honors":[]} if k=="user/honors" else {"medals":[]} if k=="user/medals" else {"error":{"code":16}})
   if k=="user/personalstats":result={"personalstats":[{**r,"timestamp":int(qs.get("timestamp",[stamp])[0])} for r in FIX[k]["personalstats"]]}
   if k=="user/log":result={"log":[],"_metadata":{"links":{"next":None,"prev":None}}}
   requests.append(key)
   route.fulfill(status=200,headers=headers,content_type="application/json",body=json.dumps(result));return
  route.abort()
 with sync_playwright() as pw:
  opts={"headless":True,"args":["--no-sandbox"]}
  if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
  b=pw.chromium.launch(**opts);ctx=b.new_context();ctx.route("**/*",route_handler)
  page=ctx.new_page();page.goto("https://companion.test/")
  outputs=[]
  for mode in ["seed","restart"]:
   count=len(requests)
   result=page.evaluate("""mode=>new Promise((resolve,reject)=>{const w=new Worker('/fixture-worker.js?mode='+mode,{type:'module'});const t=setTimeout(()=>{w.terminate();reject(new Error('timeout'))},120000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data)};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message))}})""",mode)
   assert "error" not in result,result
   assert result["total"]==len(requests)-count,(result,len(requests)-count)
   outputs+=result["rows"]
  assert outputs[0]["ready"] and outputs[1]["clients"][0]["ready"],outputs
  if not BASELINE:
   assert outputs[1]["fetches"]==0 and outputs[3]["fetches"]==0 and outputs[4]["fetches"]==0,outputs
   assert outputs[4]["ready"] and outputs[4]["extra"],outputs
   assert outputs[5]["ready"] and outputs[5]["fetches"]==2,outputs
  print(json.dumps({"baseline":BASELINE,"totalInterceptedGETs":len(requests),"stages":outputs},indent=2))
  b.close()
if __name__=="__main__":main()
