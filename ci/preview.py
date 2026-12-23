#!/usr/bin/env python3
"""Screenshots of Tabno's preview screen in the iOS Simulator (see .github/workflows/preview.yml).

  preview.py boot         create and start the simulators, without waiting for them
  preview.py shoot APP    install APP and take every picture into preview/
  preview.py sheet        join the pictures into preview/all.png (needs Pillow)

What YouTube shows (a consent page, a block, nothing) is a result to look at, not a failure.
A failure is an app that does not start, dies, or shows another size than asked for.
"""
import json
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

BUNDLE = "com.vupduv.tabno.ios"
# Points left to the app: the test car first, then the sizes of docs/carplay-sizes.md.
SIZES = ["380x344", "329x228", "355x240", "595x240", "255x400", "595x360", "355x195"]
# What to show, with the app's launch arguments for it.
SCENES = {"home": [], "video": ["-carVideo", "aqz-KE-bpKQ"], "keyboard": ["-carKeyboard", "YES"]}
SIMULATORS = 2  # the runner has 4 cores and 14 GB
OUT = Path("preview")
DEVICES = Path("build-preview-devices.json")

BOOT_WAIT = 600  # seconds; slow on Intel, and the build runs at the same time
PAGE_WAIT = 90  # for the page to finish loading
SCENE_WAIT = 30  # after that, for the keyboard or the video
SETTLE = 10  # YouTube draws its content after the page has loaded
BUDGET = 22 * 60  # no new picture after this: the step ends at 30 minutes, and what there is must be kept

# Lines of the app's log (CarLog prints them).
PAGE_DONE = re.compile(r"Web tải xong|Web lỗi|Web không mở được")
SCENE_OPEN = {"keyboard": re.compile(r"Mở bàn phím"), "video": re.compile(r"Trang: video")}
SHOWN_SIZE = re.compile(r"Màn xe đã hiện: (\d+x\d+)")


def simctl(*args, timeout=300, check=True):
    done = subprocess.run(
        ["xcrun", "simctl", *args], capture_output=True, text=True, timeout=timeout)
    if check and done.returncode:
        raise RuntimeError(f"simctl {' '.join(args)}: {done.stderr.strip() or done.stdout.strip()}")
    return done.stdout


def version(text):
    return tuple(int(part) for part in text.split("."))


def pick_device():
    """The biggest iPhone on the newest iOS that the selected Xcode can build for."""
    sdk = subprocess.run(
        ["xcrun", "--sdk", "iphonesimulator", "--show-sdk-version"],
        capture_output=True, text=True, check=True).stdout.strip()
    runtimes = [
        r for r in json.loads(simctl("list", "-j", "runtimes"))["runtimes"]
        if r["isAvailable"] and r["identifier"].split(".")[-1].startswith("iOS-")
        and version(r["version"])[:2] <= version(sdk)[:2]
    ]
    devices = json.loads(simctl("list", "-j", "devices", "available"))["devices"]
    for runtime in sorted(runtimes, key=lambda r: version(r["version"]), reverse=True):
        phones = [d for d in devices.get(runtime["identifier"], []) if d["name"].startswith("iPhone")]
        if phones:
            def size(d):
                name = d["name"]
                number = re.search(r"\d+", name)
                return ("Pro Max" in name, "Plus" in name, int(number.group()) if number else 0)
            return max(phones, key=size), runtime
    raise RuntimeError(f"no iPhone simulator for SDK {sdk}")


def boot():
    phone, runtime = pick_device()
    print(f"{phone['name']}, iOS {runtime['version']}, x{SIMULATORS}")
    udids = []
    for n in range(SIMULATORS):
        udid = simctl(
            "create", f"preview-{n}", phone["deviceTypeIdentifier"], runtime["identifier"]).strip()
        simctl("boot", udid)
        udids.append(udid)
    DEVICES.write_text(json.dumps(udids))


class App:
    """The app running on one simulator, with its log going to a file."""

    def __init__(self, udid, args, log):
        self.log = log
        # A terminal, not a pipe: Swift's print then writes each line at once.
        self.file = open(log, "wb")
        self.process = subprocess.Popen(
            ["xcrun", "simctl", "launch", "--console-pty", "--terminate-running-process",
             udid, BUNDLE, *args],
            stdin=subprocess.DEVNULL, stdout=self.file, stderr=subprocess.STDOUT)

    def text(self):
        return self.log.read_text(errors="replace")

    def alive(self):
        return self.process.poll() is None

    def wait_for(self, pattern, seconds):
        end = time.monotonic() + seconds
        while time.monotonic() < end and self.alive():
            if pattern.search(self.text()):
                return True
            time.sleep(0.5)
        return False

    def close(self, udid):
        simctl("terminate", udid, BUNDLE, check=False)
        try:
            self.process.wait(10)
        except subprocess.TimeoutExpired:
            self.process.kill()
        self.file.close()


def shoot_one(udid, size, scene):
    """Take one picture. Returns the problems, and notes that are no failure."""
    name = f"{size}-{scene}"
    args = ["-carPreview", size, "-AppleLanguages", "(vi)", "-AppleLocale", "vi_VN", *SCENES[scene]]
    problems, notes = [], []
    began = time.monotonic()
    app = App(udid, args, OUT / "logs" / f"{name}.txt")
    try:
        if not app.wait_for(PAGE_DONE, PAGE_WAIT):
            notes.append(f"trang chưa báo tải xong sau {PAGE_WAIT} giây")
        if scene in SCENE_OPEN and not app.wait_for(SCENE_OPEN[scene], SCENE_WAIT):
            notes.append(f"không thấy {scene} mở")
        time.sleep(SETTLE)
        if not app.alive():
            problems.append("app đã thoát")
        simctl("io", udid, "screenshot", str(OUT / f"{name}.png"))
        shown = SHOWN_SIZE.findall(app.text())
        if shown and shown[-1] != size:
            problems.append(f"app hiện cỡ {shown[-1]}")
        elif not shown:
            notes.append("log không có dòng cỡ màn")
    except (RuntimeError, subprocess.TimeoutExpired) as error:
        problems.append(str(error))
    finally:
        app.close(udid)
    state = "; ".join(problems + notes) or "ổn"
    print(f"{'LỖI' if problems else 'xong'} {name} ({time.monotonic() - began:.0f} giây): {state}", flush=True)
    return name, problems, notes


def shoot(app_path):
    (OUT / "logs").mkdir(parents=True, exist_ok=True)
    udids = json.loads(DEVICES.read_text())
    jobs = queue.Queue()
    # The test car first, then scene by scene: if time runs out, what matters most is there.
    wanted = [(SIZES[0], scene) for scene in SCENES]
    wanted += [(size, scene) for scene in SCENES for size in SIZES[1:]]
    for job in wanted:
        jobs.put(job)
    results, failures = [], []

    def work(udid):
        try:
            simctl("bootstatus", udid, "-b", timeout=BOOT_WAIT)
            simctl("ui", udid, "appearance", "dark", check=False)
            simctl("install", udid, app_path)
        except (RuntimeError, subprocess.TimeoutExpired) as error:
            failures.append(f"simulator {udid}: {error}")
            return
        while time.time() - began < BUDGET:
            try:
                size, scene = jobs.get_nowait()
            except queue.Empty:
                return
            results.append(shoot_one(udid, size, scene))

    began = time.time()
    workers = [threading.Thread(target=work, args=(udid,)) for udid in udids]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join()

    for report in (Path.home() / "Library/Logs/DiagnosticReports").glob("Tabno*"):
        if report.stat().st_mtime >= began:
            shutil.copy(report, OUT / "logs")
            failures.append(f"báo cáo crash: {report.name}")
    failures += [f"{name}: {'; '.join(problems)}" for name, problems, _ in results if problems]
    missing = len(wanted) - len(results)
    if missing:
        failures.append(f"thiếu {missing} ảnh")
    for name, _, notes in sorted(results):
        for note in notes:
            print(f"::warning::{name}: {note}")
    for failure in failures:
        print(f"::error::{failure}")
    return 1 if failures else 0


def sheet():
    from PIL import Image

    cell = (330, 720)
    image = Image.new("RGB", (cell[0] * len(SIZES), cell[1] * len(SCENES)), "#803030")
    for row, scene in enumerate(SCENES):
        for column, size in enumerate(SIZES):
            path = OUT / f"{size}-{scene}.png"
            if not path.exists():
                continue
            shot = Image.open(path).convert("RGB")
            shot.thumbnail((cell[0] - 10, cell[1] - 10))
            image.paste(shot, (column * cell[0] + 5, row * cell[1] + 5))
    image.save(OUT / "all.png")


if __name__ == "__main__":
    command = sys.argv[1:2]
    if command == ["boot"]:
        boot()
    elif command == ["shoot"] and len(sys.argv) == 3:
        sys.exit(shoot(sys.argv[2]))
    elif command == ["sheet"]:
        sheet()
    else:
        sys.exit(__doc__)
