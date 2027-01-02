"""RC15 verified structural boundary reproductions from real Torn observations.
Synthetic account data and handmade minimal DOM, never a live account test.
Direct URLs, reload, SPA lifecycle, missing/inactive/duplicate/unsafe paths,
specific row labels and local redacted diagnostics. Intercept all network."""
import json,os,pathlib
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright
from importlib.machinery import SourceFileLoader

c=SourceFileLoader("native_observed_base",str(pathlib.Path(__file__).with_name("browser-context-fixture.py"))).load_module()
ROOT=c.ROOT
PAGES=json.loads((ROOT/"fixtures/native-layout-observations-2027-01-02.json").read_text())["pages"]
BY_KIND={p["kind"]:p for p in PAGES}
BY_URL={p["path"]:p["kind"] for p in PAGES}
BY_URL["jobs.php"]="company";BY_URL["job.php"]="company";BY_URL["joblist.php"]="company"
OUT=pathlib.Path(os.environ.get("TC_NATIVE_OUT",str(ROOT/"test-results"/"native-layout"))) ; OUT.mkdir(parents=True,exist_ok=True)
JS=c.js.replace("['torn-companion-root','torn-companion-inline'].includes(this.id)","(['torn-companion-root','torn-companion-inline'].includes(this.id)||this.hasAttribute('data-tc-native-badge'))")
TITLE='<div class="content-title"><h4 id="skip-to-content">Native page title</h4><div class="links-top-wrap"></div></div>'
CONTROL='<div class="native-control"><button type="button" id="native-action">Manual native control</button></div>'
def native_markup(kind):
    # Native class prefixes/IDs reflect verified live structural boundaries;
    # suffixes and content deliberately fictional. No captured account HTML.
    p=BY_KIND[kind];root=p["root"];legacy=p["adapter"]=="legacy-heading"
    body=CONTROL
    if kind=="gym":
        body='<ul class="properties___fixture"><li class="defense___fixture"><div class="propertyTitle___fixture" style="display:flex;gap:8px"><h3 class="title___fixture">Defense</h3><span>Fixture stat</span></div>'+CONTROL+'</li></ul>'
    elif kind=="market":
        body='<div class="item-market"><ul class="itemList___fixture"><li><div class="itemTile___fixture"><div class="title___fixture"><div class="name___fixture t-overflow">Xanax</div><div class="priceAndTotal___fixture">Fixture amount</div></div>'+CONTROL+'</div></li></ul></div>'
    elif kind=="awards":
        body='<div class="awardsPage___fixture"><ul class="honorsList___fixture"><li class="honor___fixture"><div class="honorWrap___fixture"><span class="honor-text honor-text-svg"><span>S</span><span>o</span></span><span class="honor-text" style="display:none">Soldier</span></div><p class="description___fixture">Win 2,500 attacks</p>'+CONTROL+'</li></ul></div>'
    elif kind=="stocks":
        body='<ul class="titles___fixture"><li>Stock name</li></ul><ul><li class="stockName___fixture"><div class="nameContainer___fixture">Fixture Holdings<span class="tt-acronym">FH</span></div></li></ul>'+CONTROL
    elif kind=="crimes":
        body='<div class="crimes-app"><section><h3>Search for Cash</h3>'+CONTROL+'</section></div>'
    elif kind=="items":
        body='<section><h3>Xanax</h3>'+CONTROL+'</section>'
    elif kind=="racing":
        body='<div class="racing-main-wrap"><section><h3>Withdrawal</h3>'+CONTROL+'</section></div>'
    if root:
        attr='id="'+root[1:]+'"' if root.startswith("#") else 'class="'+root[1:].replace("."," ")+'"'
        if kind in ("items","faction"):return '<div '+attr+'>'+TITLE+body+'</div>'
        prefix=TITLE if legacy else ""
        if kind=="travel":prefix='<section id="cat-ta" class="cat-ta"><header>CAT fixture</header></section>'
        if kind=="racing":prefix='<div id="racing-leaderboard-header-root"><h4>Native racing header</h4></div>'
        return prefix+'<div '+attr+'>'+body+'</div>'
    return TITLE+body

def markup(kind):
    return ('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
      '<style>body{background:#222;color:#ddd;margin:0;font:14px Arial} #mainContainer{max-width:980px;margin:auto;padding:8px;box-sizing:border-box}.content-wrapper{display:block;min-width:0}.content-title{padding:8px;background:#333}.native-control{padding:12px;min-height:55px;border:1px solid #777}li{list-style:none;padding:6px}ul{padding:0}#native-action{padding:9px}header{background:#333;padding:10px}#cat-ta{border:1px solid #666}</style></head>'
      '<body><header>TornTools toolbar fixture</header><div id="mainContainer"><div id="sidebarroot"><aside id="sidebar">Native navigation fixture</aside></div><div class="content-wrapper"><div id="websocketConnectionData"></div>'+native_markup(kind)+'<div style="min-height:600px">Native content fixture</div></div></div>'
      '<script>window.nativeClicks=0;document.addEventListener("click",e=>{if(e.target.id==="native-action")nativeClicks++})</script>'
      '<script src="https://www.torn.com/content.js"></script></body></html>')
def serve(route):
    u=urlsplit(route.request.url)
    path=u.path.lstrip("/") + ("?"+u.query if u.query else "")
    if u.netloc=="www.torn.com" and path in BY_URL:
        route.fulfill(status=200,content_type="text/html",body=markup(BY_URL[path]))
    else:c.base.route_handler(route)
def verify(page,kind):
    p=BY_KIND[kind];region=page.get_by_role("region",name=p["label"],exact=True);region.wait_for()
    host=page.locator("#torn-companion-inline"); assert host.count()==1
    result=page.evaluate("""([root,adapter])=>{const host=document.querySelector('#torn-companion-inline'),anchor=root&&document.querySelector(root),native=document.querySelector('#native-action'),r=host.getBoundingClientRect(),n=native.getBoundingClientRect(),title=host.parentElement.querySelector(':scope > .content-title');return {parent:host.parentElement.className,id:host.parentElement.id,insideApp:anchor?anchor.contains(host):false,before:anchor?!!(host.compareDocumentPosition(anchor)&Node.DOCUMENT_POSITION_FOLLOWING):false,afterTitle:title?!!(title.compareDocumentPosition(host)&Node.DOCUMENT_POSITION_FOLLOWING):false,nativeAfter:n.top>=r.bottom-1,width:r.width,left:r.left,right:r.right,overflow:host.shadowRoot.querySelector('.tcx-panel').scrollWidth-host.shadowRoot.querySelector('.tcx-panel').clientWidth};}""",[p["root"],p["adapter"]])
    assert result["nativeAfter"] and result["overflow"]<=1 and result["left"]>=0 and result["right"]<=page.viewport_size["width"]+1,(kind,result)
    if p["adapter"]=="native-root":assert result["before"] and not result["insideApp"],(kind,result)
    else:assert result["afterTitle"],(kind,result)
    return region
def diag(page):
    if not page.get_by_role("button",name="Settings",exact=True).is_visible():
        page.locator(".tc-pill").click()
    page.get_by_role("button",name="Settings",exact=True).click()
    if not page.get_by_role("region",name="Native page diagnostic status").is_visible():
        page.get_by_text("Native page diagnostics",exact=True).click()
    return page.get_by_role("region",name="Native page diagnostic status")
def change(page,kind,replace=True):
    p=BY_KIND[kind]
    page.evaluate("""([path,markup,replace])=>{history.pushState(null,"","/"+path);if(replace)document.querySelector('#mainContainer > .content-wrapper').innerHTML=markup;}""",[p["path"],native_markup(kind),replace])
def main():
    checks=0;matrix=[]
    with sync_playwright() as pw:
        opts={"headless":True,"args":["--no-sandbox"]}
        if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
        browser=pw.chromium.launch(**opts)
        for w,h in [(1440,900),(360,800)]:
            ctx=browser.new_context(viewport={"width":w,"height":h});ctx.route("**/*",serve);ctx.add_init_script(JS)
            page=ctx.new_page();page.set_default_timeout(10000);errors=[];network=[]
            page.on("pageerror",lambda err:errors.append(str(err)));page.on("request",lambda r:network.append(r.url))
            for p in PAGES:
                kind=p["kind"];page.goto("https://www.torn.com/"+p["path"]);region=verify(page,kind);checks+=1
                # Real browser reload of each fixture URL, no routes guessed.
                page.reload();region=verify(page,kind);checks+=1
                page.screenshot(path=str(OUT/f"{w}-{kind}.png"),animations="disabled")
                assert page.evaluate("nativeClicks")==0
                matrix.append({"kind":kind,"viewport":w,"direct":"pass","reload":"pass","adapter":p["adapter"]})
                print(f"PASS {kind} direct/reload {w}",flush=True)
            # Direct Jobs and legacy aliases already covered by route unit and original fixture.
            page.goto("https://www.torn.com/jobs.php");verify(page,"company");checks+=1
            # A prior legacy heading is not accidentally re-used on a new route.
            change(page,"gym");verify(page,"gym")
            change(page,"market",False)
            page.locator("#torn-companion-inline").wait_for(state="detached")
            d=diag(page);d.get_by_text("Waiting for a verified page title or app root",exact=True).wait_for();checks+=1
            page.evaluate("markup=>document.querySelector('#mainContainer > .content-wrapper').innerHTML=markup",native_markup("market"))
            region=verify(page,"market");d.get_by_text("Verified app boundary",exact=True).wait_for()
            d.get_by_text("Mounted",exact=True).wait_for();checks+=1
            page.screenshot(path=str(OUT/f"{w}-diagnostics-mounted.png"),animations="disabled")
            # Test settings switches using the actual HUD. No hidden account data in diagnostic.
            page.get_by_text("Show companion inside supported Torn pages",exact=True).click()
            page.locator("#torn-companion-inline").wait_for(state="detached");d.get_by_text("Global in-page switch is off",exact=True).wait_for()
            page.get_by_text("Show companion inside supported Torn pages",exact=True).click()
            verify(page,"market");checks+=1
            page.get_by_text("In-page modules & compatibility",exact=True).click()
            page.get_by_label("Item Market",exact=True).uncheck()
            page.locator("#torn-companion-inline").wait_for(state="detached");d.get_by_text("This page module is off",exact=True).wait_for()
            page.get_by_label("Item Market",exact=True).check();verify(page,"market");checks+=1
            assert "FixturePlayer" not in d.inner_text() and "53,250,000" not in d.inner_text();checks+=1
            # Dismiss HUD to keep row geometry clear. Every badge is safe exact match.
            page.keyboard.press("Escape");page.keyboard.press("Escape")
            for kind,needle in [("market","3 owned"),("awards","2 remaining"),("gym","Suggested"),("stocks","held"),("crimes","200 attempts"),("racing","2 recorded cars")]:
                change(page,kind);region=verify(page,kind)
                # Row may be below the fold because panels purposely keep in-flow.
                page.locator("#native-action").scroll_into_view_if_needed()
                print(f"Checking {kind} native row {w}",flush=True)
                page.locator("[data-tc-native-badge]").first.wait_for(timeout=9000)
                assert any(needle in (button.get_attribute("title") or "") for button in page.locator("[data-tc-native-badge]").get_by_role("button").all()),(kind,needle)
                assert page.evaluate("nativeClicks")==0;checks+=1
                page.screenshot(path=str(OUT/f"{w}-{kind}-row.png"),animations="disabled")
            # Unrecognized layout, hidden shell, duplicate host, focus loss and rerender.
            change(page,"market");verify(page,"market")
            page.evaluate("()=>{document.querySelector('#item-market-root').remove();}")
            page.locator("#torn-companion-inline").wait_for(state="detached");checks+=1
            page.evaluate("markup=>document.querySelector('#mainContainer > .content-wrapper').innerHTML=markup",native_markup("market"));verify(page,"market")
            page.evaluate("()=>{const host=document.createElement('div');host.id='torn-companion-inline';document.querySelector('#item-market-root').replaceWith(document.createElement('span'));document.querySelector('.content-wrapper').append(host);}")
            # Remove orphan together with old route; unknown host must never be adopted or duplicated.
            page.evaluate("markup=>document.querySelector('#mainContainer > .content-wrapper').insertAdjacentHTML('beforeend',markup)",native_markup("market"))
            page.wait_for_timeout(600)
            assert page.locator("#torn-companion-inline").count()==1;checks+=1
            page.evaluate("()=>document.querySelector('#torn-companion-inline').remove()");verify(page,"market")
            page.evaluate("()=>document.querySelector('#item-market-root').insertAdjacentHTML('afterend','<div id=item-market-root><p>Duplicate native root</p></div>')")
            page.locator("#torn-companion-inline").wait_for(state="detached");d=diag(page);d.get_by_text("Multiple matching anchors — no safe insertion",exact=True).wait_for();checks+=1
            page.evaluate("()=>document.querySelectorAll('#item-market-root')[1].remove()");verify(page,"market")
            page.evaluate("()=>document.querySelector('#mainContainer > .content-wrapper').style.display='grid'")
            page.locator("#torn-companion-inline").wait_for(state="detached");d.get_by_text("Matching anchor has an unsupported parent layout",exact=True).wait_for();checks+=1
            page.evaluate("()=>document.querySelector('#mainContainer > .content-wrapper').style.display='block'");verify(page,"market")
            page.keyboard.press("Escape");page.keyboard.press("Escape")
            page.evaluate("()=>{window.originalFocus=document.hasFocus;document.hasFocus=()=>false;window.dispatchEvent(new Event('blur'));}")
            page.locator("#torn-companion-inline").wait_for(state="detached")
            assert page.locator("[data-tc-native-badge]").count()==0
            page.evaluate("()=>{document.hasFocus=window.originalFocus;window.dispatchEvent(new Event('focus'));}");verify(page,"market");checks+=1
            # Real same-origin popstate and SPA replacement across all 18 boundaries.
            for p in PAGES:
                change(page,p["kind"]);verify(page,p["kind"]);checks+=1
            # User-clicked real anchor navigation in intercepted host, not a game action.
            page.evaluate("()=>document.querySelector('#mainContainer > .content-wrapper').insertAdjacentHTML('afterbegin','<a id=native-nav href=\"/page.php?sid=awards\">Awards fixture menu</a>')")
            page.get_by_role("link",name="Awards fixture menu").click();verify(page,"awards");checks+=1
            change(page,"market");verify(page,"market")
            page.evaluate("()=>{history.pushState(null,'','/forums.php');window.dispatchEvent(new PopStateEvent('popstate'));}")
            page.locator("#torn-companion-inline").wait_for(state="detached");checks+=1
            assert all(url.startswith("https://www.torn.com/") for url in network),network
            assert all("api.torn.com" not in url for url in network),network
            assert not errors,errors;ctx.close()
        # Disconnected / missing account evidence still mounts with useful setup state.
        ctx=browser.new_context(viewport={"width":360,"height":800});ctx.route("**/*",serve);ctx.add_init_script(JS.replace("let connected=true","let connected=false"))
        page=ctx.new_page();page.goto("https://www.torn.com/page.php?sid=awards");region=verify(page,"awards");region.get_by_role("button",name="Expand",exact=True).click();region.get_by_role("button",name="Connect securely").wait_for()
        assert region.get_by_role("textbox").count()==0;checks+=1
        ctx.close();browser.close()
    (OUT/"matrix.json").write_text(json.dumps(matrix,indent=2)+"\n")
    print(f"PASS: {checks} live-structure fixture checks across 18 pages, direct/reload/SPA, status, scope and row behavior; no live Torn requests/actions.",flush=True)
if __name__=="__main__":main()
