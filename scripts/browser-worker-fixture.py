"""Run the production worker bundle on a real Chromium worker global.
Chrome APIs and API responses are fixture-backed; native fetch is NOT mocked in
JavaScript so browser receiver/AbortSignal/CORS errors cannot slip past unit tests.
Every network request is intercepted; no real API key is used.
"""
import json, mimetypes, os, pathlib, time
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'
FIX=json.loads((ROOT/'fixtures/account.json').read_text())['responses']
KEY='FixtureOnly12345'
WRAPPER=r"""
const event=()=>({listeners:[],addListener(fn){this.listeners.push(fn)}});
const storage=()=>{const all={};return {get:async(keys)=>keys===null?{...all}:Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in all).map(k=>[k,all[k]])),set:async(v)=>Object.assign(all,v),remove:async(keys)=>{for(const k of Array.isArray(keys)?keys:[keys])delete all[k]},setAccessLevel:async()=>{}}};
const alarms=new Map(),onMessage=event(), id='fixture-extension';
globalThis.chrome={storage:{local:storage(),session:storage(),onChanged:event()},runtime:{id,getURL:p=>'chrome-extension://'+id+'/'+p,onMessage,onInstalled:event(),onStartup:event()},action:{onClicked:event()},tabs:{create:async()=>{}},alarms:{onAlarm:event(),getAll:async()=>Array.from(alarms.values()),clear:async n=>alarms.delete(n),create:async(name,info)=>alarms.set(name,{name,scheduledTime:info.when??Date.now()+300000})},notifications:{getAll:cb=>cb({}),clear:async()=>true,create:(_id,_options,cb)=>cb(),onClicked:event(),onButtonClicked:event()}};
const send=(msg)=>new Promise(resolve=>{if(!onMessage.listeners[0](msg,{id,url:'chrome-extension://'+id+'/index.html'},value=>resolve(structuredClone(value))))resolve({rejected:true})});
try{
 await import('/worker.js');
 const connect=await send({type:'COMPANION_SET_KEY',key:'FixtureOnly12345'});
 if(!connect.ok){postMessage({connect});}else{
   const refresh=await send({type:'COMPANION_REFRESH'});
   const again=await send({type:'COMPANION_REFRESH'});
   const pre=await send({type:'COMPANION_GET_STATUS'});
   await send({type:'COMPANION_SETTINGS',settings:{...pre.settings,budget:70}});
   const extras=await send({type:'COMPANION_ACCOUNT_SYNC'});
   const history=await send({type:'COMPANION_HISTORY',lease:connect.lease,action:'list',kind:'training'});
   const activities=await send({type:'COMPANION_HISTORY',lease:connect.lease,action:'list',kind:'activity'});
   const crime=await send({type:'COMPANION_HISTORY',lease:connect.lease,action:'list',kind:'crime'});
   const status=await send({type:'COMPANION_GET_STATUS'});
   await send({type:'COMPANION_SETTINGS',settings:{...status.settings,activityLogs:false}});
   const disabled=await send({type:'COMPANION_ACCOUNT_SYNC'});
   postMessage({connect,refresh,again,extras,history,activities,crime,status,disabledActivity:disabled.data?.activityToday,disabledYesterday:disabled.data?.activityYesterday});
 }
}catch(e){postMessage({error:e.name+': '+e.message})}
"""
def main():
    requests=[]
    def route_handler(route):
        url=urlsplit(route.request.url)
        if url.netloc=='companion.test':
            if url.path=='/':
                route.fulfill(status=200,content_type='text/html',body='<html><head></head><body>worker regression</body></html>')
            elif url.path=='/fixture-worker.js':
                route.fulfill(status=200,content_type='application/javascript',body=WRAPPER)
            else:
                p=DIST/url.path.lstrip('/')
                if p.is_file() and DIST in p.resolve().parents:
                    route.fulfill(status=200,content_type=mimetypes.guess_type(str(p))[0] or 'application/javascript',body=p.read_bytes())
                else:route.abort()
            return
        if url.netloc=='api.torn.com':
            headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'authorization'}
            if route.request.method=='OPTIONS':
                route.fulfill(status=204,headers=headers,body='');return
            k=url.path.removeprefix('/v2/')
            qs=parse_qs(url.query)
            assert route.request.method=='GET'
            assert route.request.headers.get('authorization')=='ApiKey '+KEY
            assert 'key' not in qs and 'api_key' not in qs
            key=k+'?cat='+qs['cat'][0] if 'cat' in qs and k!='torn/items' else k
            payload=FIX.get(key,{'honors':[]} if k=='user/honors' else {'medals':[]} if k=='user/medals' else {'error':{'code':16,'error':'Fixture not present'}})
            if k=='user/personalstats':
                assert len(qs.get('stat',[''])[0].split(','))==10
                ts=int(qs.get('timestamp',[int(time.time())//86400*86400])[0])
                payload={'personalstats':[{**r,'timestamp':ts,'value':r['value']-(1 if 'timestamp' in qs else 0)} for r in FIX[k]['personalstats']]}
            if k=='user/log':
                requested=set(map(int,qs.get('log',[''])[0].split(',')))
                assert requested=={5301,5302,5303,5304,6501,6502,8001,8002},requested
                assert 'cat' not in qs and 'target' not in qs
                start=int(qs['from'][0]);end=int(qs.get('to',[start+86399])[0])
                payload={'log':[{**r,'id':r['id']+str(start),'timestamp':min(start+60+i*2,end)} for i,r in enumerate(FIX[k]['log'])], '_metadata':{'links':{'next':None,'prev':None}}}
            requests.append(k)
            route.fulfill(status=200,headers=headers,content_type='application/json',body=json.dumps(payload));return
        route.abort()
    with sync_playwright() as pw:
        opts={'headless':True,'args':['--no-sandbox']}
        if os.environ.get('TC_CHROMIUM'):opts['executable_path']=os.environ['TC_CHROMIUM']
        b=pw.chromium.launch(**opts);context=b.new_context();context.route('**/*',route_handler)
        page=context.new_page();page.goto('https://companion.test/')
        result=page.evaluate("""() => new Promise((resolve,reject)=>{const w=new Worker('/fixture-worker.js',{type:'module'});const t=setTimeout(()=>{w.terminate();reject(new Error('worker timed out'))},40000);w.onmessage=e=>{clearTimeout(t);w.terminate();resolve(e.data)};w.onerror=e=>{clearTimeout(t);w.terminate();reject(new Error(e.message))}})""")
        assert result.get('connect',{}).get('ok') is True,result
        assert result['refresh']['data']['bars']['ok'] is True,result
        assert result['again']['updatedAt']==result['refresh']['updatedAt']
        assert requests[:6]==['key/info','user/basic','user/bars','user/cooldowns','user/travel','user/money'],requests
        assert result['extras']['data']['education']['ok'] is True,result['extras'].get('error')
        assert result['history']['ok'] and len(result['history']['data'])==1,result['history']
        assert 'education:completion' in result['status']['reminders'],result['status']['reminders']
        assert len(requests)<=70,requests
        assert result['extras']['data']['progressCurrent']['ok'] is True,result['extras']['data'].get('progressCurrent')
        assert result['extras']['data']['activityToday']['data']['gymEnergy']==150,result['extras']['data'].get('activityToday')
        assert result['crime']['ok'] and result['crime']['data'][0]['counts']['total']==335,result['crime']
        assert result['activities']['ok'] and len(result['activities']['data'])==1,result['activities']
        assert result.get('disabledActivity') is None and result.get('disabledYesterday') is None
        assert 'THIS_MUST_NOT_LEAVE_LOG_READER' not in json.dumps(result)
        assert requests.count('user/log')==2,requests
        assert KEY not in json.dumps(result)
        b.close()
    print('PASS: native Chromium worker fetch, API-key header, connection, account refresh, cached second refresh, planner reads, filtered activity, historical stats, opt-out, reminders and extension worker history including allowlisted crime counters.')
if __name__=='__main__':main()
