"""Exercise the production content script in native Torn-shaped in-flow markup.
Synthetic account data; no live requests or actions. Closed roots opened only
by the fixture's attachShadow override for browser assertions."""
import json, os, pathlib
from playwright.sync_api import sync_playwright
from importlib.machinery import SourceFileLoader

base=SourceFileLoader("base_fixture",str(pathlib.Path(__file__).with_name("browser-fixture.py"))).load_module()
ROOT=base.ROOT
HTML="""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="color:#ddd;background:#202020;margin:0;font:14px Arial">
<header style="background:#444;padding:12px">TornTools toolbar fixture</header>
<div id="mainContainer" style="max-width:980px;margin:18px auto;padding:0 8px;box-sizing:border-box">
<main class="content-wrapper" role="main" style="min-width:0">
<div class="content-title" style="padding:12px;background:#393939;font-weight:bold">Gym</div>
<div id="native-panel" style="border:1px solid #777;background:#303030;padding:14px;min-height:110px">
<button id="native-action" type="button">Native manual action fixture</button><p>This is the game's existing control area.</p></div>
<div style="height:1200px">Native content below</div>
</main></div>
<aside id="cat" style="position:fixed;top:65px;right:0;width:90px;height:45px;background:#474747">CAT fixture</aside>
<script>window.nativeClicks=0;document.getElementById("native-action").addEventListener("click",()=>nativeClicks++)</script>
<script src="https://www.torn.com/content.js"></script></body></html>"""
ROUTES=[("gym.php","Training companion"),("item.php","Inventory companion"),("page.php?sid=ItemMarket","Market companion"),("bank.php","Investment companion"),("page.php?sid=stocks","Stock companion"),("awards.php","Merit companion"),("education.php","Education companion"),("page.php?sid=crimes","Crime companion"),("mission.php","Mission companion"),("factions.php?step=your&type=1","Faction companion"),("travelagency.php","Travel companion"),("museum.php","Collection companion"),("points.php","Refill companion"),("job.php","Employment companion"),("index.php","Account priorities"),("page.php?sid=racing","Racing companion"),("hospitalview.php","Hospital companion"),("jailview.php","Jail companion")]
js=base.js.replace("this.id==='torn-companion-root'","['torn-companion-root','torn-companion-inline'].includes(this.id)")
# Exact Soldier observation in the same sync fixture.
js=js.replace("const utcStart=", """extra['honor:attacking']=success({honors:[{id:999,name:'Soldier',description:'Win 2,500 attacks',current:2498,requirement:2500,unlocked:false}]});delete extra['quote:197'];delete extra['quote:366'];const utcStart=""")
def serve(route):
    from urllib.parse import urlsplit
    u=urlsplit(route.request.url)
    if u.netloc=="www.torn.com" and u.path=="/gym.php":
        route.fulfill(status=200,content_type="text/html",body=HTML)
    else:base.route_handler(route)
def navigate(page,path,title):
    page.evaluate("""([path,title])=>{history.pushState(null,"","/"+path);const old=document.querySelector('.content-title'),n=document.createElement('div');n.className='content-title';n.style.cssText=old.style.cssText;n.textContent=title;old.replaceWith(n);}""",[path,title])
def placement(page,w,title):
    region=page.get_by_role("region",name=title,exact=True);region.wait_for()
    assert page.locator("#torn-companion-inline").count()==1
    issue=page.evaluate("""()=>{const host=document.querySelector('#torn-companion-inline'),title=document.querySelector('.content-title'),native=document.querySelector('#native-panel'),r=host.getBoundingClientRect(),n=native.getBoundingClientRect(),t=title.getBoundingClientRect(),root=host.shadowRoot;return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,native:n.top,title:t.bottom,scroll:root.querySelector('.tcx-panel').scrollWidth-root.querySelector('.tcx-panel').clientWidth,overflow:[...root.querySelectorAll('button,input,select,strong,b,small')].filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>r.right+1).map(el=>el.textContent),parent:host.parentElement===title.parentElement};}""")
    assert issue["parent"] and issue["top"]>=issue["title"] and issue["bottom"]<=issue["native"]+1,(w,title,issue)
    assert issue["left"]>=0 and issue["right"]<=w+1 and issue["scroll"]<=1 and not issue["overflow"],(w,title,issue)
    if region.get_by_role("button",name="Expand",exact=True).is_visible():
        region.get_by_role("button",name="Expand",exact=True).click()
    return region
def main():
    with sync_playwright() as pw:
        opts={"headless":True,"args":["--no-sandbox"]}
        if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
        browser=pw.chromium.launch(**opts);checks=0
        for w,h in [(360,800),(768,1024),(1440,900)]:
            ctx=browser.new_context(viewport={"width":w,"height":h})
            ctx.route("**/*",serve);ctx.add_init_script(js)
            page=ctx.new_page();errors=[];net=[]
            page.on("pageerror",lambda err:errors.append(str(err)))
            page.on("request",lambda request:net.append(request.url))
            page.set_default_timeout(7000);page.goto("https://www.torn.com/gym.php")
            region=placement(page,w,"Training companion");region.get_by_text("24,000",exact=True).first.wait_for()
            region.get_by_text("Compare unlocked gym modifiers",exact=True).click()
            region.get_by_role("combobox",name="Stat to compare").select_option("speed")
            region.get_by_text("Fixture Gym · Current",exact=True).wait_for()
            region.get_by_text("Compare unlocked gym modifiers",exact=True).click()
            region.get_by_role("button",name="Collapse").focus();page.keyboard.press("Enter")
            assert region.get_by_role("button",name="Expand").get_attribute("aria-expanded")=="false"
            checks+=1
            # The compact initial gym layout leaves a native control within the viewport.
            assert page.locator("#native-action").bounding_box()["y"]<h
            region.get_by_role("button",name="Expand").click()
            page.mouse.move(w/2,min(h-30,region.bounding_box()["y"]+100));page.mouse.wheel(0,350)
            page.wait_for_timeout(200);assert page.evaluate("scrollY")>0
            page.evaluate("scrollTo(0,0)");checks+=1
            # Header replacement and route updates must not accumulate hosts.
            for path,title in ROUTES:
                navigate(page,path,title);region=placement(page,w,title);checks+=1
                if path=="item.php":
                    region.get_by_text("Search owned items & prices",exact=True).click()
                    region.get_by_role("searchbox",name="Search owned inventory").fill("Xanax")
                    region.get_by_role("button",name="Xanax × 3",exact=True).click()
                    region.get_by_text("3 owned · Protected:",exact=False).wait_for()
                    region.get_by_role("button",name="Keep item",exact=True).click()
                    region.get_by_role("button",name="Kept · remove",exact=True).wait_for()
                    region.get_by_text("Personal keep list",exact=False).first.wait_for()
                    region.get_by_role("button",name="Kept · remove",exact=True).click()
                    region.get_by_role("button",name="Keep item",exact=True).wait_for()
                    checks+=1
                    region.get_by_role("button",name="Protected",exact=True).click()
                    region.get_by_role("button",name="Xanax × 3",exact=True).wait_for()
                    checks+=1
                if path=="page.php?sid=ItemMarket":
                    region.get_by_role("searchbox",name="Search item catalogue").fill("Xanax")
                    region.get_by_role("button",name="Xanax",exact=True).click()
                    count=page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")
                    region.get_by_role("button",name="Check API price").click()
                    region.get_by_text("at lowest price",exact=False).wait_for()
                    region.get_by_text("Trade break-even & risk",exact=True).click()
                    region.get_by_text("Break-even per unit",exact=True).wait_for()
                    region.get_by_label("Quantity",exact=True).fill("10001")
                    region.get_by_text("Quantity exceeds the observed limit",exact=False).wait_for()
                    region.get_by_label("Quantity",exact=True).fill("1")
                    region.get_by_text("Break-even per unit",exact=True).wait_for()
                    region.get_by_text("Trade break-even & risk",exact=True).click()
                    checks+=1
                    region.get_by_role("button",name="Watch price",exact=True).click()
                    region.get_by_role("button",name="Watching · remove",exact=True).wait_for()
                    region.get_by_role("button",name="Watching · remove",exact=True).click()
                    region.get_by_role("button",name="Watch price",exact=True).wait_for()
                    checks+=1
                    assert page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")==count+1
                    checks+=1
                    count=page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")
                    page.evaluate("()=>history.pushState(null,'','/page.php?sid=ItemMarket#/market/view=search&itemID=197&itemName=WrongName')")
                    region.get_by_text("Opened in Torn: Ecstasy",exact=False).wait_for()
                    region.get_by_text("at lowest price",exact=False).wait_for()
                    assert page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")==count+1
                    checks+=1
                if path=="page.php?sid=stocks":
                    region.get_by_text("Compare next benefit blocks",exact=True).click()
                    region.get_by_text("Observed prices and item-listing proxies",exact=False).wait_for()
                    region.get_by_label("Include longer-term goals",exact=True).check()
                    region.get_by_text("total target",exact=False).first.wait_for()
                    checks+=1
                if path=="travelagency.php":
                    region.get_by_text("Compare conditional travel trades",exact=True).click()
                    region.get_by_role("link",name="Published travel reference ↗").wait_for()
                    region.get_by_text("Compare conditional travel trades",exact=True).click()
                    checks+=1
                if path=="awards.php":
                    region.get_by_text("Search verified remaining awards").click()
                    region.get_by_role("searchbox",name="Award name or requirement").fill("Soldier")
                    region.get_by_text("2 remaining",exact=True).first.wait_for()
                    region.get_by_text("99%",exact=False).first.wait_for()
                    assert region.locator(".tcx-row").filter(has_text="Soldier").get_by_text("100%",exact=False).count()==0
                    checks+=1
                if path=="gym.php":page.screenshot(path=str(ROOT/"test-results"/f"context-gym-{w}.png"))
            # Unsupported and non-native layouts fail closed. Restore via history.
            navigate(page,"forums.php","Forums");page.locator("#torn-companion-inline").wait_for(state="detached");checks+=1
            navigate(page,"gym.php","Gym");placement(page,w,"Training companion")
            page.evaluate("()=>document.querySelector('.content-title').remove()")
            page.locator("#torn-companion-inline").wait_for(state="detached")
            page.evaluate("""()=>{const div=document.createElement('div');div.className='content-title';div.textContent='Gym';document.querySelector('main').prepend(div)}""")
            region=placement(page,w,"Training companion");checks+=1
            # Shared observed readiness and actual link workflow; no native clicks.
            page.evaluate("()=>{__jumpFixture(1000,10050,12600);document.dispatchEvent(new Event('visibilitychange'));}")
            region.get_by_text("Happy Jump Ready — train now",exact=True).wait_for()
            region.get_by_role("button",name="Open guided jump").click()
            page.get_by_role("heading",name="Happy Jump Ready — train now",exact=True).wait_for()
            page.keyboard.press("Escape");page.keyboard.press("Escape")
            page.evaluate("()=>{__fixtureState('offline');document.dispatchEvent(new Event('visibilitychange'));}")
            region.get_by_text("Checking Happy Jump",exact=True).wait_for()
            assert region.get_by_text("Happy Jump Ready — train now",exact=True).count()==0
            checks+=1
            # Global setting actually removes the in-flow component.
            page.locator(".tc-pill").click()
            page.get_by_role("button",name="Settings",exact=True).click()
            page.get_by_text("Show companion inside supported Torn pages",exact=True).click()
            page.locator("#torn-companion-inline").wait_for(state="detached")
            page.get_by_text("Show companion inside supported Torn pages",exact=True).click()
            placement(page,w,"Training companion");checks+=1
            page.get_by_text("In-page modules & compatibility",exact=True).click()
            page.get_by_label("Gym",exact=True).uncheck()
            page.locator("#torn-companion-inline").wait_for(state="detached")
            page.get_by_label("Gym",exact=True).check()
            placement(page,w,"Training companion");checks+=2
            page.evaluate("()=>__delaySnapshot(350)")
            page.get_by_text("Automatically refresh on active Torn tabs",exact=True).click()
            assert not page.get_by_label("Automatically refresh on active Torn tabs",exact=True).is_checked()
            page.keyboard.press("Escape");page.keyboard.press("Escape")
            count=page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")
            navigate(page,"page.php?sid=ItemMarket#/market/view=search&itemID=366","Market")
            region=placement(page,w,"Market companion")
            region.get_by_text("Opened in Torn: Erotic DVD · automatic quote paused",exact=True).wait_for()
            page.wait_for_timeout(600)
            assert page.evaluate("()=>__fixtureCalls.filter(x=>x==='COMPANION_MARKET_PRICE').length")==count
            checks+=1
            assert page.evaluate("nativeClicks")==0
            assert net==["https://www.torn.com/gym.php","https://www.torn.com/content.js"],net
            assert not errors,errors
            print(f"PASS contextual interaction & 18 page routes at {w}×{h}",flush=True)
            ctx.close()
        # Disconnected account does not show account data or key entry.
        ctx=browser.new_context(viewport={"width":360,"height":800});ctx.route("**/*",serve);ctx.add_init_script(js.replace("let connected=true","let connected=false"))
        page=ctx.new_page();page.goto("https://www.torn.com/gym.php");region=placement(page,360,"Training companion")
        region.get_by_role("button",name="Connect securely").wait_for()
        assert region.get_by_role("textbox").count()==0;checks+=1
        ctx.close();browser.close();print(f"PASS: {checks} contextual placement and interaction checks; zero game requests/actions.",flush=True)
if __name__=="__main__":main()
