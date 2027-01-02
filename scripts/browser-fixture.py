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
 let delaySnapshot=0; let connected=true, settings=defaults, calls=[], profile={revision:0,focus:"balanced",training:"balanced",cashFloor:0,protectGoals:true,keepIds:[],watch:[]};
 let activeAlerts={jump:{id:'jump',label:'Check Happy Jump preparation',dueAt:Date.now(),event:'jump:fixture',ready:false,url:'https://www.torn.com/item.php'},'education:completion':{id:'education:completion',label:'Education completion',dueAt:Date.now()+3600000,event:'test',ready:false,url:'https://www.torn.com/education.php'}};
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
 extra.racing=success({sample:[{trackId:7,start:Date.now()-3600000,official:true,position:2,carClass:"C",crashed:false,skillGain:.125}],returned:1,finished:1,unknown:0,more:false});
 extra.racingrecords=success({tracks:[{id:7,name:"Withdrawal",cars:2,bestCar:"Fixture Car",bestRaw:3100}]});
 extra.crimeCatalogue=success({crimes:[{id:1,name:'Search for Cash',unique_outcomes_count:10}]});
 extra['crimeStat:1']=success({summary:{total:200,success:180,fail:20,critical:3,nerve:400,cashReward:220000,uniqueCount:3,skill:50,subcrimes:[{id:11,total:180,success:170,fail:10}]}});
 extra['subcrime:1']=success({subcrimes:[{id:11,name:'Search the trash',nerve_cost:2}]});
 extra.activityToday=success(journal(0));extra.activityYesterday=success(journal(1));extra.progressCurrent=success(stats(0));extra.progress7=success(stats(7));extra.progress30=success(stats(30));

 const storage={get:async keys=>keys==null?store:Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k=>k in store).map(k=>[k,store[k]])),set:async values=>{const changes={};for(const[k,v]of Object.entries(values)){changes[k]={oldValue:store[k],newValue:v};store[k]=v;}listeners.forEach(l=>l(changes,'local'));},remove:async keys=>{for(const k of Array.isArray(keys)?keys:[keys])delete store[k];}};
 globalThis.chrome={runtime:{sendMessage:async m=>{
   calls.push(m.type);
   switch(m.type){
    case 'COMPANION_SNAPSHOT':
    case 'COMPANION_GET_STATUS':{const answer={ok:true,connected,lease:"fixture-lease",settings,profile:connected?profile:undefined,snapshot:connected?{core,extras:extra,updatedAt:core.bars.updatedAt}:undefined,reminders:activeAlerts,health:{used:22,budget:55,blockedUntil:0,core:{bars:{ok:true,updatedAt:Date.now()}},extras:{education:{ok:true,updatedAt:Date.now()}}}};const delay=delaySnapshot;delaySnapshot=0;if(delay)await new Promise(r=>setTimeout(r,delay));return answer;}
    case 'COMPANION_REFRESH':return {ok:true,lease:"fixture-lease",data:core,updatedAt:core.bars.updatedAt};
    case 'COMPANION_ACCOUNT_SYNC':return {ok:true,connected,lease:"fixture-lease",data:extra};
    case 'COMPANION_INVENTORY':return inv(m.category);
    case 'COMPANION_TORN_SELECTION':return success(fixtures['torn/'+m.selection]);
    case 'COMPANION_MARKET_PRICE':return quote(fixtures['market/'+m.itemId+'/itemmarket']);
    case 'COMPANION_HISTORY':return {ok:true,data:m.kind==='activity'?[1,2,3].map(i=>({...journal(i),id:'activity-'+i,capturedAt:Date.now()})):m.kind==='crime'?[{id:'crime-7',capturedAt:Date.now()-7*86400000,version:'v2',counts:{total:300,theft:180,vandalism:90}}]:[]};
    case 'COMPANION_ALERT_ACTION':if(activeAlerts[m.id])activeAlerts[m.id]={...activeAlerts[m.id],snoozeUntil:Date.now()+15*60000};return {ok:true,reminders:activeAlerts};
    case 'COMPANION_PROFILE':if(m.action==='save'&&m.expectedRevision===profile.revision){profile={...m.profile,revision:profile.revision+1};return {ok:true,profile,lease:"fixture-lease"};}return {ok:m.action==='get',profile};
    case 'COMPANION_SETTINGS':settings=m.settings;return {ok:true,settings};
    case 'COMPANION_CLEAR_KEY':connected=false;return {ok:true};
    case 'COMPANION_SET_KEY':connected=true;return {ok:true,lease:"fixture-lease"};
    default:return {ok:true};
   }
 }},storage:{local:storage,sync:storage,onChanged:{addListener:l=>listeners.push(l),removeListener:l=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1);}}}};
 globalThis.__fixtureCalls=calls;globalThis.__delaySnapshot=(ms)=>{delaySnapshot=ms;document.dispatchEvent(new Event("visibilitychange"));};
 globalThis.__fixtureState=(mode)=>{
   if(mode==="offline"){core.bars={ok:false,error:"Torn API unreachable",updatedAt:Date.now()};return;}
   if(mode==="partial"){extra.activityToday.data.coverage[1].available=false;return;}
   if(mode==="live"){const bars=structuredClone(core.bars.data);bars.bars.energy={...bars.bars.energy,current:1000,maximum:100};bars.bars.happy.current=5025;core.bars=success(bars);
     core.money=success({money:{...fixtures['user/money'].money,wallet:4637,city_bank:{...fixtures['user/money'].money.city_bank,until:Math.floor(Date.now()/1000)+331*3600}}});
     extra.education.data.education.current.until=Math.floor(Date.now()/1000)+49*3600;
     extra.organizedcrime.data.organizedCrime.ready_at=Math.floor(Date.now()/1000)+97*3600;
     extra['inventory:Candy']=success({inventory:[{id:9001,name:"Bag of Bon Bons",quantity:349},{id:9002,name:"Lollipop",quantity:8}],schemaRecognised:true,truncated:false,timestamp:Math.floor(Date.now()/1000)});
     extra['inventory:Booster']=success({inventory:[],schemaRecognised:true,truncated:false,timestamp:Math.floor(Date.now()/1000)});
     extra['inventory:Drug']=success({inventory:[],schemaRecognised:true,truncated:false,timestamp:Math.floor(Date.now()/1000)});
     for(const k of Object.keys(extra))if(k.startsWith('quote:'))extra[k].data.cacheTimestamp=Math.floor(Date.now()/1000)-90*60;
     core.cooldowns=success({cooldowns:{drug:0,booster:0,medical:0}});
     extra.itemCatalogue.data.items.push({id:9001,name:"Bag of Bon Bons",type:"Candy",is_tradable:true},{id:9002,name:"Lollipop",type:"Candy",is_tradable:true});
     extra.activityToday.data.coverage[1].available=false;
     globalThis.__applyPrefs({target:30000,energyTarget:1000,ecstasy:true,enabled:true});
   }
 };
 globalThis.__applyPrefs=(p)=>{profile={...profile,jump:p,revision:profile.revision+1};return storage.set({'tc:profile-revision':profile.revision});};
 globalThis.__setConnected=(v)=>{connected=v};
 globalThis.__jumpFixture=(energy,happy,drug)=>{
   const bars=structuredClone(core.bars.data);bars.bars.energy.current=energy;bars.bars.happy.current=happy;
   core.bars=success(bars);core.cooldowns=success({cooldowns:{drug,booster:0,medical:0}});
 };
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(options){return attach.call(this,this.id==='torn-companion-root'?{...options,mode:'open'}:options);};
})();
""".replace('FIXTURES',json.dumps(F)).replace('SETTINGS',json.dumps(SETTINGS),1).replace('FIXTURE_NOW',str(now*1000))
def route_handler(route):
    from urllib.parse import urlsplit
    u=urlsplit(route.request.url)
    if u.netloc=='companion.test' or (u.netloc=='www.torn.com' and u.path=='/content.js'):
        path=DIST/('index.html' if u.path=='/' else u.path.lstrip('/'))
        if path.is_file() and DIST in path.resolve().parents:
            route.fulfill(status=200,body=path.read_bytes(),content_type=mimetypes.guess_type(str(path))[0] or 'application/octet-stream')
            return
    if u.netloc=='www.torn.com' and u.path=='/fixture':
        route.fulfill(status=200,content_type='text/html; charset=utf-8',body='<html><head><meta charset=utf-8></head><body style="background:#272727;color:white;height:2500px"><header style="position:fixed;top:0;height:45px;background:#444;width:100%">TornTools toolbar fixture</header><aside style="position:fixed;right:0;top:70px;width:190px;height:130px;background:#383838">CAT fixture</aside><main style="margin:75px 200px">Torn page fixture</main><script src="https://www.torn.com/content.js"></script></body></html>')
        return
    route.abort()
def check_layout(page, label):
    issue=page.evaluate("""() => {
      const host=document.querySelector('#torn-companion-root');
      const root=host?.shadowRoot??document;
      const panel=root.querySelector('.tc-panel'), bounds=panel.getBoundingClientRect();
      const visible=[...panel.querySelectorAll('button,input,select,a,strong,small,summary')].filter(x=>x.getClientRects().length&&x.offsetWidth>0);
      const overflow=visible.filter(el=>{const r=el.getBoundingClientRect();return r.left<bounds.left-1||r.right>bounds.right+1;}).map(el=>el.textContent?.slice(0,70)||el.outerHTML.slice(0,70));
      return {bounds:[bounds.left,bounds.right,bounds.top,bounds.bottom],width:innerWidth,height:innerHeight,overflow:overflow.slice(0,10),scroll:panel.scrollWidth-panel.clientWidth};
    }""")
    assert issue['bounds'][0]>=-1 and issue['bounds'][1]<=issue['width']+1,(label,issue)
    assert issue['bounds'][2]>=-1 and issue['bounds'][3]<=issue['height']+1,(label,issue)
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
                page.set_default_timeout(6500);page.goto(url)
                if mode=='hud':page.locator('.tc-pill').click()
                page.get_by_text('FixturePlayer · Level 75').wait_for()
                page.get_by_role('heading',name='Next action').wait_for()
                page.get_by_text('Prepare Xanax',exact=True).first.wait_for()
                assert 'COMPANION_SNAPSHOT' in page.evaluate('globalThis.__fixtureCalls')
                check_layout(page,mode+' Home '+str(w));checks+=1
                page.screenshot(path=str(out/f'{mode}-{w}-home.png'))
                if mode=="hud" and w>=741 and h>=760:
                    panel=page.locator(".tc-panel").bounding_box()
                    cat=page.locator("body > aside").bounding_box()
                    assert panel["y"]>=cat["y"]+cat["height"],("CAT overlap",panel,cat)
                    assert panel["height"]<=481 and panel["width"]<=391
                if mode=="workspace":
                    page.get_by_text("Personal focus & pinned links",exact=True).click()
                    quick=page.get_by_text("Quick navigation",exact=True)
                    quick.focus();page.keyboard.press("Enter")
                    page.get_by_role("searchbox",name="Find a Torn menu").fill("racing")
                    racing=page.get_by_role("link",name="Racing ↗",exact=True)
                    assert racing.get_attribute("href")=="https://www.torn.com/page.php?sid=racing"
                    assert racing.get_attribute("target")=="_blank"
                    quick.click()
                    page.get_by_role("button",name="Build wealth",exact=True).click()
                    page.get_by_role("button",name="Build wealth",exact=True).and_(page.locator('[aria-pressed="true"]')).wait_for()
                    assert page.get_by_role("button",name="Build wealth",exact=True).get_attribute("aria-pressed")=="true"
                    page.get_by_role("button",name="Balanced",exact=True).click()
                    page.get_by_text("Personal focus & pinned links",exact=True).click()
                else:
                    assert page.get_by_role("navigation",name="Pinned Torn links").count()==1
                page.locator(".tc-view-scroll").evaluate("(el)=>el.scrollTop=0");checks+=2
                if mode=='workspace':
                    nav=page.get_by_role('navigation',name='Workspace sections')
                    for group,sub,needle in [('Training','Training & journal','Automatic activity journal'),('Money','Money & stocks','Cash available now'),('Money','Owned inventory','Owned inventory'),('Money','Advanced scenarios','Conditional money scenarios'),('Merits & progress','Merit Hunter','Merit Hunter'),('Merits & progress','Progress','Progress over time'),('Activities',None,'Personal crime statistics'),('Inbox',None,'Notification inbox'),('Settings',None,'Connection & automation')]:
                        nav.get_by_role('button',name=group,exact=group!='Inbox').click()
                        if sub:page.get_by_role('navigation',name=group+' views').get_by_role('button',name=sub,exact=True).click()
                        page.get_by_text(needle,exact=False).first.wait_for()
                        check_layout(page,f'{mode} {sub or group} {w}');checks+=1
                        if sub=='Money & stocks':
                            page.get_by_text('Cash allocation',exact=True).wait_for()
                            page.get_by_text('Discretionary after goals',exact=True).wait_for()
                            checks+=1
                        if sub=='Advanced scenarios':
                            page.get_by_label('Quoted item',exact=True).select_option('206')
                            page.get_by_text('Trade break-even & risk',exact=True).click()
                            page.get_by_text('Break-even per unit',exact=True).wait_for()
                            page.get_by_label('Quantity',exact=True).first.fill('10001')
                            page.get_by_text('Quantity exceeds the observed limit',exact=False).wait_for()
                            page.get_by_label('Quantity',exact=True).first.fill('1')
                            page.get_by_text('Break-even per unit',exact=True).wait_for()
                            checks+=1
                        if group=='Activities':
                            page.get_by_role('button',name='Education',exact=True).click()
                            page.get_by_text('Education planner',exact=True).wait_for()
                            page.get_by_role('button',name='Crimes',exact=True).click()
                            page.get_by_text('Personal crime statistics',exact=True).wait_for()
                            page.get_by_role('button',name='Approx. 30 days',exact=True).click()
                            page.get_by_role('textbox',name='Find crime').fill('Search for Cash')
                            page.get_by_text('Search for Cash · 200 lifetime attempts',exact=True).click()
                            page.get_by_text('Comparable baseline unavailable',exact=False).wait_for()
                            page.get_by_text('Reported cash per nerve',exact=True).wait_for()
                            check_layout(page,f'{mode} per-crime metrics {w}');checks+=1
                            page.get_by_role('textbox',name='Find crime').fill('')
                            page.get_by_role('button',name='Faction & racing',exact=True).click()
                            page.get_by_text('Faction & racing evidence',exact=True).wait_for()
                            page.get_by_text('Recent own results and used car classes',exact=True).click()
                            page.get_by_text('car class C',exact=False).wait_for()
                            check_layout(page,f'{mode} racing metrics {w}');checks+=1
                            page.get_by_role('button',name='Crimes',exact=True).click()
                            page.get_by_text('Crime progress',exact=True).wait_for()
                            page.get_by_text('Category counters & skill changes',exact=True).click()
                            page.get_by_text('theft',exact=True).wait_for()
                            checks+=1
                        if sub=='Training & journal':
                            page.get_by_text('Training progress path',exact=True).wait_for()
                            checks+=1
                        if sub=='Owned inventory':
                            page.get_by_role('textbox',name='Search owned items').fill('Xanax')
                            page.get_by_role('row').filter(has_text='Xanax').get_by_text('3',exact=True).wait_for()
                            page.get_by_role('textbox',name='Search owned items').fill('')
                        if group=='Inbox':
                            page.get_by_role('button',name='View guided jump',exact=True).click()
                            page.get_by_role('heading',name='Prepare Xanax').wait_for()
                            nav.get_by_role('button',name='Inbox',exact=False).click()
                            page.get_by_role('button',name='Snooze 15m').first.click()
                            assert 'COMPANION_ALERT_ACTION' in page.evaluate('globalThis.__fixtureCalls')
                        if group=='Settings':
                            page.get_by_text("Optional targets & wallet reserve",exact=True).click()
                            page.get_by_label("Keep at least this much cash ($)",exact=True).fill("1234")
                            page.get_by_label("Wallet target ($)",exact=True).fill("50000")
                            page.get_by_role("button",name="Save optional targets").click()
                            page.get_by_role("button",name="Save optional targets").wait_for()
                            page.get_by_label("Keep at least this much cash ($)",exact=True).fill("0")
                            page.get_by_label("Wallet target ($)",exact=True).fill("0")
                            page.get_by_label("Protect wallet and selected stock goals from other spending",exact=True).uncheck()
                            page.get_by_role("button",name="Save optional targets").click()
                            page.get_by_label("Protect wallet and selected stock goals from other spending",exact=True).check()
                            page.get_by_text("Optional targets & wallet reserve",exact=True).click()
                            page.get_by_text("Transfer preferences (no API key or history)",exact=True).click()
                            page.get_by_role("button",name="Prepare export").click()
                            value=page.get_by_label("Preferences JSON").input_value()
                            assert json.loads(value)["preferences"]["focus"]=="balanced"
                            assert "apiKey" not in value and "owner" not in value
                            page.get_by_text("Transfer preferences (no API key or history)",exact=True).click()
                            checks+=1
                            page.get_by_text('Quiet hours (device time)',exact=True).click()
                            assert 'COMPANION_SETTINGS' in page.evaluate('globalThis.__fixtureCalls')
                        if sub in ('Money & stocks','Merit Hunter','Training & journal'):page.screenshot(path=str(out/f'{mode}-{w}-{sub.split()[0]}.png'))
                    nav.get_by_role('button',name='Training',exact=True).click()
                else:
                    page.get_by_role('button',name='Notification inbox,',exact=False).click()
                    page.get_by_role('button',name='View guided jump',exact=True).click()
                page.get_by_role('heading',name='Prepare Xanax').wait_for()
                page.get_by_text('Verified preparation supplies',exact=True).click()
                page.get_by_text('Xanax',exact=True).first.wait_for()
                check_layout(page,mode+' guided '+str(w));checks+=1
                # Scroll to boundary on actual scroll container; Torn page must not scroll.
                scroll=page.locator('.tc-view-scroll')
                header_y=page.locator(".tc-shell-header").bounding_box()["y"]
                scroll.evaluate('(el)=>el.scrollTop=el.scrollHeight')
                assert page.locator(".tc-shell-header").bounding_box()["y"]==header_y
                box=scroll.bounding_box();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
                page.mouse.wheel(0,1200);page.wait_for_timeout(150)
                assert page.evaluate('scrollY')==0,(mode,w,'underlying page scrolled')
                scroll.evaluate('(el)=>el.scrollTop=0')
                page.evaluate("() => {__jumpFixture(1000,5025,0); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Happy Jump Ready',exact=True).wait_for()
                assert page.get_by_role('link',name='Open items · Ecstasy ↗').get_attribute('href')=='https://www.torn.com/item.php'
                page.screenshot(path=str(out/f'{mode}-{w}-jump-ready.png'))
                page.evaluate("() => {__jumpFixture(1000,10050,12600); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Happy Jump Ready — train now',exact=True).wait_for()
                assert page.get_by_role('link',name='Open gym ↗').get_attribute('href')=='https://www.torn.com/gym.php'
                check_layout(page,mode+' ready '+str(w));checks+=1
                # Exact live-account regression fixture.
                page.evaluate("() => {__fixtureState('live'); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_role('heading',name='Target not supported by verified supplies').wait_for()
                assert page.get_by_text('Verified preparation supplies',exact=True).count()==0
                page.get_by_text('Lower target available',exact=False).wait_for()
                check_layout(page,mode+' blocked '+str(w));checks+=1
                if mode=='hud':
                    page.get_by_role('button',name='← Home').focus();page.keyboard.press('Enter')
                    page.get_by_role('heading',name='Next action').wait_for()
                    assert page.get_by_text('Review energy refill',exact=True).count()==0
                    page.get_by_role('button',name='View guided jump →').focus();page.keyboard.press('Enter')
                    page.keyboard.press('Escape')
                    page.get_by_role('heading',name='Next action').wait_for()
                    page.get_by_role('button',name='Settings',exact=True).click()
                    page.get_by_role('combobox',name='HUD position').select_option('left')
                    check_layout(page,mode+' dock left '+str(w));checks+=1
                else:
                    nav.get_by_role('button',name='Home',exact=True).click()
                    page.get_by_text('Full action queue & evidence',exact=True).click()
                    page.get_by_role('button',name='Upcoming',exact=False).click()
                    page.get_by_role('list',name='Action queue').get_by_text('Bank investment maturity',exact=True).wait_for()
                    page.get_by_role('list',name='Action queue').get_by_text('Fixture Organized Crime',exact=True).wait_for()
                    assert page.get_by_text('Review energy refill',exact=True).count()==0
                    nav.get_by_role('button',name='Money',exact=True).click()
                    page.get_by_text('$4,637',exact=True).first.wait_for()
                    page.get_by_text('No verified affordable stock blocks',exact=False).wait_for()
                    nav.get_by_role('button',name='Training',exact=True).click()
                    page.get_by_role('button',name='Training & journal').click()
                    page.get_by_text('Partial coverage',exact=True).wait_for()
                if mode=="workspace":
                    nav.get_by_role('button',name='Home',exact=True).click()
                else:
                    page.get_by_role('button',name='← Home').click()
                page.evaluate("() => {__fixtureState('offline'); document.dispatchEvent(new Event('visibilitychange'));}")
                page.get_by_text("Cached readings · verify before acting",exact=False).wait_for()
                assert page.get_by_role('progressbar').count()==4
                assert page.get_by_role('heading',name='Happy Jump Ready',exact=True).count()==0
                check_layout(page,mode+" offline "+str(w));checks+=1
                assert not errors,(mode,w,errors)
                print(f"PASS {mode} {w}×{h}",flush=True)
                context.close()
        # Disconnected/empty workspace and HUD: actual bundles, no credentials.
        for mode,url in [('workspace','https://companion.test/'),('hud','https://www.torn.com/fixture')]:
            context=browser.new_context(viewport={'width':360,'height':800})
            context.route('**/*',route_handler);context.add_init_script(js.replace('let connected=true','let connected=false'))
            page=context.new_page();page.goto(url)
            if mode=='hud':
                page.locator('.tc-pill').click();page.get_by_role('heading',name='Connect your Torn account').wait_for()
            else:
                page.get_by_role('heading',name='Connection & automation').wait_for()
                assert page.get_by_role('button',name='Connect',exact=True).is_disabled()
            check_layout(page,mode+" disconnected");checks+=1
            context.close()
        browser.close();print(f'PASS: {checks} responsive layout checks across three viewport sizes, workspace and HUD; manual navigation only.')
if __name__=='__main__':main()
