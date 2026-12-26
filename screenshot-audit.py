import websocket, json, time, os, base64

WS_URL = "ws://localhost:9222/devtools/page/144158DA366753B225E03E84A0C21828"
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

class CDPClient:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=30)
        self.id = 0
    def send(self, method, params=None):
        self.id += 1
        msg = {"id": self.id, "method": method}
        if params: msg["params"] = params
        self.ws.send(json.dumps(msg))
        return json.loads(self.ws.recv())
    def enable_domains(self):
        for d in ["Page","Runtime","Emulation","Overlay","DOM","CSS"]:
            self.send(d + ".enable")
    def set_viewport(self, width, height):
        self.send("Emulation.setDeviceMetricsOverride", {
            "width": width, "height": height, "deviceScaleFactor": 1,
            "mobile": width <= 768, "fitWindow": False,
        })
        ua = "Mozilla/5.0 (Linux; Android 10; Mobile)" if width <= 768 else "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        self.send("Emulation.setUserAgentOverride", {"userAgent": ua})
    def navigate(self, url):
        self.send("Page.navigate", {"url": url})
        time.sleep(3)
    def screenshot(self, path, full_page=False):
        params = {"format": "png"}
        if full_page: params["captureBeyondViewport"] = True
        result = self.send("Page.captureScreenshot", params)
        if "data" in result:
            with open(path, "wb") as f:
                f.write(base64.b64decode(result["data"]))
            return True
        return False
    def scroll_to_bottom(self):
        self.send("Runtime.evaluate", {"expression": "window.scrollTo(0, document.body.scrollHeight)", "awaitPromise": True})
        time.sleep(2)
    def scroll_to_top(self):
        self.send("Runtime.evaluate", {"expression": "window.scrollTo(0, 0)", "awaitPromise": True})
        time.sleep(1)
    def get_page_height(self):
        result = self.send("Runtime.evaluate", {"expression": "document.body.scrollHeight", "returnByValue": True})
        return result.get("result", {}).get("value", 0)

def ensure_dir(path):
    os.makedirs(path, exist_ok=True)

def main():
    for category in RESOLUTIONS:
        ensure_dir(os.path.join(OUTPUT_DIR, category))
    ensure_dir(os.path.join(OUTPUT_DIR, "interactions"))

    print("Connecting to Chrome CDP...")
    client = CDPClient(WS_URL)
    client.enable_domains()
    print("Connected.")

    screenshot_count = 0

    for route_id, route_name in PUBLIC_ROUTES:
        url = f"{BASE_URL}/#{route_id}"
        print(f"\n{'='*50}")
        print(f"Capturing: {route_name} ({route_id})")
        print(f"{'='*50}")

        for category, resolutions in RESOLUTIONS.items():
            for res_name, width, height in resolutions:
                print(f"  Resolution: {res_name} ({category})")
                client.set_viewport(width, height)
                client.navigate(url)
                time.sleep(2)

                filename = f"{route_id}_{res_name}_top.png"
                filepath = os.path.join(OUTPUT_DIR, category, filename)
                if client.screenshot(filepath, full_page=False):
                    print(f"    Saved: {filename}")
                    screenshot_count += 1

                page_height = client.get_page_height()
                if page_height > height:
                    scroll_pos = height
                    section = 1
                    while scroll_pos < page_height and section <= 4:
                        client.send("Runtime.evaluate", {
                            "expression": f"window.scrollTo(0, {scroll_pos})", "awaitPromise": True})
                        time.sleep(1.5)
                        filename = f"{route_id}_{res_name}_scroll{section}.png"
                        filepath = os.path.join(OUTPUT_DIR, category, filename)
                        if client.screenshot(filepath, full_page=False):
                            print(f"    Saved: {filename}")
                            screenshot_count += 1
                        scroll_pos += height
                        section += 1
                client.scroll_to_top()

    # Landing page full page capture
    print("\nCapturing landing page full page...")
    client.set_viewport(1440, 900)
    client.navigate(f"{BASE_URL}/#/accueil")
    time.sleep(2)
    filepath = os.path.join(OUTPUT_DIR, "interactions", "landing_homepage_1440x900_full.png")
    if client.screenshot(filepath, full_page=True):
        print(f"    Saved: landing_homepage_1440x900_full.png")
        screenshot_count += 1

    client.ws.close()

    print(f"\n{'='*50}")
    print(f"AUDIT SCREENSHOTS COMPLETE")
    print(f"Total screenshots: {screenshot_count}")
    print(f"Output: {OUTPUT_DIR}")
    print(f"{'='*50}")

if __name__ == "__main__":
    main()