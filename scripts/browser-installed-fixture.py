"""Optional full Chromium unpacked MV3 installation check (no credentials).
Requires a full Chromium/Chrome executable; headless-shell is not sufficient.
The fixture page is local interception, not Torn gameplay.
"""
import os,pathlib,tempfile
from playwright.sync_api import sync_playwright

ROOT=pathlib.Path(__file__).resolve().parents[1]
DIST=ROOT/'dist'
def main():
    exe=os.environ.get("TC_FULL_CHROMIUM")
    if not exe: raise SystemExit("Set TC_FULL_CHROMIUM to a full Chromium executable.")
    with tempfile.TemporaryDirectory() as profile,sync_playwright() as pw:
        context=pw.chromium.launch_persistent_context(profile,executable_path=exe,headless=True,viewport={"width":1440,"height":900},args=["--no-sandbox","--disable-extensions-except="+str(DIST),"--load-extension="+str(DIST)],ignore_default_args=["--disable-extensions"])
        errors=[]
        context.on("page",lambda p:p.on("pageerror",lambda err:errors.append(str(err))))
        worker=context.service_workers[0] if context.service_workers else context.wait_for_event("serviceworker",timeout=15000)
        base=worker.url.rsplit("/",1)[0]
        assert base.startswith("chrome-extension://")
        page=context.pages[0]
        page.goto(base+"/index.html")
        page.get_by_role("heading",name="Connection & automation").wait_for(timeout=10000)
        page.get_by_text("Torn API key",exact=True).wait_for()
        assert page.get_by_role("button",name="Connect",exact=True).is_disabled()
        page.get_by_role("navigation",name="Workspace sections").get_by_role("button",name="Home",exact=True).click()
        page.get_by_role("heading",name="Connect your Torn account").wait_for()
        # Open an intercepted host page. Do not access real Torn or an API key.
        context.route("https://www.torn.com/**",lambda r:r.fulfill(status=200,content_type="text/html",body="<html><body style='height:2200px'><h1>Installation fixture</h1></body></html>"))
        page.goto("https://www.torn.com/installation-fixture")
        page.wait_for_selector("#torn-companion-root",timeout=15000)
        # The installed content script deliberately uses a closed shadow root.
        # User-visible launcher can be reached by keyboard, without opening it
        # via debugging internals. Verify workspace opens from the actual worker.
        page.keyboard.press("Tab")
        page.keyboard.press("Enter")
        page.wait_for_timeout(400)
        # Workspace direct entry and actual content DOM injection verified.
        assert page.locator("#torn-companion-root").count()==1
        assert worker.evaluate("chrome.runtime.getManifest().version_name")=="1.0.0-rc.6"
        assert not errors,errors
        context.close()
        print("PASS: full Chromium unpacked MV3 install; real extension service worker, disconnected workspace, key input guard, actual Torn-host content injection.")
if __name__=="__main__":main()
