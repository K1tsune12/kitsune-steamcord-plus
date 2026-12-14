"""Plus: the running game's Steam status as the Discord activity's second line."""
import asyncio
import json
import os
import tempfile
import types
import unittest
from unittest.mock import AsyncMock, Mock

from test_audio_overlay_regressions import methods


def plugin():
    p = methods({'set_rpc', 'set_rpc_status', '_rpc_status_push_soon', '_rpc_status_push',
                 'set_rpc_status_enabled', '_rpc_status_pref', '_rpc_cfg', '_rpc_cfg_save',
                 'set_rpc_device_enabled', '_rpc_device_pref', 'get_rpc_device_enabled',
                 '_rpc_pref', '_rpc_detect_pref', '_rpc_override_pref'},
                create_task=asyncio.ensure_future, _suspended_ms=lambda: 0)
    tmp = tempfile.TemporaryDirectory()
    p._tmp = tmp
    p._RPC_CFG = os.path.join(tmp.name, 'steamcord-rpc.json')
    p._rpc_game, p._rpc_since = None, None
    p._rpc_enabled = p._rpc_detect = p._rpc_override = p._rpc_status_enabled = None
    p._rpc_device_enabled = None
    p._rpc_status, p._rpc_status_sent_at, p._rpc_status_timer = '', None, None
    p._rpc_device = ''
    p._rpc_slept0 = p._rpc_paused_ms = 0
    p.RPC_STATUS_MIN_INTERVAL = 0.05
    p._rpc_rescan_arm = Mock()
    p.sent = []

    async def payload():
        out = {'game': p._rpc_game, 'status': p._rpc_status if p._rpc_game and p._rpc_status_pref() else ''}
        if p._rpc_device:
            out['device'] = p._rpc_device if p._rpc_game and p._rpc_device_pref() else ''
        return out
    p._rpc_payload = payload
    p.evt_handler = types.SimpleNamespace(send_client=AsyncMock(side_effect=lambda d: p.sent.append(d)))
    return p


class RpcStatusTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.p = plugin()
        self.addCleanup(self.p._tmp.cleanup)

    async def test_status_is_pushed_cleaned_and_spaced_out(self):
        await self.p.set_rpc('Forza Horizon 6')
        self.assertTrue(await self.p.set_rpc_status('  Exploring   Japan '))
        await asyncio.sleep(0.01)
        self.assertEqual(self.p.sent[-1], {'game': 'Forza Horizon 6', 'status': 'Exploring Japan'})
        count = len(self.p.sent)
        await self.p.set_rpc_status('In a race')
        await self.p.set_rpc_status('Festival')
        await asyncio.sleep(0.01)
        self.assertEqual(len(self.p.sent), count, 'a second change waits for the interval')
        await asyncio.sleep(0.08)
        self.assertEqual(len(self.p.sent), count + 1, 'one push carries the latest text')
        self.assertEqual(self.p.sent[-1]['status'], 'Festival')
        self.assertTrue(await self.p.set_rpc_status('Festival'))
        await asyncio.sleep(0.08)
        self.assertEqual(len(self.p.sent), count + 1, 'same text: nothing sent')

    async def test_new_game_drops_the_previous_status(self):
        await self.p.set_rpc('Forza Horizon 6')
        await self.p.set_rpc_status('Exploring Japan')
        await self.p.set_rpc('Portal 2')
        self.assertEqual(self.p._rpc_status, '')
        self.assertEqual(self.p.sent[-1], {'game': 'Portal 2', 'status': ''})

    async def test_no_game_or_switch_off_sends_nothing(self):
        await self.p.set_rpc_status('Exploring Japan')
        await asyncio.sleep(0.01)
        self.assertEqual(self.p.sent, [])
        self.assertFalse(await self.p.set_rpc_status(None))
        await self.p.set_rpc('Forza Horizon 6')
        self.assertTrue(await self.p.set_rpc_status_enabled(False))
        self.assertEqual(self.p.sent[-1]['status'], '')
        count = len(self.p.sent)
        await self.p.set_rpc_status('In a race')
        await asyncio.sleep(0.08)
        self.assertEqual(len(self.p.sent), count)
        self.assertFalse(await self.p.set_rpc_status_enabled('no'))

    async def test_switch_is_saved_with_the_other_rpc_settings(self):
        await self.p.set_rpc_status_enabled(False)
        with open(self.p._RPC_CFG, encoding='utf-8') as f:
            self.assertEqual(json.load(f), {'enabled': True, 'detect_launcher_games': True,
                                            'override': '', 'show_status': False, 'show_device': True})
        self.p._rpc_enabled = self.p._rpc_detect = self.p._rpc_override = self.p._rpc_status_enabled = None
        self.assertFalse(self.p._rpc_status_pref(), 'read back after a restart')

    async def test_device_line_is_pushed_and_has_its_own_switch(self):
        await self.p.set_rpc('Forza Horizon 6')
        self.assertTrue(await self.p.set_rpc_status('Exploring Japan', 'On Steam Deck'))
        await asyncio.sleep(0.01)
        self.assertEqual(self.p.sent[-1], {'game': 'Forza Horizon 6', 'status': 'Exploring Japan',
                                           'device': 'On Steam Deck'})
        self.assertTrue(await self.p.get_rpc_device_enabled())
        self.assertTrue(await self.p.set_rpc_device_enabled(False))
        self.assertEqual(self.p.sent[-1]['device'], '', 'switched off: the line goes at once')
        count = len(self.p.sent)
        await self.p.set_rpc_status('Exploring Japan', 'Sur Steam Deck')
        await asyncio.sleep(0.08)
        self.assertEqual(len(self.p.sent), count, 'a hidden line changing pushes nothing')
        self.assertFalse(await self.p.set_rpc_device_enabled('no'))
        self.assertFalse(await self.p.set_rpc_status('Exploring Japan', None))
        with open(self.p._RPC_CFG, encoding='utf-8') as f:
            self.assertFalse(json.load(f)['show_device'])
        self.p._rpc_device_enabled = None
        self.assertFalse(self.p._rpc_device_pref(), 'read back after a restart')

    async def test_status_alone_still_works(self):
        await self.p.set_rpc('Forza Horizon 6')
        self.assertTrue(await self.p.set_rpc_status('Exploring Japan'))
        self.assertEqual(self.p._rpc_device, '', 'older frontends send no device')

    async def test_discord_off_does_not_raise(self):
        self.p.evt_handler.send_client = AsyncMock(side_effect=Exception('discord_reconnecting'))
        self.p._rpc_game = 'Forza Horizon 6'
        await self.p._rpc_status_push()


if __name__ == '__main__':
    unittest.main()
