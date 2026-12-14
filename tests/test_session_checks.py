"""Plus: the game-mode / desktop checks and the Steam account lookup are asked
every few seconds; they keep their answer while the process (or files) it came
from stay the same, instead of scanning /proc or re-parsing files each time."""
import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]


def load(name, file):
    for mod in ("decky", "aiohttp", "aiohttp.client_exceptions", "tab_utils", "tab_utils.cdp"):
        sys.modules.setdefault(mod, mock.MagicMock())
    sys.path.insert(0, str(ROOT / "defaults"))
    sys.path.insert(0, str(ROOT / "py_modules"))
    spec = importlib.util.spec_from_file_location(name, ROOT / "defaults" / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


class DesktopSessionMemoTest(unittest.TestCase):
    def setUp(self):
        self.v = load("vesktop_memo_test", "vesktop.py")
        self.comms = {50: "gamescope"}
        self.scans = []
        self.clock = Clock()

        def pids(comm=None, **_):
            self.scans.append(comm)
            names = (comm or "").split("|")
            return [p for p, c in self.comms.items() if c in names]
        self.patches = [
            mock.patch.object(self.v.host, "WINDOWS", False),
            mock.patch.object(self.v, "proc_pids", side_effect=pids),
            mock.patch.object(self.v, "_comm_of", side_effect=lambda pid: self.comms.get(pid)),
            mock.patch.object(self.v.time, "monotonic", self.clock),
        ]
        for p in self.patches:
            p.start()
        self.addCleanup(lambda: [p.stop() for p in self.patches])

    def test_game_mode_is_kept_while_gamescope_lives(self):
        self.assertFalse(self.v.desktop_session())
        first = len(self.scans)
        for _ in range(5):
            self.clock.t += 5
            self.assertFalse(self.v.desktop_session())
        self.assertEqual(len(self.scans), first, "no /proc scan while the same gamescope runs")

    def test_compositor_exit_is_seen_at_once(self):
        self.assertFalse(self.v.desktop_session())
        del self.comms[50]
        self.comms[60] = "kwin_wayland"
        self.clock.t += 1
        self.assertTrue(self.v.desktop_session(), "switch to Desktop Mode")
        self.comms.clear()
        self.comms[70] = "gamescope"
        self.clock.t += 1
        self.assertFalse(self.v.desktop_session(), "back to Game Mode")

    def test_pid_reused_by_another_program_is_not_trusted(self):
        self.assertFalse(self.v.desktop_session())
        self.comms[50] = "bash"
        self.assertTrue(self.v.desktop_session())

    def test_full_recheck_after_the_interval(self):
        self.assertFalse(self.v.desktop_session())
        self.comms[60] = "kwin_wayland"  # a desktop appeared next to the same gamescope
        self.clock.t += self.v.SESSION_RECHECK_S - 1
        self.assertFalse(self.v.desktop_session(), "still the kept answer")
        self.clock.t += 2
        self.assertTrue(self.v.desktop_session(), "seen at the periodic full check")

    def test_no_compositor_is_never_kept(self):
        self.comms.clear()
        self.assertTrue(self.v.desktop_session())
        n = len(self.scans)
        self.assertTrue(self.v.desktop_session())
        self.assertGreater(len(self.scans), n)


class SteamAccountMemoTest(unittest.TestCase):
    def setUp(self):
        self.v = load("vesktop_account_test", "vesktop.py")
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.home = Path(self.tmp.name)
        (self.home / ".steam").mkdir()
        self.reg = self.home / ".steam/registry.vdf"
        self.reg.write_text('"Registry" { "ActiveUser" "11" }', encoding="utf-8")
        for p in (mock.patch.object(self.v.host, "WINDOWS", False),
                  mock.patch.dict(os.environ, {"HOME": str(self.home), "USERPROFILE": str(self.home)}),
                  mock.patch.object(self.v.Path, "home", return_value=self.home)):
            p.start()
            self.addCleanup(p.stop)

    def test_files_are_parsed_again_only_when_they_change(self):
        with mock.patch.object(self.v, "_steam_account_id_uncached", wraps=self.v._steam_account_id_uncached) as parse:
            self.assertEqual(self.v.steam_account_id(), "11")
            self.assertEqual(self.v.steam_account_id(), "11")
            self.assertEqual(parse.call_count, 1)
            self.reg.write_text('"Registry" { "ActiveUser" "222" }', encoding="utf-8")
            os.utime(self.reg, ns=(1, 1))
            self.assertEqual(self.v.steam_account_id(), "222")
            self.assertEqual(parse.call_count, 2)


class PortalShimGameModeMemoTest(unittest.TestCase):
    def setUp(self):
        self.s = load("portal_shim_memo_test", "portal_shim.py")
        self.comms = {40: "gamescope"}
        self.scans = 0
        self.clock = Clock()

        def find(*names):
            self.scans += 1
            return next((p for p, c in self.comms.items() if c in names), None)
        for p in (mock.patch.object(self.s, "_proc_pid", side_effect=find),
                  mock.patch.object(self.s, "_comm_of", side_effect=lambda pid: self.comms.get(pid)),
                  mock.patch.object(self.s.time, "monotonic", self.clock)):
            p.start()
            self.addCleanup(p.stop)

    def test_kept_while_gamescope_lives_and_dropped_when_it_exits(self):
        self.assertTrue(self.s.in_game_mode())
        n = self.scans
        for _ in range(9):  # 27 s: inside the 30 s window
            self.clock.t += 3
            self.assertTrue(self.s.in_game_mode())
        self.assertEqual(self.scans, n)
        del self.comms[40]
        self.comms[41] = "kwin_wayland"
        self.assertFalse(self.s.in_game_mode())

    def test_desktop_first_and_periodic_recheck(self):
        self.comms[41] = "kwin_x11"
        self.assertFalse(self.s.in_game_mode(), "KWin wins over a nested gamescope")
        del self.comms[41]
        self.clock.t += self.s.MODE_RECHECK_S + 1
        self.assertTrue(self.s.in_game_mode())


if __name__ == "__main__":
    unittest.main()
