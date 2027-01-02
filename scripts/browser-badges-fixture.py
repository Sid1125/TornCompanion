"""Production bundle: active-page exact-label badges, keyboard/manual actions,
route changes and responsive layouts. Intercepted synthetic account only."""
import pathlib, os
from importlib.machinery import SourceFileLoader
from playwright.sync_api import sync_playwright
c=SourceFileLoader("context_fixture",str(pathlib.Path(__file__).with_name("browser-context-fixture.py"))).load_module()
js=c.js.replace("['torn-companion-root','torn-companion-inline'].includes(this.id)","(['torn-companion-root','torn-companion-inline'].includes(this.id)||this.hasAttribute('data-tc-native-badge'))").replace("let connected=true, settings=defaults","let connected=true, settings={...defaults,compactMode:true,nativeBadges:true}")
HTML=c.HTML.replace('<div style="height:1200px">', '<section id="native-row"><h3>Defense</h3><button id="train" type="button">Train manually</button></section><div style="height:1200px">').replace("window.nativeClicks=0;","window.nativeClicks=0;document.getElementById('native-row').addEventListener('click',()=>nativeClicks++);")
def serve(route):
    if route.request.url=="https://www.torn.com/gym.php":route.fulfill(status=200,content_type="text/html",body=HTML)
    else:c.base.route_handler(route)
def main():
    with sync_playwright() as pw:
        opts={"headless":True,"args":["--no-sandbox"]}
        if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
        browser=pw.chromium.launch(**opts);checks=0
        for w,h,theme in [(360,800,"light"),(768,1024,"dark"),(1440,900,"dark")]:
            ctx=browser.new_context(viewport={"width":w,"height":h},color_scheme=theme)
            ctx.route("**/*",serve);ctx.add_init_script(js);page=ctx.new_page()
            errors=[];page.on("pageerror",lambda err:errors.append(str(err)))
            page.set_default_timeout(10000)
            page.goto("https://www.torn.com/gym.php");page.bring_to_front()
            if theme=="light":page.evaluate("document.body.style.background='#eee';document.body.style.color='#222'")
            row=page.locator("#native-row");badge=row.locator("[data-tc-native-badge]")
            badge.wait_for();assert badge.get_by_role("button",name="Review Defense in Companion.",exact=False).count()==1
            assert badge.count()==1;assert badge.bounding_box()["width"]<=w
            geometry=page.evaluate("""()=>{let row=document.querySelector('#native-row'),b=row.querySelector('[data-tc-native-badge]'),native=row.querySelector('#train');const rect=()=>[row.getBoundingClientRect().width,row.getBoundingClientRect().height,native.getBoundingClientRect().left,native.getBoundingClientRect().top-row.getBoundingClientRect().top];const shown=rect(),before=b.style.display;b.style.display='none';const hidden=rect();b.style.display=before;return {shown,hidden}}""")
            assert all(abs(a-b)<=1 for a,b in zip(geometry["shown"],geometry["hidden"])),geometry;checks+=1
            page.evaluate("()=>{document.querySelector('#native-row h3').style.cssText='width:40px;white-space:nowrap;overflow:hidden';window.dispatchEvent(new Event('resize'))}")
            badge.wait_for(state="detached");page.wait_for_timeout(400);assert badge.count()==0;checks+=1
            page.evaluate("()=>{document.querySelector('#native-row h3').removeAttribute('style');window.dispatchEvent(new Event('resize'))}");badge.wait_for()
            review=badge.get_by_role("button",name="Review Defense in Companion.",exact=False)
            review.focus();page.keyboard.press("Enter");assert page.evaluate("nativeClicks")==0;checks+=2
            page.evaluate("document.querySelector('#native-row > h3').replaceWith(Object.assign(document.createElement('h3'),{textContent:'Defense'}))")
            badge.wait_for();page.wait_for_timeout(400);assert badge.count()==1;checks+=1
            page.evaluate("document.querySelector('#native-row').insertAdjacentHTML('afterend','<section id=duplicate><h3>Defense</h3></section>')")
            page.wait_for_timeout(500);assert page.locator("[data-tc-native-badge]").count()==0;checks+=1
            page.evaluate("document.querySelector('#duplicate').remove()");badge.wait_for()
            page.evaluate("window.__focusOriginal=document.hasFocus;document.hasFocus=()=>false;window.dispatchEvent(new Event('blur'))")
            badge.wait_for(state="detached");page.wait_for_timeout(1200);assert badge.count()==0;checks+=1
            page.evaluate("document.hasFocus=window.__focusOriginal;window.dispatchEvent(new Event('focus'))");badge.wait_for()
            page.evaluate("document.querySelector('#native-row').style.opacity='0'");badge.wait_for(state="detached")
            page.evaluate("document.querySelector('#native-row').style.opacity='1'");badge.wait_for();checks+=1
            c.navigate(page,"item.php","Items")
            page.evaluate("document.querySelector('#native-row h3').textContent='Xanax'")
            badge.get_by_role("button",name="Review Xanax in Companion.",exact=False).wait_for();assert "3 owned" in badge.get_by_role("button").get_attribute("title") and "protected" in badge.get_by_role("button").get_attribute("title");checks+=1
            c.navigate(page,"awards.php","Awards");page.evaluate("document.querySelector('#native-row h3').textContent='Soldier'")
            badge.get_by_role("button",name="Review Soldier in Companion.",exact=False).wait_for();assert "2 remaining" in badge.get_by_role("button").get_attribute("title") and "100%" not in badge.get_by_role("button").get_attribute("title");checks+=1
            c.navigate(page,"some-unknown.php","Unsupported");badge.wait_for(state="detached");checks+=1
            assert page.evaluate("nativeClicks")==0;assert not errors,errors
            ctx.close();print(f"PASS badge interaction, route, focus, duplicates and hidden rows {w}×{h} {theme}",flush=True)
        browser.close();print(f"PASS: {checks} native row interaction assertions",flush=True)
if __name__=="__main__":main()
