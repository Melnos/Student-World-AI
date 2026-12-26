import websocket, json, time, os, base64

BASE_URL = "http://localhost:5173"
OUTPUT_DIR = "c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit-v2\\screenshots"

RESOLUTIONS = {
    "desktop": [("1440x900", 1440, 900)],
    "mobile": [("390x844", 390, 844), ("375x812", 375, 812), ("430x932", 430, 932)],
}

ROUTES = ["accueil", "connexion", "inscription"]

def ensure(d):
    os.makedirs(d, exist_ok=True)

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
                if "id" in resp and resp["id"] == self.cid: return resp
            except: break
            time.sleep(0.05)
        return {"error": {"message": "timeout"}}
    def set_viewport(self, w, h):
        self.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 1, "mobile": w <= 768})
    def navigate(self, url):
        self.send("Page.navigate", {"url": url})
        time.sleep(4)
    def screenshot(self, path):
        r = self.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": True})
        data = r.get("result", {}).get("data", "") if r else ""
        if data:
            with open(path, "wb") as f: f.write(base64.b64decode(data))
            return True
        return False

def main():
    import urllib.request
    targets = json.loads(urllib.request.urlopen("http://localhost:9222/json/list", timeout=10).read())
    page_target = next((t for t in targets if t.get("type") == "page"), None)
    if not page_target: return
    
    cdp = CDP(page_target["webSocketDebuggerUrl"])
    for cat, res in RESOLUTIONS.items():
        for name, w, h in res:
            ensure(os.path.join(OUTPUT_DIR, cat))
            cdp.set_viewport(w, h)
            for route in ROUTES:
                cdp.navigate(f"{BASE_URL}/#{route}")
                cdp.screenshot(os.path.join(OUTPUT_DIR, cat, f"{route}_{name}.png"))

if __name__ == "__main__":
    main()
