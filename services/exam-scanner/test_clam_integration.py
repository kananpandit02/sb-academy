"""Real ClamAV engine with a deterministic harmless local test signature.
No external signature download or real student data is needed in CI.
"""
import io
import os
import unittest
from PIL import Image
import server

@unittest.skipUnless(os.environ.get("EXAM_CLAMD_CONFIG"), "requires isolated ClamAV daemon")
class ClamIntegration(unittest.TestCase):
    def test_real_engine_accepts_clean_image_and_rejects_signature(self):
        out = io.BytesIO()
        Image.new("RGB", (32,32), "white").save(out, format="PNG")
        data = out.getvalue()
        self.assertTrue(server.scan(data, "image/png"))
        # A custom signature identifies this harmless ASCII sentinel.
        self.assertFalse(server.scan(data + b"SBACADEMY-CI-TEST-SIGNATURE-ONLY", "image/png"))
