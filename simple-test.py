import websocket, json

WS_URL = "ws://localhost:9222/devtools/page/2D018F7D39E99100ADB934F6AAEF017B"
ws = websocket.create_connection(WS_URL, timeout=10)
ws.send(json.dumps({"id": 1, "method": "Page.enable"}))
resp_str = ws.recv()
resp = json.loads(resp_str)
print("Page.enable:", resp)
ws.send(json.dumps({"id": 2, "method": "Emulation.setDeviceMetricsOverride", "params": {"width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False, "fitWindow": False}}))
resp_str = ws.recv()
resp = json.loads(resp_str)
print("Viewport:", resp)
ws.send(json.dumps({"id": 3, "method": "Page.captureScreenshot", "params": {"format": "png"}}))
resp_str = ws.recv()
resp = json.loads(resp_str)
print("Screenshot keys:", list(resp.keys()) if resp else "None")
import base64
result_data = resp.get("result", {})
if "data" in result_data:
    with open("c:\\temp\\simple-test.png", "wb") as f:
        f.write(base64.b64decode(result_data["data"]))
    print(f"Saved screenshot ({len(result_data['data'])} chars base64)")
else:
    print(f"Full response: {resp}")
ws.close()
print("Done")