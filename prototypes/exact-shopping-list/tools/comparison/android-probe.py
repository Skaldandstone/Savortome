"""Drive an already-open shopping list with ADB and inspect Android's accessibility nodes."""
import argparse
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--adb", default="adb")
parser.add_argument("--serial", required=True)
parser.add_argument("--client", choices=["current", "exact"], required=True)
parser.add_argument("--out", type=Path, required=True)
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)

def adb(*command):
    return subprocess.check_output([args.adb, "-s", args.serial, *command], timeout=25)

def dump(label):
    adb("shell", "uiautomator", "dump", "/data/local/tmp/savortome-list.xml")
    xml = adb("exec-out", "cat", "/data/local/tmp/savortome-list.xml")
    (args.out / (label + ".xml")).write_bytes(xml)
    return list(ET.fromstring(xml).iter("node"))

def name(node):
    return node.get("content-desc") or node.get("text", "")

def checkbox(nodes, ingredient):
    found = [node for node in nodes if ingredient.lower() in name(node).lower() and node.get("checkable") == "true"]
    if len(found) != 1:
        raise AssertionError(f"Expected one named Android checkbox for {ingredient}. Found {[name(n) for n in found]}")
    return found[0]

def tap(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))
    time.sleep(0.8)

def state(node):
    return node.get("checked") == "true"

start = dump("01-list")
headings = [name(n).casefold() for n in start]
positions = [headings.index(heading) for heading in ("produce", "dairy & eggs", "pantry")]
assert positions == sorted(positions), headings
banana = checkbox(start, "Bananas")
assert not state(banana)
tap(banana)
in_basket = dump("02-checked")
assert state(checkbox(in_basket, "Bananas"))
tap(checkbox(in_basket, "Bananas"))
restored = dump("03-unchecked")
assert not state(checkbox(restored, "Bananas"))

if args.client == "exact":
    buttons = [n for n in restored if "simulate a failed save" in name(n).casefold()]
    assert buttons, "Missing fault injection control"
    tap(buttons[0])
tap(checkbox(dump("04-armed"), "Milk"))
failed = dump("05-failed")
assert any("try again" in name(n).casefold() for n in failed)
(args.out / "rejected-save.png").write_bytes(adb("exec-out", "screencap", "-p"))
rolled_back = not state(checkbox(failed, "Milk"))
print("Aisle order, named OS checkboxes, check and uncheck: PASS")
print("Checkbox after rejected save:", "restored" if rolled_back else "still checked")
if args.client == "exact":
    assert rolled_back, "Exact did not roll back the rejected update"
if rolled_back:
    tap(checkbox(failed, "Milk"))
    retried = dump("06-retry")
    assert state(checkbox(retried, "Milk"))
    assert not any("try again" in name(n).casefold() for n in retried)
    print("Retry after rejection: PASS")
    if args.client == "exact":
        package = "com.skaldandstone.savortome.shoppingprototype"
        adb("shell", "am", "force-stop", package)
        adb("shell", "am", "start", "-W", "-n", package + "/dev.exact.app.MainActivity")
        assert state(checkbox(dump("07-relaunched"), "Milk"))
        print("Accepted basket after Android relaunch: PASS")
