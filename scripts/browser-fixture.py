"""Production bundle responsive smoke test. Uses only synthetic data; all networking is intercepted."""
import json, os, pathlib, mimetypes, time
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'
FIX=json.loads((ROOT/'fixtures/account.json').read_text())
n=FIX['fixtureTimestamp']; now=int(time.time())//900*900+60
def retime(v):
    if isinstance(v,dict): return {k:retime(x) for k,x in v.items()}
    if isinstance(v,list): return [retime(x) for x in v]
    if isinstance(v,int) and not isinstance(v,bool) and abs(v-n)<7*86400: return v-n+now
    return v
F=retime(FIX['responses'])
SETTINGS={'autoSync':True,'notifications':True,'backgroundSync':False,'jumpMonitoring':True,'activityLogs':True,'progressSync':True,'budget':55,'quietStart':'23:00','quietEnd':'07:00','quietEnabled':False,'leadMinutes':5,'alerts':{k:True for k in ['energy','nerve','drug','booster','medical','bank','travel','sym','jump','daily','education','mission','organized','virus','stock','status','museum','calendar','refill']}}
js=r"""
(() => {
 const fixtures = FIXTURES, defaults = SETTINGS;
 const realNow=Date.now.bind(Date), started=realNow(); Date.now=()=>FIXTURE_NOW+(realNow()-started);
 const store = {}, listeners=[];
 let connected=true, settings=defaults, calls=[];
 const success=(data)=>({ok:true,data,updatedAt:Date.now(),stale:false});
 const inv=(category)=>{const payload=fixtures['user/inventory?cat='+category]?.inventory??{items:[]};return success({inventory:payload.items.filter(i=>!i.equipped&&!i.faction_owned).map(i=>({id:i.id,name:i.name,quantity:i.amount,category})),schemaRecognised:true,truncated:false,pagesFetched:1,timestamp:payload.timestamp});};
 const quote=(p)=>{const v=p.itemmarket;return success({averagePrice:v.item.average_price,lowestListingPrice:v.listings[0].price,lowestListingQuantity:v.listings[0].amount,cacheTimestamp:v.cache_timestamp});};
 const core=Object.fromEntries(['basic','bars','cooldowns','money','travel'].map(k=>[k,success(fixtures['user/'+k])]));
 const extra={};
 for(const k of ['networth','stocks','job','jobpoints','perks','refills','battlestats','gym','travelinventory','merits','honors','education','missions','organizedcrime','virus','skills','criminalrecord','property','workstats','medals'])extra[k]=success(fixtures['user/'+k]);
 for(const [k,v] of [['stockCatalogue','stocks'],['bankRates','bank'],['itemCatalogue','items'],['companies','companies'],['meritCatalogue','merits'],['educationCatalogue','education'],['museumCatalogue','museum'],['gymCatalogue','gyms'],['calendarCatalogue','calendar']])extra[k]=success(fixtures['torn/'+v]);
 for(const k of ['Candy','Booster','Drug','Special','Flower','Plushie','Artifact','Medical','Alcohol','Energy Drink','Supply Pack','Collectible','Other'])extra['inventory:'+k]=inv(k);
 for(const cat of ['attacking','camo','weapons','education','crimes','drugs','jail','hospital','travel','gym','level','competitions','money','items','commitment','casino','missions','misc'])extra['honor:'+cat]=success(fixtures['user/honors?cat='+cat]??{honors:[]});
 for(const c of ['general','attacking','crimes','commitment','rank','level','networth'])extra['medal:'+c]=success(fixtures['user/medals?cat='+c]);
 for(const k of Object.keys(fixtures))if(k.startsWith('market/'))extra['quote:'+k.split('/')[1]]=quote(fixtures[k]);
 const utcStart=Math.floor(Date.now()/86400000)*86400000;
 const kinds=['gym','xanax','ecstasy','energyRefill','nerveRefill'];
 const journal=(offset)=>{const start=utcStart-offset*86400000,observedThrough=Math.min(start+86399000,Date.now());return {day:new Date(start).toISOString().slice(0,10),dateStart:start,observedThrough,complete:true,coverage:kinds.map(kind=>({kind,available:true})),counts:{gym:2,xanax:1,ecstasy:1,energyRefill:1,nerveRefill:0},gymEnergy:150,unknownGymEnergy:0,ecstasyGymSequences:1,pages:1,events:[{at:start+60000,kind:'gym',energy:150}]}};
 const stats=(days)=>({personalstats:fixtures['user/personalstats'].personalstats.map(r=>({...r,value:r.value-(days?10:0),timestamp:utcStart/1000-days*86400}))});
 extra.activityToday=success(journal(0));extra.activityYesterday=success(journal(1));extra.progressCurrent=success(stats(0));extra.progress7=success(stats(7));extra.progress30=success(stats(30));

 const storage={get:async keys=>keys==null?store:Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in store).map(k=>[k,store[k]])),set:async values=>{const changes={};for(const[k,v]of Object.entries(values)){changes[k]={oldValue:store[k],newValue:v};store[k]=v;}listeners.forEach(l=>l(changes,'local'));},remove:async keys=>{for(const k of Array.isArray(keys)?keys:[keys])delete store[k];}};
 globalThis.chrome={runtime:{sendMessage:async m=>{
   calls.push(m.type);
   switch(m.type){
    case 'COMPANION_GET_STATUS':return {ok:true,connected,settings,reminders:{'education:completion':{id:'education:completion',label:'Education completion',dueAt:Date.now()+3600000,event:'test',ready:false,url:'https://www.torn.com/education.php'}},health:{used:22,budget:55,blockedUntil:0,core:{bars:{ok:true,updatedAt:Date.now()}},extras:{education:{ok:true,updatedAt:Date.now()}}}};
    case 'COMPANION_REFRESH':return {ok:true,data:core,updatedAt:core.bars.updatedAt};
    case 'COMPANION_ACCOUNT_SYNC':return {ok:true,connected,data:extra};
    case 'COMPANION_INVENTORY':return inv(m.category);
    case 'COMPANION_TORN_SELECTION':return success(fixtures['torn/'+m.selection]);
    case 'COMPANION_MARKET_PRICE':return quote(fixtures['market/'+m.itemId+'/itemmarket']);
    case 'COMPANION_HISTORY':return {ok:true,data:m.kind==='activity'?[1,2,3].map(i=>({...journal(i),id:'activity-'+i,capturedAt:Date.now()})):[]};
    case 'COMPANION_ALERT_ACTION':return {ok:true,reminders:{}};
    case 'COMPANION_SETTINGS':settings=m.settings;return {ok:true,settings};
    case 'COMPANION_CLEAR_KEY':connected=false;return {ok:true};
    case 'COMPANION_SET_KEY':connected=true;return {ok:true};
    default:return {ok:true};
   }
 }},storage:{local:storage,sync:storage,onChanged:{addListener:l=>listeners.push(l),removeListener:l=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1);}}}};
 globalThis.__fixtureCalls=calls;
 globalThis.__jumpFixture=(energy,happy,drug)=>{
   const bars=structuredClone(core.bars.data);bars.bars.energy.current=energy;bars.bars.happy.current=happy;
   core.bars=success(bars);core.cooldowns=success({cooldowns:{drug,booster:0,medical:0}});
 };
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(options){return attach.call(this,this.id==='torn-companion-root'?{...options,mode:'open'}:options);};
})();
""".replace('FIXTURES',json.dumps(F)).replace('SETTINGS',json.dumps(SETTINGS)).replace('FIXTURE_NOW',str(now*1000))
def route_handler(route):
    from urllib.parse import urlsplit
    u=urlsplit(route.request.url)
    if u.netloc=='companion.test' or (u.netloc=='www.torn.com' and u.path=='/content.js'):
        path=DIST/('index.html' if u.path=='/' else u.path.lstrip('/'))
        if path.is_file() and DIST in path.resolve().parents:
            route.fulfill(status=200,body=path.read_bytes(),content_type=mimetypes.guess_type(str(path))[0] or 'application/octet-stream')
            return
    if u.netloc=='www.torn.com' and u.path=='/fixture':
        route.fulfill(status=200,content_type='text/html; charset=utf-8',body='<html><head><meta charset=utf-8></head><body style="background:#272727;color:white"><main>Torn page fixture</main><script src="https://www.torn.com/content.js"></script></body></html>')
        return
    route.abort()
def check_layout(page, label):
    issue=page.evaluate("""() => {
      const host=document.querySelector('#torn-companion-root');
      const root=host?.shadowRoot??document;
      const panel=root.querySelector('.tc-panel'), bounds=panel.getBoundingClientRect();
      const visible=[...panel.querySelectorAll('button,input,select,a,strong,small,summary')].filter(x=>x.getClientRects().length&&x.offsetWidth>0);
      const overflow=visible.filter(el=>{const r=el.getBoundingClientRect();return r.left<bounds.left-1||r.right>bounds.right+1;}).map(el=>el.textContent?.slice(0,70)||el.outerHTML.slice(0,70));
      return {bounds:[bounds.left,bounds.right,bounds.top,bounds.bottom],width:innerWidth,overflow:overflow.slice(0,10),scroll:panel.scrollWidth-panel.clientWidth};
    }""")
    assert issue['bounds'][0]>=-1 and issue['bounds'][1]<=issue['width']+1,(label,issue)
    assert issue['scroll']<=2 and not issue['overflow'],(label,issue)
def main():
    out=ROOT/'test-results';out.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        opts={'headless':True,'args':['--no-sandbox']}
        if os.environ.get('TC_CHROMIUM'): opts['executable_path']=os.environ['TC_CHROMIUM']
        browser=pw.chromium.launch(**opts)
        checks=0
        for w,h in [(360,800),(768,1024),(1440,900)]:
            for mode,url in [('workspace','https://companion.test/'),('hud','https://www.torn.com/fixture')]:
                context=browser.new_context(viewport={'width':w,'height':h})
                context.route('**/*',route_handler);context.add_init_script(js)
                page=context.new_page();errors=[]
                page.on('pageerror',lambda err:errors.append(str(err)))
                page.set_default_timeout(10000)
                page.goto(url)
                if mode=='hud':
                    try: page.locator('.tc-pill').wait_for(timeout=3000)
                    except Exception:
                        print('HUD diagnostics:',errors,page.url,page.evaluate('document.documentElement.outerHTML.slice(0,1500)'),flush=True);raise
                    page.locator('.tc-pill').click()
                try: page.get_by_text('FixturePlayer · Level 75').wait_for(timeout=5000)
                except Exception:
                    print('ACCOUNT diagnostics',mode,errors,page.evaluate('({calls:globalThis.__fixtureCalls,body:document.querySelector("#torn-companion-root")?.shadowRoot?.textContent?.slice(-2500)??document.body.innerText.slice(0,2500)})'),flush=True);raise
                page.get_by_text('SYM blocks',exact=True).wait_for(timeout=10000)
                # Initial auto sync, no user-initiated refresh.
                assert 'COMPANION_ACCOUNT_SYNC' in page.evaluate('globalThis.__fixtureCalls')
                page.wait_for_timeout(250)
                check_layout(page,mode+' home '+str(w));checks+=1
                page.screenshot(path=str(out/f'{mode}-{w}-home.png'))
                for tab,needle in [('Happy Jump','Preparation supplies'),('Merits','Seasoned Traveler'),('Money','Next SYM benefit block'),('Inventory','Read-only inventory'),('Training','Training dashboard'),('Finance','Financial dashboard'),('Progress','SYM benefit-block tracker'),('Daily','Daily Command Center'),('Planner','Account planner'),('Insights','Automatic activity journal')]:
                    page.get_by_role('button',name=tab,exact=True).click()
                    try: page.get_by_text(needle,exact=False).first.wait_for(timeout=10000)
                    except Exception:
                        print("TAB diagnostics",mode,w,tab,errors,page.locator(".tc-panel").inner_text()[:1000],flush=True);raise
                    page.wait_for_timeout(100)
                    if tab=='Happy Jump':
                        page.get_by_text('Buy missing jump supplies',exact=True).wait_for()
                        page.get_by_text('Advanced calculator, presets & history',exact=True).click()
                        page.get_by_text('Observed happiness',exact=False).first.wait_for()
                        page.get_by_text('Advanced calculator, presets & history',exact=True).click()
                    check_layout(page,f'{mode} {tab} {w}');checks+=1
                    if tab in ('Happy Jump','Merits','Money','Planner','Insights'):page.screenshot(path=str(out/f'{mode}-{w}-{tab.split()[0].lower()}.png'))
                # A newly observed stacked account appears ready without entering
                # a form or invoking the manual Sync button; simulate tab return.
                page.get_by_role('button',name='Happy Jump',exact=True).click()
                page.evaluate("() => {__jumpFixture(1000,5025,0); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Happy Jump Ready',exact=True).wait_for()
                assert page.get_by_role('link',name='Open items · Ecstasy ↗').get_attribute('href')=='https://www.torn.com/item.php'
                check_layout(page,f'{mode} ready {w}');checks+=1
                page.locator('.tc-panel').evaluate('(el) => el.scrollTop=0')
                page.evaluate('() => window.scrollTo(0,0)')
                page.screenshot(path=str(out/f'{mode}-{w}-jump-ready.png'))
                page.evaluate("() => {__jumpFixture(1000,10050,12600); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Happy Jump Ready — train now',exact=True).wait_for()
                assert page.get_by_role('link',name='Open gym ↗').get_attribute('href')=='https://www.torn.com/gym.php'
                check_layout(page,f'{mode} train {w}');checks+=1
                page.evaluate("() => {__jumpFixture(125,5025,1200); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Buy missing jump supplies',exact=True).wait_for()
                page.get_by_role('button',name='Insights',exact=True).click()
                page.get_by_text('Gym energy observed' ,exact=True).wait_for()
                page.get_by_text('Your training baseline',exact=True).wait_for()
                page.get_by_role('button',name='Yesterday',exact=True).click()
                page.get_by_role('button',name='30 days',exact=True).click()
                page.get_by_role('button',name='Money',exact=True).click()
                page.get_by_text('Fixture Trade Collectible × 3',exact=True).wait_for()
                page.get_by_text('Stock benefit opportunities',exact=True).wait_for()
                page.get_by_role('checkbox',name='Show protected items too').check()
                page.get_by_text('Xanax × 3',exact=True).wait_for()
                page.get_by_role('button',name='Planner',exact=True).click()
                page.get_by_text('Education planner',exact=True).wait_for()
                page.get_by_text('Finish Fixture Contract',exact=True).wait_for()
                page.get_by_role('button',name='Snooze 15m',exact=True).first.click()
                assert 'COMPANION_ALERT_ACTION' in page.evaluate('globalThis.__fixtureCalls')
                page.get_by_role('button',name='Settings',exact=True).click()
                page.get_by_text('Selected activity journal (Full / Custom key)',exact=True).click()
                page.get_by_text('Notifications enabled',exact=True).click()
                assert 'COMPANION_SETTINGS' in page.evaluate('globalThis.__fixtureCalls')
                page.get_by_text('Quiet hours (device time)',exact=True).click()
                check_layout(page,mode+' settings '+str(w));checks+=1
                assert not errors,(mode,w,errors)
                print(f"PASS {mode} {w}×{h}",flush=True)
                context.close()
        browser.close();print(f'PASS: {checks} responsive module/settings layout checks across 3 viewport sizes, actual built workspace and HUD bundles; no page errors.')
if __name__=='__main__':main()
