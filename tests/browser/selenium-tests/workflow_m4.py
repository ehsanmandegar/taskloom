"""Visible Firefox smoke test for the live Taskloom wizard. Never submits a project."""
import base64
import json
import shutil
import socket
import subprocess
import time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


OUT = Path(__file__).resolve().parents[1] / "test-results" / time.strftime("m4-%Y%m%d-%H%M%S")
APP = "http://localhost:8003/"
ELEMENT = "element-6066-11e4-a52e-4f735466cecf"


def wait_for(check, description, seconds=15):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        result = check()
        if result:
            return result
        time.sleep(0.25)
    raise TimeoutError(description)


def request(url, data=None, method=None):
    body = None if data is None else json.dumps(data).encode()
    req = Request(url, body, {"Content-Type": "application/json"}, method=method)
    try:
        with urlopen(req, timeout=60) as response:
            return json.load(response)["value"]
    except HTTPError as exc:
        raise RuntimeError(json.load(exc)["value"]["message"]) from exc


def exercise(session):
    def wd(path, data=None):
        return request(session + "/" + path, data)

    def elements(selector):
        using = "xpath" if selector.startswith("//") else "css selector"
        return [item[ELEMENT] for item in wd("elements", {"using": using, "value": selector})]

    def element(selector, timeout=15):
        return "element/" + wait_for(lambda: elements(selector), selector, timeout)[0]

    def click(selector, timeout=15):
        target = element(selector, timeout)
        wait_for(lambda: wd(target + "/enabled"), selector + " disabled")
        wd(target + "/click", {})
        time.sleep(0.6)

    def button(css, en, fa):
        return f"//button[contains(@class,'{css}') and (normalize-space(.)='{en}' or normalize-space(.)='{fa}')]"

    def capture(name):
        (OUT / (name + ".png")).write_bytes(base64.b64decode(wd("screenshot")))
        print(name, flush=True)

    def advance(step):
        element(f".sdlc-wizard-step:nth-child({step}).active")
        click("//div[contains(@class,'sdlc-wizard-nav')]//button[normalize-space(.)='Next' or normalize-space(.)='بعدی']")
        element(f".sdlc-wizard-step:nth-child({step + 1}).active")

    wd("window/rect", {"width": 1400, "height": 940})
    wd("url", {"url": APP})
    print("Sign in as a team admin in Firefox. Waiting up to five minutes.", flush=True)
    click(button("admin-menu-item", "SDLC Platform", "پلتفرم SDLC"), 300)
    click(button("sdlc-tab", "Projects", "پروژه‌ها"))
    click(button("sdlc-btn", "New Project", "پروژه جدید"))
    for selector, text in [("#new-project-id", "m4-check-" + str(int(time.time()))),
                           ("#new-project-name", "Workflow UI check")]:
        click(selector)
        wd(element(selector) + "/value", {"text": text})
    capture("01-project")
    advance(1)
    rows = ".wf-stages ol li"
    wait_for(lambda: len(elements(rows)) == 6, "Expected six default stages")
    capture("02-workflow")
    click(rows + ":first-child .wf-review input")
    element(".wf-members select")
    if wd(element(".sdlc-wizard-nav .sdlc-btn-primary") + "/enabled"):
        raise AssertionError("Next allowed a missing reviewer")
    capture("03-review-required")
    click(rows + ":first-child .wf-review input")
    click(rows + ":last-child > button")
    wait_for(lambda: len(elements(rows)) == 5, "Removal failed")
    click(".wf-removed button")
    wait_for(lambda: len(elements(rows)) == 6, "Restore failed")
    click(".wf-editor details summary")
    element(".workflow-flow-svg")
    capture("04-map")
    advance(2)
    element(".sdlc-agent-tabs")
    capture("05-agents")
    advance(3)
    advance(4)
    element(".sdlc-review-section")
    capture("06-summary")
    print("PASS. Review reached without saving.", OUT, flush=True)


def main():
    cached = sorted((Path.home() / ".cache/selenium/geckodriver/win64").glob("*/geckodriver.exe"))
    driver = shutil.which("geckodriver") or (cached[-1] if cached else None)
    if not driver:
        raise FileNotFoundError("GeckoDriver is required")
    OUT.mkdir(parents=True, exist_ok=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = str(sock.getsockname()[1])
    base = "http://127.0.0.1:" + port
    process = subprocess.Popen([str(driver), "--host", "127.0.0.1", "--port", port])
    session = None
    try:
        def ready():
            if process.poll() is not None:
                raise RuntimeError("GeckoDriver stopped")
            try:
                return request(base + "/status")["ready"]
            except URLError:
                return False
        wait_for(ready, "GeckoDriver did not start")
        result = request(base + "/session", {"capabilities": {"alwaysMatch": {"browserName": "firefox"}}})
        session = base + "/session/" + result["sessionId"]
        exercise(session)
        input("Press Enter to close the test browser.")
    finally:
        try:
            if session:
                request(session, method="DELETE")
        finally:
            process.terminate()
            process.wait(timeout=10)


if __name__ == "__main__":
    main()
