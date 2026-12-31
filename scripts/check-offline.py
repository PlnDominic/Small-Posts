"""Exercise mobile/game.ts in offline Chromium with Python Playwright installed."""
import json
from pathlib import Path
from shutil import which
import os
import sys
from playwright.sync_api import sync_playwright

source = (Path(__file__).resolve().parents[1] / "mobile/game.ts").read_text()
html, _ = json.JSONDecoder().raw_decode(source.split("const html: string = ", 1)[1])
home = "https://small-poles.vercel.app/"
webgl = "--webgl" in sys.argv
with sync_playwright() as pw:
    args = ["--disable-webgl"]
    if webgl:
        args = ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist"] if os.getenv("EGL_PLATFORM") else ["--enable-unsafe-swiftshader"]
    browser = pw.chromium.launch(executable_path=which("chromium"), args=args)
    context = browser.new_context(offline=True, viewport={"width": 844, "height": 390}, has_touch=True)
    # Supply only the bundled HTML at the WebView base URL. No other response is available.
    def route(request):
        if request.request.is_navigation_request() and request.request.url == home:
            request.fulfill(content_type="text/html", body=html)
        else:
            request.abort("internetdisconnected")

    context.route("**/*", route)
    page = context.new_page()
    page.set_default_timeout(150000 if webgl else 30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def tap(selector):
        print("Tap", selector, flush=True)
        page.locator(selector).first.tap()

    if webgl:
        # Exercise a returning player with Fast graphics on a software GPU.
        page.add_init_script("""localStorage.setItem('small-poles-settings', '{"graphics":2}');
            localStorage.setItem('small-poles-guest', '{"matches":1}');
            localStorage.setItem('small-poles-lesson', '1');""")
    page.goto(home, wait_until="domcontentloaded")
    assert not page.evaluate("navigator.onLine")
    assert page.locator("#pitch").evaluate("canvas => !!canvas.getContext('webgl2')") == webgl
    if not webgl:
        tap('#play')
        tap('#coach-skip')
        tap('#pause')
        tap('#resume')
        tap('#pause')
        tap('[data-screen="pause"] [data-home]')
        tap('[data-screen="home"] [data-open="settings"]')
        tap('[data-option="theme"] button:last-child')
        # Simulate a guest who has already completed the free match.
        page.evaluate("""localStorage.setItem('small-poles-guest', '{"matches":1}')""")
        page.reload()
        tap('[data-screen="home"] [data-open="settings"]')
        assert page.locator('[data-option="theme"] button:last-child').get_attribute('aria-pressed') == 'true'
        tap('[data-screen="settings"] [data-back]')
    tap('#play')
    tap('#kickoff')
    tap('#pass')
    page.wait_for_function("initial => document.getElementById('clock').textContent !== initial", arg=page.inner_text('#clock'))
    tap('#pause')
    page.locator('#resume').wait_for(state='visible')
    assert not errors, errors
    print("PASS offline WebGL returning guest" if webgl else "PASS offline lesson, pause, resume, saved theme and returning guest")
    browser.close()
