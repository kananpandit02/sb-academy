import hashlib
import http.client
import io
import json
import threading
import unittest
from unittest.mock import patch
from PIL import Image
import server

class ScannerTests(unittest.TestCase):
    def image(self, fmt):
        output = io.BytesIO()
        Image.new("RGB", (32, 32), "white").save(output, format=fmt)
        return output.getvalue()

    def test_real_image_decoding(self):
        with patch.object(server, "command", return_value=True):
            for fmt, mime in [("JPEG", "image/jpeg"), ("PNG", "image/png")]:
                self.assertTrue(server.scan(self.image(fmt), mime))
            self.assertFalse(server.scan(self.image("JPEG"), "image/png"))
            with self.assertRaises(Exception):
                server.scan(b"not an image", "image/png")

    def test_malware_rejection_stops_decoding(self):
        with patch.object(server, "command", return_value=False) as command:
            self.assertFalse(server.scan(self.image("PNG"), "image/png"))
            command.assert_called_once()

    def test_pdf_tool_failure(self):
        with patch.object(server, "command", side_effect=[True, False]) as command:
            self.assertFalse(server.scan(b"%PDF-invalid", "application/pdf"))
            self.assertEqual(command.call_count, 2)

    def test_real_pdf_decode(self):
        # Only the daemon is substituted; PDF checks and renderer run for real.
        real = server.command
        def runner(args, timeout=3):
            return True if args[0] == "clamdscan" else real(args, timeout)
        with patch.object(server, "command", side_effect=runner):
            self.assertTrue(server.scan(self.image("PDF"), "application/pdf"))
            self.assertFalse(server.scan(b"%PDF-invalid", "application/pdf"))

    def test_http_auth_digest_and_failure(self):
        token = "test-only-" + "x" * 32
        data = self.image("PNG")
        digest = hashlib.sha256(data).hexdigest()
        with patch.object(server, "TOKEN", token), patch.object(server, "scan", return_value=True) as scan:
            httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
            worker = threading.Thread(target=httpd.serve_forever, daemon=True)
            worker.start()
            def request(auth, sha, mime="image/png", body=data):
                conn = http.client.HTTPConnection("127.0.0.1", httpd.server_port, timeout=5)
                try:
                    conn.request("POST", "/scan", body, {"Authorization":auth,"Content-Type":mime,"X-Content-SHA256":sha})
                    response = conn.getresponse()
                    return response.status, json.loads(response.read())
                finally:
                    conn.close()
            try:
                self.assertEqual(request("wrong", digest)[0], 403)
                self.assertEqual(request("Bearer "+token, "wrong")[0], 400)
                self.assertEqual(request("Bearer "+token, digest, "text/plain")[0], 400)
                scan.assert_not_called()
                self.assertEqual(request("Bearer "+token, digest), (200, {"clean":True,"decoded":True,"sha256":digest}))
                scan.side_effect = RuntimeError("scanner offline")
                self.assertEqual(request("Bearer "+token, digest), (503, {"clean":False}))
            finally:
                httpd.shutdown()
                httpd.server_close()
                worker.join(timeout=5)

if __name__ == "__main__":
    unittest.main()
