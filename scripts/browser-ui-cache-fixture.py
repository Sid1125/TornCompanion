"""Actual workspace category clicks and HUD reopen on production bundles.
Synthetic extension bridge; worker HTTP measurement is browser-cache-fixture.py."""
import os,json,time,pathlib
from importlib.machinery import SourceFileLoader
from playwright.sync_api import sync_playwright
b=SourceFileLoader("ui_cache",str(pathlib.Path(__file__).with_name("browser-fixture.py"))).load_module()
b.DIST=pathlib.Path(os.environ.get("TC_DIST",b.DIST)).resolve()
baseline=os.environ.get("TC_BASELINE")=="1"
with sync_playwright() as pw:
 opts={"headless":True,"args":["--no-sandbox"]}
 if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
 browser=pw.chromium.launch(**opts)
 ctx=browser.new_context(viewport={"width":1440,"height":900});ctx.route("**/*",b.route_handler);ctx.add_init_script(b.js)
 page=ctx.new_page();start=time.perf_counter();page.goto("https://companion.test/");page.get_by_text("FixturePlayer · Level 75").wait_for();page.get_by_text("Prepare Xanax",exact=True).first.wait_for();paint=round((time.perf_counter()-start)*1000)
 page.wait_for_timeout(400)
 calls=lambda p:p.evaluate("()=>__fixtureCalls.slice()")
 first=calls(page);start=time.perf_counter()
 nav=page.get_by_role("navigation",name="Workspace sections")
 groups=["Money","Training","Merits & progress","Activities","Settings","Home"]*4
 for label in groups[:20]:nav.get_by_role("button",name=label,exact=True).click()
 latency=round((time.perf_counter()-start)*1000);delta=calls(page)[len(first):]
 assert len([c for c in delta if c in ("COMPANION_REFRESH","COMPANION_ACCOUNT_SYNC")])==0,delta
 host=ctx.new_page();host.goto("https://www.torn.com/fixture");host.locator(".tc-pill").click();host.get_by_text("Prepare Xanax",exact=True).first.wait_for();host.wait_for_timeout(400)
 initial=calls(host);host.locator(".tc-pill").click();host.locator(".tc-pill").click();host.get_by_text("Prepare Xanax",exact=True).first.wait_for();host.wait_for_timeout(300);reopen=calls(host)[len(initial):]
 box=host.locator(".tc-panel").bounding_box()
 print(json.dumps({"baseline":baseline,"firstActionMs":paint,"workspaceInitialMessages":first,"twentyClicksMs":latency,"twentyClicksMessages":delta,"HUDInitialMessages":initial,"HUDReopenMessages":reopen,"HUDSize":{"width":box["width"],"height":box["height"]}},indent=2))
 browser.close()
