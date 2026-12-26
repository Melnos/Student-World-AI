import websocket, json, time, os, base64, sys

BASE_URL = "http://localhost:5173"
OUTPUT_DIR = "c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit\\screenshots"

RESOLUTIONS = {
    "desktop": [("1440x900", 1440, 900), ("1920x1080", 1920, 1080)],
    "tablet": [("1024x768", 1024, 768), ("768x1024", 768, 1024)],
    "mobile": [("390x844", 390, 844), ("375x812", 375, 812), ("430x932", 430, 932)],
}

PUBLIC_ROUTES = [
    ("accueil", "Accueil"), ("connexion", "Connexion"), ("inscription", "Inscription"),
    ("mot-de-passe-oublie", "Mot de passe oublie"), ("reinitialisation", "Reinitialisation"),
    ("verification-email", "Verification email"),
]

class CDP:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=30)
        self.cid = 0
    def send(self, method, params=None):
        self.cid += 1
        msg = {"id": self.cid, "method": method}
        if params: msg["params"] = params
        self.ws.send(json.dumps(msg))
        for _ in range(200):
            try:
                resp = json.loads(self.ws.recv())
                if "id" in resp and resp["id"] == self.cid:
                    return resp
            except:
                break
            time.sleep(0.05)
        return {"error": {"message": "timeout"}}
    def set_viewport(self, w, h):
        self.send("Emulation.setDeviceMetricsOverride", {
            "width": w, "height": h, "deviceScaleFactor": 1,
            "mobile": w <= 768, "fitWindow": False,
        })
    def navigate(self, url):
        self.send("Page.navigate", {"url": url})
        time.sleep(4)
    def screenshot(self, path, full=False):
        r = self.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": full})
        data = r.get("result", {}).get("data", "") if r else ""
        if data:
            with open(path, "wb") as f:
                f.write(base64.b64decode(data))
            return True
        return False
    def page_height(self):
        r = self.send("Runtime.evaluate", {"expression": "document.body.scrollHeight", "returnByValue": True})
        return r.get("result", {}).get("value", 0) if r else 0
    def scroll(self, y):
        self.send("Runtime.evaluate", {"expression": f"window.scrollTo(0, {y})", "awaitPromise": True})
        time.sleep(1.5)
    def top(self):
        self.scroll(0)

def ensure(d):
    os.makedirs(d, exist_ok=True)

def main():
    # Get page target
    import urllib.request
    targets = json.loads(urllib.request.urlopen("http://localhost:9222/json/list", timeout=10).read())
    page_target = None
    for t in targets:
        if t.get("type") == "page":
            page_target = t
            break
    if not page_target:
        print("ERROR: No page target found")
        return
    
    ws_url = page_target["webSocketDebuggerUrl"]
    print(f"Using page target: {page_target['title']} ({page_target['url']})")
    
    cdp = CDP(ws_url)
    cdp.send("Page.enable")
    cdp.send("Runtime.enable")
    
    total = 0
    
    for route_id, route_name in PUBLIC_ROUTES:
        print(f"\n{'='*50}")
        print(f"Route: {route_name} ({route_id})")
        print(f"{'='*50}")
        
        for category, resolutions in RESOLUTIONS.items():
            for res_name, w, h in resolutions:
                print(f"  {res_name} ({category})...", end=" ")
                cdp.set_viewport(w, h)
                cdp.navigate(f"{BASE_URL}/#{route_id}")
                
                fname = f"{route_id}_{res_name}_top.png"
                fpath = os.path.join(OUTPUT_DIR, category, fname)
                ensure(os.path.dirname(fpath))
                if cdp.screenshot(fpath, full=False):
                    print(f"OK")
                    total += 1
                else:
                    print("FAILED")
                
                # Scroll captures for long pages
                ph = cdp.page_height()
                if ph > h:
                    scroll_y = h
                    section = 1
                    while scroll_y < ph and section <= 4:
                        cdp.scroll(scroll_y)
                        fname = f"{route_id}_{res_name}_scroll{section}.png"
                        fpath = os.path.join(OUTPUT_DIR, category, fname)
                        ensure(os.path.dirname(fpath))
                        if cdp.screenshot(fpath, full=False):
                            total += 1
                        scroll_y += h
                        section += 1
                cdp.top()
    
    # Full page capture of landing
    print("\nFull page capture: Landing (1440x900)...")
    cdp.set_viewport(1440, 900)
    cdp.navigate(f"{BASE_URL}/#/accueil")
    fpath = os.path.join(OUTPUT_DIR, "interactions", "landing_homepage_1440x900_full.png")
    ensure(os.path.dirname(fpath))
    if cdp.screenshot(fpath, full=True):
        print("OK")
        total += 1
    
    cdp.ws.close()
    print(f"\nTotal screenshots: {total}")

if __name__ == "__main__":
    main()