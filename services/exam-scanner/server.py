"""Private scanner adapter. Run behind institution-managed HTTPS.
No student documents are persisted after a request. Fail closed on tool errors.
"""
import hashlib
import hmac
import json
import os
import subprocess
import tempfile
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore

LIMIT = 2097152
PDF_METADATA_LIMIT = 4 * 1024 * 1024
TOKEN = os.environ.get("EXAM_CONTENT_SCAN_TOKEN", "")
SLOTS = BoundedSemaphore(2)
CONNECTIONS = BoundedSemaphore(8)
FORMATS = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}

# Handwritten PDFs are static documents. Reject annotations, actions, forms,
# embedded media/files, and streams that refer to an external file.
PDF_INTERACTIVE_KEYS = {
    "/AA", "/AcroForm", "/AF", "/Annots", "/EF", "/EmbeddedFiles",
    "/JavaScript", "/JS", "/OpenAction", "/RichMediaContent", "/XFA",
}

def command(args, timeout=3, stdout=subprocess.DEVNULL):
    return subprocess.run(args, stdin=subprocess.DEVNULL, stdout=stdout,
                          stderr=subprocess.DEVNULL, timeout=timeout, check=False).returncode == 0

def passive_pdf(path):
    # Spool metadata to the service's size-limited temporary filesystem.
    with tempfile.TemporaryFile(dir=path.parent) as metadata:
        if not command([
            "qpdf", "--json=2", "--json-key=encrypt", "--json-key=qpdf",
            "--json-stream-data=none", str(path),
        ], stdout=metadata):
            return False
        if metadata.tell() > PDF_METADATA_LIMIT:
            return False
        metadata.seek(0)
        document = json.load(metadata)

    if document["encrypt"]["encrypted"] is not False:
        return False
    header, objects = document["qpdf"]
    if header["jsonversion"] != 2 or "trailer" not in objects:
        return False

    remaining = [objects]
    while remaining:
        item = remaining.pop()
        if isinstance(item, dict):
            if PDF_INTERACTIVE_KEYS.intersection(item):
                return False
            stream = item.get("stream")
            if isinstance(stream, dict) and "/F" in stream.get("dict", {}):
                return False
            remaining.extend(item.values())
        elif isinstance(item, list):
            remaining.extend(item)
    return True

def scan(data, mime):
    if mime not in FORMATS or not 12 <= len(data) <= LIMIT:
        return False
    # This process must run in a network-isolated, resource-limited container.
    with tempfile.TemporaryDirectory(prefix="exam-") as directory:
        path = Path(directory) / ("answer." + FORMATS[mime])
        path.write_bytes(data)
        clam = ["clamdscan", "--fdpass", "--no-summary"]
        config = os.environ.get("EXAM_CLAMD_CONFIG")
        if config:
            clam.extend(["--config-file", config])
        if not command(clam + [str(path)]):
            return False
        if mime == "application/pdf":
            # Validate structure and policy before rendering in the sandbox.
            if not command(["qpdf", "--check", str(path)]) or not passive_pdf(path):
                return False
            return command(["mutool", "draw", "-F", "png", "-r", "36", "-w", "1500", "-h", "1500", "-o", os.devnull, str(path)])
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = 16_000_000
        with Image.open(path) as image:
            if image.format != {"image/jpeg":"JPEG","image/png":"PNG"}[mime]:
                return False
            if image.width > 5000 or image.height > 5000 or image.width * image.height > 16_000_000:
                return False
            image.verify()
        with Image.open(path) as image:
            image.load()
        return True

class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(4)

    def log_message(self, *args):
        pass

    def respond(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != "/scan" or len(TOKEN) < 32 or not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + TOKEN):
            self.respond(403, {"clean": False})
            return
        if not SLOTS.acquire(blocking=False):
            self.respond(503, {"clean": False})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            mime = self.headers.get("Content-Type", "")
            if not 12 <= size <= LIMIT or mime not in FORMATS or self.headers.get("Transfer-Encoding"):
                self.respond(400, {"clean": False})
                return
            deadline = time.monotonic() + 4
            chunks = bytearray()
            while len(chunks) < size:
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise TimeoutError("request body deadline")
                self.connection.settimeout(remaining)
                chunk = self.rfile.read1(min(65536, size - len(chunks)))
                if not chunk:
                    break
                chunks.extend(chunk)
            data = bytes(chunks)
            digest = hashlib.sha256(data).hexdigest()
            if len(data) != size or not hmac.compare_digest(digest, self.headers.get("X-Content-SHA256", "")):
                self.respond(400, {"clean": False})
                return
            clean = scan(data, mime)
            self.respond(200, {"clean": clean, "decoded": clean, "sha256": digest})
        except Exception:
            self.respond(503, {"clean": False})
        finally:
            SLOTS.release()

class LimitedServer(ThreadingHTTPServer):
    def process_request(self, request, client_address):
        if not CONNECTIONS.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            CONNECTIONS.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            CONNECTIONS.release()

if __name__ == "__main__":
    if len(TOKEN) < 32:
        raise SystemExit("Scanner token is required")
    LimitedServer(("127.0.0.1", 8080), Handler).serve_forever()
