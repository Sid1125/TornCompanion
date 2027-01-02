"""Production MV3 worker bundle in native Chromium worker, scoped synthetic
minimal key, personal crime/race and chain evidence (no game network)."""
import json,mimetypes,os,time
from urllib.parse import urlsplit,parse_qs
from importlib.machinery import SourceFileLoader
from pathlib import Path
from playwright.sync_api import sync_playwright
base=SourceFileLoader("base_worker",str(Path(__file__).with_name("browser-worker-fixture.py"))).load_module()
WRAPPER=base.WRAPPER.split("try{\n await import")[0]+r"""
try{
 await import('/worker.js');
 const connect=await send({type:'COMPANION_SET_KEY',key:'FixtureOnly12345'});
 const core=await send({type:'COMPANION_REFRESH'});
 const status=await send({type:'COMPANION_GET_STATUS'});
 await send({type:'COMPANION_SETTINGS',settings:{...status.settings,activityLogs:false,budget:70,jumpMonitoring:false,alerts:{...status.settings.alerts,chain:true}}});
 const extra=await send({type:'COMPANION_ACCOUNT_SYNC'});
 const history=await send({type:'COMPANION_HISTORY',lease:connect.lease,action:'list',kind:'crimeStats'});
 const next=await send({type:'COMPANION_GET_STATUS'});
 await send({type:'COMPANION_SETTINGS',settings:{...next.settings,progressSync:false}});
 const disabled=await send({type:'COMPANION_ACCOUNT_SYNC'});
 const bad=await send({type:'COMPANION_HISTORY',lease:'old-account',action:'list',kind:'crimeStats'});
 postMessage({connect,core,extra,history,next,disabled,bad});
}catch(e){postMessage({error:e.name+': '+e.message})}
"""
def main():
    fixture=json.loads(json.dumps(base.FIX));now=int(time.time())
    user=fixture["key/info"]["info"]
    user["selections"]["user"]=["basic","bars","cooldowns","money","travel","crimes","races","racingrecords","personalstats"]
    user["selections"]["faction"]=["chainreport"];user["user"]["faction_id"]=123
    fixture["faction/chainreport"]={"chainreport":{"id":1,"faction_id":123,"start":now-3600,"end":now-120,"details":{},"bonuses":[],"attackers":[{"id":user["user"]["id"],"attacks":{"total":12,"war":3,"assists":1,"retaliations":2,"bonuses":0},"respect":{"total":80.5}},{"id":999,"name":"PRIVATE_CHAIN_MEMBER","attacks":{"total":99}}],"non_attackers":[888]}}
    fixture["user/bars"]["bars"]["chain"]={"id":1,"current":12,"max":25,"timeout":60,"modifier":1,"cooldown":0,"start":now-120,"end":0}
    fixture["torn/crimes"]={"crimes":[{"id":1,"name":"Search for Cash","category_id":1,"enhancer_id":0,"enhancer_name":"","unique_outcomes_count":5,"unique_outcomes_ids":[1,2,3,4,5],"notes":[]}]}
    fixture["torn/1/subcrimes"]={"subcrimes":[{"id":11,"name":"Search the trash","nerve_cost":2}]}
    fixture["user/1/crimes"]={"crimes":{"skill":40,"nerve_spent":100,"progression_bonus":0,"rewards":{"money":2000,"items":[{"id":123,"amount":1}],"ammo":{"standard":0,"special":0}},"attempts":{"total":50,"success":45,"fail":5,"critical_fail":1,"subcrimes":[{"id":11,"total":50,"success":45,"fail":5}]},"uniques":[{"id":1,"rewards":{"items":[],"money":None,"ammo":None}}],"miscellaneous":{"private":"PRIVATE_CRIME"}}}
    fixture["user/racingrecords"]={"racingrecords":[{"track":{"id":7,"name":"Withdrawal"},"records":[{"car_id":123,"car_name":"Test Car","lap_time":3200}]}]}
    fixture["user/races"]={"races":[{"id":1,"title":"PRIVATE_RACE","track_id":7,"status":"finished","is_official":True,"schedule":{"start":now-900},"skill_gain":0.125,"results":[{"driver_id":user["user"]["id"],"position":2,"car_class":"C","has_crashed":False},{"driver_id":22,"car_item_name":"PRIVATE_DRIVER"}]}],"_metadata":{"links":{"next":None,"prev":None}}}
    requests=[]
    def route(r):
        url=urlsplit(r.request.url)
        if url.netloc=="companion.test":
            if url.path=="/":r.fulfill(status=200,content_type="text/html",body="<html><body>worker fixture</body></html>")
            elif url.path=="/fixture-worker.js":r.fulfill(status=200,content_type="application/javascript",body=WRAPPER)
            else:
                p=base.DIST/url.path.lstrip("/")
                if p.is_file() and base.DIST in p.resolve().parents:r.fulfill(status=200,content_type=mimetypes.guess_type(str(p))[0] or "application/javascript",body=p.read_bytes())
                else:r.abort()
            return
        if url.netloc=="api.torn.com":
            headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"authorization"}
            if r.request.method=="OPTIONS":r.fulfill(status=204,headers=headers,body="");return
            assert r.request.method=="GET" and r.request.headers.get("authorization")=="ApiKey "+base.KEY
            k=url.path.removeprefix("/v2/");assert "key" not in parse_qs(url.query)
            requests.append(k)
            r.fulfill(status=200,headers=headers,content_type="application/json",body=json.dumps(fixture.get(k,{"error":{"code":16,"error":"Fixture scope unavailable"}})));return
        r.abort()
    opts={"headless":True,"args":["--no-sandbox"]}
    if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(**opts);ctx=browser.new_context();ctx.route("**/*",route);page=ctx.new_page();page.goto("https://companion.test/")
        result=page.evaluate("""() => new Promise((resolve,reject)=>{const w=new Worker('/fixture-worker.js',{type:'module'});const t=setTimeout(()=>{w.terminate();reject(new Error('worker timed out'))},50000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data)};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message))}})""")
        assert result.get("connect",{}).get("ok") is True,result
        extra=result["extra"]["data"]
        assert extra["crimeStat:1"]["data"]["summary"]["uniqueCount"]==1,extra.get("crimeStat:1")
        assert extra["crimeStat:1"]["data"]["summary"]["nerve"]==100
        assert extra["crimeStat:1"]["data"]["summary"]["matchedUniqueCount"]==1
        assert extra["ownChain"]["data"]["contribution"]["attacks"]==12
        assert extra["ownChain"]["data"]["contribution"]["respect"]==80.5
        assert extra["progressDetailCurrent"]["ok"] is True
        assert extra["subcrime:1"]["data"]["subcrimes"][0]["nerve_cost"]==2
        assert extra["racing"]["data"]["sample"][0]["skillGain"]==.125
        assert extra["racingrecords"]["data"]["tracks"][0]["bestCar"]=="Test Car"
        assert result["history"]["ok"] and result["history"]["data"][0]["total"]==50
        assert result["next"]["reminders"]["chain"]["ready"] is True
        assert result["bad"]["ok"] is False
        assert not any(k.startswith(("crimeStat:","subcrime:")) or k in ("crimeCatalogue","racing","racingrecords","ownChain","progressDetailCurrent","progressDetail7","progressDetail30") for k in result["disabled"]["data"])
        assert all(requests.count(k)==1 for k in ["torn/crimes","torn/1/subcrimes","user/1/crimes","user/races","user/racingrecords","faction/chainreport"]),requests
        assert len(requests)<=65,requests
        serialized=json.dumps(result)
        assert all(x not in serialized for x in ["PRIVATE_CRIME","PRIVATE_RACE","PRIVATE_DRIVER","PRIVATE_CHAIN_MEMBER",base.KEY])
        ctx.close();browser.close()
    print("PASS: 16 native Chromium intelligence worker checks: scoped own crime/racing, chain, history, stale-account lease, opt-out, budget and redaction.")
if __name__=="__main__":main()
