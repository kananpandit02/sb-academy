"""Run only against an explicitly configured institution-owned HTTPS staging scanner.
No real student data, no deployment, no credentials printed.
"""
import hashlib
import io
import json
import os
import urllib.request
from urllib.parse import urlsplit
from PIL import Image
url=os.environ["EXAM_CONTENT_SCAN_URL"]
token=os.environ["EXAM_CONTENT_SCAN_TOKEN"]
parts=urlsplit(url)
if parts.scheme!="https" or parts.username or parts.password or len(token)<32:
    raise SystemExit("HTTPS and a configured token required")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
opener=urllib.request.build_opener(NoRedirect())
for fmt,mime in [("PNG","image/png"),("JPEG","image/jpeg"),("PDF","application/pdf")]:
    out=io.BytesIO()
    Image.new("RGB",(32,32),"white").save(out,format=fmt)
    data=out.getvalue()
    digest=hashlib.sha256(data).hexdigest()
    request=urllib.request.Request(url,data=data,headers={"Authorization":"Bearer "+token,"Content-Type":mime,"X-Content-SHA256":digest},method="POST")
    with opener.open(request,timeout=8) as response:
        raw=response.read(2049)
    if len(raw)>2048:
        raise SystemExit("Oversized response")
    result=json.loads(raw)
    if result.get("clean") is not True or result.get("decoded") is not True or result.get("sha256")!=digest:
        raise SystemExit("Staging scanner contract failed")
    print(fmt+" passed")
