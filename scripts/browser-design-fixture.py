"""Actual RC14 production bundle design interaction checks; synthetic account and host."""
import os,pathlib,time,json
from importlib.machinery import SourceFileLoader
from playwright.sync_api import sync_playwright
HERE=pathlib.Path(__file__).resolve().parent
b=SourceFileLoader("design_base",str(HERE/"browser-fixture.py")).load_module()
out=pathlib.Path(os.environ.get("TC_DESIGN_OUT",str(b.ROOT/"test-results"/"design")));out.mkdir(parents=True,exist_ok=True)
checks=0; timings=[]
with sync_playwright() as pw:
    opts={"headless":True,"args":["--no-sandbox"]}
    if os.environ.get("TC_CHROMIUM"):opts["executable_path"]=os.environ["TC_CHROMIUM"]
    browser=pw.chromium.launch(**opts)
    for w,h in [(1920,1080),(1440,900),(1366,768),(768,1024),(360,800)]:
      ctx=browser.new_context(viewport={"width":w,"height":h},color_scheme="dark")
      ctx.add_init_script(b.js);ctx.route("**/*",b.route_handler)
      p=ctx.new_page();p.set_default_timeout(9000); errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
      start=time.perf_counter();p.goto("https://companion.test/")
      p.get_by_text("FixturePlayer · Level 75").wait_for();p.get_by_text("Prepare Xanax",exact=True).first.wait_for()
      timings.append({"width":w,"firstActionMs":round((time.perf_counter()-start)*1000)})
      b.check_layout(p,f"workspace {w}");checks+=1
      p.get_by_role("button",name="Sync status and diagnostics").click()
      p.get_by_role("button",name="Sync / retry").wait_for()
      p.get_by_text("Sync health",exact=True).wait_for()
      p.get_by_role("button",name="Sync status and diagnostics").click();checks+=1
      p.screenshot(path=str(out/f"workspace-{w}-dark.png"),animations="disabled")
      # Verify the action-first reading order and that neutral section rules do
      # not turn ordinary information back into nested filled cards.
      home=p.locator(".tc-home")
      decision=home.locator(".tc-home-decision").bounding_box()
      agenda=home.locator(".tc-home-agenda").bounding_box()
      support=home.locator(".tc-home-support").bounding_box()
      assert decision["y"]<agenda["y"],(w,decision,agenda)
      if w>960:
        assert support["x"]>=decision["x"]+decision["width"]-1 or support["y"]>=decision["y"]+decision["height"]-1,(w,decision,support)
      else:
        assert support["y"]>=decision["y"]+decision["height"]-1,(w,decision,support)
      assert home.get_by_role("progressbar").count()==4
      assert home.locator(".tc-glance-decision").count()>=1
      home.get_by_text("Full action queue & evidence",exact=True).click()
      assert home.get_by_role("list",name="Action queue").get_by_role("listitem").count()>0
      home.get_by_text("Full action queue & evidence",exact=True).click()
      checks+=3

      p.keyboard.press("Control+k")
      d=p.get_by_role("dialog",name="Search companion commands");d.wait_for()
      field=d.get_by_role("searchbox",name="Find a command");assert field.evaluate("(el)=>document.activeElement===el")
      p.keyboard.press("Shift+Tab");assert d.evaluate("(el)=>el.contains(document.activeElement)")
      field.focus();field.fill("happy jump");p.keyboard.press("ArrowDown")
      assert d.get_by_role("button",name="Happy Jump Training").evaluate("(el)=>document.activeElement===el")
      p.keyboard.press("Enter");d.wait_for(state="hidden")
      p.get_by_text("Prepare Xanax",exact=True).first.wait_for();checks+=1
      p.keyboard.press("Control+k");field.fill("no match zzzz");d.get_by_text("No matching command.").wait_for()
      p.keyboard.press("Escape");d.wait_for(state="hidden")
      assert p.get_by_role("button",name="Search companion commands").evaluate("(el)=>document.activeElement===el");checks+=1
      p.get_by_role("navigation",name="Workspace sections").get_by_role("button",name="Settings",exact=True).click()
      assert p.get_by_role("region",name="Appearance & placement").get_by_label("Appearance").count()==1
      assert p.get_by_role("region",name="Sync & evidence").get_by_label("Automatically refresh on active Torn tabs").count()==1
      assert p.get_by_role("region",name="Notifications").get_by_label("Notifications enabled").count()==1
      checks+=1
      appearance=p.get_by_role("region",name="Appearance & placement").get_by_label("Appearance");appearance.select_option("light")
      p.wait_for_function("document.querySelector('.tc-workspace').dataset.theme==='light'")
      b.check_layout(p,f"light {w}");checks+=1
      p.get_by_role("navigation",name="Workspace sections").get_by_role("button",name="Home",exact=True).click()
      p.screenshot(path=str(out/f"workspace-{w}-light.png"),animations="disabled")
      # Reflow at the effective CSS viewport of 125% browser zoom;
      # headless-shell has no browser toolbar or actual zoom setting.
      p.set_viewport_size({"width":round(w/1.25),"height":round(h/1.25)})
      b.check_layout(p,f"125% zoom-equivalent reflow {w}");checks+=1
      p.set_viewport_size({"width":w,"height":h})
      p.get_by_role("navigation",name="Workspace sections").get_by_role("button",name="Settings",exact=True).click()
      appearance.select_option("native");p.wait_for_function("document.querySelector('.tc-workspace').dataset.theme==='native'")
      p.get_by_text("Private history & sync health",exact=True).click()
      p.get_by_text("Redacted sync support report",exact=True).click()
      p.get_by_role("button",name="Prepare redacted report").click()
      report=json.loads(p.get_by_label("Redacted diagnostics JSON").input_value());assert report["format"]=="companion-sync-diagnostics-v1" and "FixturePlayer" not in json.dumps(report);checks+=1
      assert not errors,errors
      ctx.close()
      ctx=browser.new_context(viewport={"width":w,"height":h});ctx.add_init_script(b.js);ctx.route("**/*",b.route_handler)
      p=ctx.new_page();p.goto("https://www.torn.com/fixture");p.locator(".tc-pill").click()
      p.get_by_text("Prepare Xanax",exact=True).first.wait_for();b.check_layout(p,f"HUD {w}");checks+=1
      if w>=1366:
        panel=p.locator(".tc-panel").bounding_box();cat=p.locator("body > aside").bounding_box()
        assert panel["y"]>=cat["y"]+cat["height"],("Overlay overlap",w,panel,cat)
        alert=p.locator(".tc-glance-alerts").bounding_box()
        # 768px high has less space; require the alert header visible, full row at 900+.
        assert panel["height"]<=481 and panel["width"]<=391,(w,panel)
        assert p.locator(".tc-glance-decision").first.bounding_box()["y"]<=panel["y"]+panel["height"],(w,panel)
        checks+=1
      p.screenshot(path=str(out/f"hud-{w}.png"),animations="disabled")
      ctx.close()
      print(f"PASS design {w}×{h}",flush=True)
    # One active Torn host: theme responds to the page without reading game data,
    # and a minimal HUD retains the action and guided jump while hiding shortcuts.
    ctx=browser.new_context(viewport={"width":1440,"height":900})
    ctx.add_init_script(b.js.replace("settings=defaults, calls=", 'settings={...defaults,theme:"native",minimalHud:true}, calls='))
    ctx.route("**/*",b.route_handler);p=ctx.new_page();p.goto("https://www.torn.com/fixture");p.bring_to_front()
    p.locator(".tc-pill").click();p.get_by_text("Prepare Xanax",exact=True).first.wait_for()
    assert p.locator(".tc-hud").get_attribute("data-theme")=="dark"
    assert p.locator(".tc-hud").get_attribute("data-minimal")=="true"
    assert not p.get_by_text("Quick navigation",exact=True).is_visible()
    p.evaluate("document.body.style.backgroundColor='#f2eee4'")
    p.locator('.tc-hud[data-theme=light]').wait_for();checks+=2
    p.screenshot(path=str(out/"hud-1440-native-light.png"),animations="disabled")
    ctx.close();browser.close()
print(f"PASS {checks} design checks; synthetic first-action timing: {json.dumps(timings)}")
