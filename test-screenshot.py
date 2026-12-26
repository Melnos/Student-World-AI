import websocket, json, time, os, base64, sys

WS_URL = sys.argv[1] if len(sys.argv) > 1 else "ws://localhost:9222/devtools/page/2D018F7D39E99100ADB934F6AAEF017B"
OUT = sys.argv[2] if len(sys.argv) > 2 else "c:\\temp\\test.png"

ws = websocket.create_connection(WS_URL, timeout=30)
cid = 0

def send(method, params=None):
    global cid
    cid += 1
    msg = {"id": cid, "method": method}
    if params: msg["params"] = params
    ws.send(json.dumps(msg))
    # Read response - skip events until we get our response
    for _ in range(100):
        try:
            resp = json.loads(ws.recv())
            if "id" in resp and resp["id"] == cid:
                return resp
        except:
            break
        time.sleep(0.1)
    return {"error": {"message": "timeout or no response"}}

print("Enabling Page domain...")
r = send("Page.enable")
print(f"  Page.enable: {r}")

print("Enabling Runtime domain...")
r = send("Runtime.enable")
print(f"  Runtime.enable: {r}")

print("Setting viewport to 1440x900...")
r = send("Emulation.setDeviceMetricsOverride", {
    "width": 1440, "height": 900, "deviceScaleFactor": 1,
    "mobile": False, "fitWindow": False,
})
print(f"  Result: {r}")

print("Navigating to http://localhost:5173/#/accueil...")
r = send("Page.navigate", {"url": "http://localhost:5173/#/accueil"})
print(f"  Nav result: {r}")

# Simple wait for page to settle
print("Waiting 5 seconds for page to load...")
time.sleep(5)

r = send("Runtime.evaluate", {"expression": "document.body.scrollHeight", "returnByValue": True})
height = r.get("result", {}).get("value", 0)
print(f"  Page height: {height}px")

print("Capturing screenshot...")
r = send("Page.captureScreenshot", {"format": "png"})
if r and "data" in r:
    with open(OUT, "wb") as f:
        f.write(base64.b64decode(r["data"]))
    print(f"  Saved to {OUT}")
else:
    print(f"  Screenshot failed: {r}")

ws.close()
print("Done.")

r = send("Runtime.evaluate", {"expression": "document.body.scrollHeight", "returnByValue": True})
height = r.get("result", {}).get("value", 0)
print(f"  Page height: {height}px")

print("Capturing screenshot...")
r = send("Page.captureScreenshot", {"format": "png"})
if r and "data" in r:
    with open(OUT, "wb") as f:
        f.write(base64.b64decode(r["data"]))
    print(f"  Saved to {OUT}")
else:
    print(f"  Screenshot failed: {r}")

ws.close()
print("Done.")