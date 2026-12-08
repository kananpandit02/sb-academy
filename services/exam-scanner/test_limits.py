import unittest
from unittest.mock import patch
import server

class LimitsTests(unittest.TestCase):
    def test_invalid_direct_input_never_invokes_parser(self):
        with patch.object(server, "command") as command:
            self.assertFalse(server.scan(b"x", "image/png"))
            self.assertFalse(server.scan(b"x" * (server.LIMIT + 1), "image/png"))
            self.assertFalse(server.scan(b"x" * 20, "text/plain"))
            command.assert_not_called()
