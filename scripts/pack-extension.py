#!/usr/bin/env python3
"""Packs extension/ into public/downloads/zerlay-focus-shield.zip (deterministic: fixed file order and dates)."""
import os, zipfile
root = os.path.join(os.path.dirname(__file__), "..")
src = os.path.join(root, "extension")
out = os.path.join(root, "public", "downloads", "zerlay-focus-shield.zip")
os.makedirs(os.path.dirname(out), exist_ok=True)
files = sorted(os.path.relpath(os.path.join(d, f), src) for d, _, fs in os.walk(src) for f in fs if not f.startswith("."))
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in files:
        info = zipfile.ZipInfo(f"zerlay-focus-shield/{f}", date_time=(2026, 1, 1, 0, 0, 0))
        info.external_attr = 0o644 << 16
        z.writestr(info, open(os.path.join(src, f), "rb").read(), zipfile.ZIP_DEFLATED)
print(out, len(files), "files")
