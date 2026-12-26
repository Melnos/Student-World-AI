import websocket, json, time, os, base64

BASE_URL = "http://localhost:5173"
BASE_DIR = "c:\\Users\\djima\\Mel projet\\student-world-ai\\student-world-ai-react\\student-world-ai-audit-v2"
RESOLUTIONS = {
    "desktop": [("1440x900", 1440, 900), ("1920x1080", 1920, 1080)],
    "tablet": [("1024x768", 1024, 768), ("768x1024", 768, 1024)],
    "mobile": [("390x844", 390, 844), ("375x812", 375, 812), ("430x932", 430, 932)],
}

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
        time.sleep(5) # Allow animations
    def screenshot(self, path):
        r = self.send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
        data = r.get("result", {}).get("data", "") if r else ""
        if data:
            with open(path, "wb") as f: f.write(base64.b64decode(data))
            return True
        return False

def main():
    import urllib.request
    try:
        targets = json.loads(urllib.request.urlopen("http://localhost:9222/json/list", timeout=10).read())
        page_target = next((t for t in targets if t.get("type") == "page"), None)
        if not page_target: return
        cdp = CDP(page_target["webSocketDebuggerUrl"])
        for cat, res in RESOLUTIONS.items():
            for name, w, h in res:
                cdp.set_viewport(w, h)
                cdp.navigate(f"{BASE_URL}/#/accueil")
                cdp.screenshot(os.path.join(BASE_DIR, "screenshots", cat, f"accueil_{name}.png"))
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
