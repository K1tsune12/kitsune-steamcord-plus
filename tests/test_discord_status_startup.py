import ast
import pathlib
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

SOURCE = pathlib.Path(__file__).resolve().parents[1] / 'main.py'


class DiscordStatusAtStartup(unittest.IsolatedAsyncioTestCase):
    def make_plugin(self, request):
        tree = ast.parse(SOURCE.read_text(encoding='utf-8'))
        original = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Plugin')
        method = next(n for n in original.body if getattr(n, 'name', None) == 'get_discord_status')
        node = ast.ClassDef(name='Plugin', bases=[], keywords=[], body=[method], decorator_list=[])
        module = ast.fix_missing_locations(ast.Module(body=[node], type_ignores=[]))
        namespace = {}
        exec(compile(module, str(SOURCE), 'exec'), namespace)
        plugin = namespace['Plugin']
        plugin.evt_handler = SimpleNamespace(api=SimpleNamespace(_store_access_request=request))
        return plugin

    async def test_returns_the_status(self):
        p = self.make_plugin(AsyncMock(return_value={'status': 'idle'}))
        self.assertEqual(await p.get_discord_status(), {'status': 'idle'})

    async def test_discord_not_up_yet_is_not_an_error(self):
        p = self.make_plugin(AsyncMock(side_effect=Exception('discord_reconnecting')))
        self.assertIsNone(await p.get_discord_status())

    async def test_other_failures_still_raise(self):
        p = self.make_plugin(AsyncMock(side_effect=RuntimeError('boom')))
        with self.assertRaisesRegex(RuntimeError, 'boom'):
            await p.get_discord_status()


if __name__ == '__main__':
    unittest.main()
