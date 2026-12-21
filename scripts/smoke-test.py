"""Installs an APK on the running Android emulator and uses the app like a person would.

Usage: python scripts/smoke-test.py path/to/Nyxkey.apk
Screenshots of each step are saved in build/smoke.
"""
import pathlib
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = "com.anonymous.JayzPasswordManager"
PASSWORD = "Nyxkey-Test-2026"
DISMISS = {"wait", "not now"}
SHOTS = pathlib.Path("build/smoke")


def adb(*args):
    return subprocess.run(["adb", *args], capture_output=True, timeout=120).stdout


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/ui.xml")
    xml = adb("exec-out", "cat", "/sdcard/ui.xml")
    try:
        return list(ET.fromstring(xml).iter("node"))
    except ET.ParseError:
        return []


def shot(name):
    (SHOTS / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p"))


def find(label, field=False, timeout=60):
    """Waits for an element by its text or accessibility label."""
    end = time.time() + timeout
    seen = []
    while time.time() < end:
        seen = nodes()
        for node in seen:
            if field and node.get("class") != "android.widget.EditText":
                continue
            if label in (node.get("text"), node.get("content-desc")):
                return node
        # Another app not responding, and the offer to turn on biometric unlock
        for node in seen:
            if node.get("text", "").lower() in DISMISS - {label.lower()}:
                tap_node(node)
        time.sleep(1)
    shot("failed")
    print("On screen:", [n.get("text") or n.get("content-desc") for n in seen if n.get("text") or n.get("content-desc")])
    (SHOTS / "logcat.txt").write_bytes(adb("logcat", "-d"))
    print(adb("logcat", "-b", "crash", "-d").decode(errors="replace")[-8000:])
    sys.exit(f"FAILED: '{label}' didn't appear")


def tap_node(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    adb("shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2))


def tap(label):
    tap_node(find(label))


def hide_keyboard():
    if b"mInputShown=true" in adb("shell", "dumpsys", "input_method"):
        adb("shell", "input", "keyevent", "BACK")
        time.sleep(1)


def fill(label, text):
    hide_keyboard()
    # Fields move while the keyboard opens, so check that the tap hit the right one
    for _ in range(6):
        node = find(label, field=True)
        if node.get("focused") == "true":
            break
        tap_node(node)
        time.sleep(1.5)
    else:
        sys.exit(f"FAILED: couldn't focus '{label}'")
    adb("shell", "input", "text", text)
    time.sleep(0.5)


def step(name):
    shot(name)
    print("ok:", name, flush=True)


SHOTS.mkdir(parents=True, exist_ok=True)
print(adb("install", "-r", sys.argv[1]).decode())
adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
adb("logcat", "-c")
adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")

find("Choose a master password", timeout=120)
step("1-create")
fill("Master password", PASSWORD)
fill("Repeat it", PASSWORD)
step("1b-typing")
adb("shell", "input", "keyevent", "ENTER")
find("Nothing here yet")
step("2-new-vault")

tap("Add a login")
fill("Name", "GitHub")
hide_keyboard()
tap("Generate a strong one")
tap("Add login")
find("1 login")
step("3-login-added")

tap("Lock vault")
find("Your vault is locked")
fill("Master password", PASSWORD)
adb("shell", "input", "keyevent", "ENTER")
find("1 login")
step("4-unlocked")

adb("shell", "am", "force-stop", APP)
adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
fill("Master password", PASSWORD)
adb("shell", "input", "keyevent", "ENTER")
find("1 login")
step("5-unlocked-after-restart")

tap("Settings")
find("Appearance")
tap("Back")
find("1 login")
step("6-settings-and-back")
