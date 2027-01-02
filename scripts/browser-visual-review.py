"""Capture the actual built extension with synthetic account data.
Use TC_VISUAL_DIST to compare a pinned previous dist. No live requests."""
import os,pathlib,time
from importlib.machinery import SourceFileLoader
from playwright.sync_api import sync_playwright
HERE=pathlib.Path(__file__).resolve().parent
b=SourceFileLoader("visual_base",str(HERE/"browser-fixture.py")).load_module()
c=SourceFileLoader("visual_context",str(HERE/"browser-context-fixture.py")).load_module()
badge=SourceFileLoader("visual_row",str(HERE/"browser-badges-fixture.py")).load_module()
dist=pathlib.Path(os.environ.get("TC_VISUAL_DIST",b.DIST)).resolve()
b.DIST=c.base.DIST=badge.c.base.DIST=dist
out=pathlib.Path(os.environ.get("TC_VISUAL_OUT",str(b.ROOT/"test-results"/"visual")))
out.mkdir(parents=True,exist_ok=True)
def capture(p,name):
    p.wait_for_timeout(250);p.screenshot(path=str(out/(name+".png")),animations="disabled")
def open_page(browser,w,h,url,script,serve,theme="dark"):
    ctx=browser.new_context(viewport={"width":w,"height":h},color_scheme=theme)
    ctx.add_init_script(script);ctx.route("**/*",serve)
    p=ctx.new_page();p.set_default_timeout(8000);p.goto(url);return ctx,p
with sync_playwright() as pw:
    opts={"headless":True,"args":["--no-sandbox"]}
    if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
    browser=pw.chromium.launch(**opts)
    for w,h in [(1440,900),(360,800)]:
        ctx,p=open_page(browser,w,h,"https://companion.test/",b.js,b.route_handler)
        p.get_by_text("FixturePlayer · Level 75").wait_for()
        p.get_by_text("Prepare Xanax",exact=True).first.wait_for()
        capture(p,f"workspace-{w}-home")
        nav=p.get_by_role("navigation",name="Workspace sections")
        for group,sub,name,needle in [
          ("Training","Happy Jump","jump","Prepare Xanax"),("Training","Training & journal","training","Automatic activity journal"),
          ("Money","Money & stocks","money","Cash available now"),("Money","Owned inventory","inventory","Owned inventory"),
          ("Merits & progress","Merit Hunter","merits","Merit Hunter"),("Activities",None,"activities","Personal crime statistics"),
          ("Inbox",None,"inbox","Notification inbox"),("Settings",None,"settings","Connection & automation")]:
            nav.get_by_role("button",name=group,exact=group!="Inbox").click()
            if sub:p.get_by_role("navigation",name=group+" views").get_by_role("button",name=sub,exact=True).click()
            p.get_by_text(needle,exact=False).first.wait_for()
            if name=="activities":p.get_by_text("Personal crime statistics",exact=True).scroll_into_view_if_needed()
            capture(p,f"workspace-{w}-{name}")
        ctx.close()
        ctx,p=open_page(browser,w,h,"https://www.torn.com/fixture",b.js,b.route_handler)
        p.locator(".tc-pill").click();p.get_by_text("Prepare Xanax",exact=True).first.wait_for();capture(p,f"hud-{w}-home");ctx.close()
        ctx,p=open_page(browser,w,h,"https://www.torn.com/gym.php",badge.js,badge.serve);p.bring_to_front()
        p.locator("[data-tc-native-badge]").wait_for();capture(p,f"native-{w}-badge")
        p.get_by_role("button",name="Expand",exact=True).first.click()
        capture(p,f"native-{w}-gym");ctx.close()
        ctx,p=open_page(browser,w,h,"https://companion.test/?view=settings",b.js.replace("let connected=true, settings=defaults","let connected=false, settings=defaults"),b.route_handler)
        p.get_by_label("Torn API key").wait_for();capture(p,f"workspace-{w}-onboarding");ctx.close()
    browser.close()
print("Captured",len(list(out.glob("*.png"))),"screenshots in",out)
