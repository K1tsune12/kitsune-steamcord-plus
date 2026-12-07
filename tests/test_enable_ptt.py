import ast
import pathlib
import unittest
from unittest.mock import AsyncMock

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'main.py'


class EnablePtt(unittest.IsolatedAsyncioTestCase):
    def make_plugin(self, send):
        tree = ast.parse(SOURCE.read_text(encoding='utf-8'))
        original = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Plugin')
        method = next(n for n in original.body if getattr(n, 'name', None) == 'enable_ptt')
        node = ast.ClassDef(name='Plugin', bases=[], keywords=[], body=[method], decorator_list=[])
        module = ast.fix_missing_locations(ast.Module(body=[node], type_ignores=[]))
        namespace = {}
        exec(compile(module, str(SOURCE), 'exec'), namespace)
        plugin = namespace['Plugin']
        plugin.evt_handler = type('Events', (), {'send_client': send})()
        return plugin

    async def test_sends_mode_to_client(self):
        send = AsyncMock()
        p = self.make_plugin(send)
        self.assertTrue(await p.enable_ptt(True))
        send.assert_awaited_once_with({'type': '$setptt', 'enabled': True})

    async def test_missing_client_is_not_an_error(self):
        p = self.make_plugin(AsyncMock(side_effect=Exception('discord_reconnecting')))
        self.assertFalse(await p.enable_ptt(False))

    async def test_other_failures_still_raise(self):
        p = self.make_plugin(AsyncMock(side_effect=RuntimeError('boom')))
        with self.assertRaisesRegex(RuntimeError, 'boom'):
            await p.enable_ptt(True)


if __name__ == '__main__':
    unittest.main()
