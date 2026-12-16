#!/usr/bin/env python3
"""
Download and cryptographically verify the currently published Android release
(build-info.json + APK) from GitHub Pages so web-only deploys preserve the
last real Android release without rebuilding or prompting Android users.

If the live release cannot be fetched or fails size / ZIP-magic / SHA-256
verification, writes `preserved=false` to GITHUB_OUTPUT so the workflow safely
falls back to building a fresh Android APK.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

SAFE_APK_FILENAME_RE = re.compile(r'^DueToday(?:-[A-Za-z0-9._-]+)?\.apk$')
SHA256_HEX_RE = re.compile(r'^[0-9a-f]{64}$', re.IGNORECASE)
ZIP_MAGIC = b'PK\x03\x04'


def build_candidate_base_urls(pages_base_url: str, github_repository: str) -> List[str]:
    candidates: List[str] = []

    def add(url: str) -> None:
        cleaned = (url or '').strip().rstrip('/')
        if cleaned.startswith('https://') and cleaned not in candidates:
            candidates.append(cleaned)

    add(pages_base_url)

    repo = (github_repository or '').strip()
    if '/' in repo:
        owner, name = repo.split('/', 1)
        if owner and name:
            add(f'https://{owner.lower()}.github.io/{name}')

    return candidates


def validate_build_info(data: Any) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:
    if not isinstance(data, dict):
        return None, 'build-info.json root is not a JSON object'

    version_name = str(data.get('versionName') or '').strip()
    if not version_name:
        return None, 'missing versionName'

    commit_sha = str(data.get('commitSha') or '').strip()
    if not commit_sha:
        return None, 'missing commitSha'

    apk_filename = str(data.get('apkFilename') or 'DueToday.apk').strip()
    if not SAFE_APK_FILENAME_RE.match(apk_filename):
        return None, f'unsafe apkFilename "{apk_filename}"'

    size_bytes = data.get('sizeBytes')
    if not isinstance(size_bytes, int) or isinstance(size_bytes, bool) or size_bytes <= 0:
        return None, 'invalid sizeBytes'

    sha256_hex = str(data.get('sha256') or '').strip().lower()
    if not SHA256_HEX_RE.match(sha256_hex):
        return None, 'invalid sha256'

    built_at_ms = data.get('builtAtMs')
    if not isinstance(built_at_ms, int) or isinstance(built_at_ms, bool) or built_at_ms <= 0:
        return None, 'invalid builtAtMs'

    built_at_iso = str(data.get('builtAtIso') or '').strip()
    if not built_at_iso:
        return None, 'missing builtAtIso'

    normalized = dict(data)
    normalized['versionName'] = version_name
    version_code = data.get('versionCode')
    if isinstance(version_code, int) and not isinstance(version_code, bool) and version_code > 0:
        normalized['versionCode'] = version_code
    elif 'versionCode' in normalized:
        normalized.pop('versionCode', None)
    normalized['commitSha'] = commit_sha
    normalized['apkFilename'] = apk_filename
    normalized['apkUrl'] = f'./downloads/{apk_filename}'
    normalized['sizeBytes'] = size_bytes
    normalized['sha256'] = sha256_hex
    normalized['builtAtMs'] = built_at_ms
    normalized['builtAtIso'] = built_at_iso
    return normalized, None


def verify_apk_file(apk_path: str, expected_size: int, expected_sha256: str) -> Optional[str]:
    if not os.path.isfile(apk_path):
        return 'APK file does not exist'

    actual_size = os.path.getsize(apk_path)
    if actual_size != expected_size:
        return f'APK size mismatch (got {actual_size}, expected {expected_size})'

    h = hashlib.sha256()
    with open(apk_path, 'rb') as f:
        header = f.read(4)
        if header != ZIP_MAGIC:
            return 'APK file does not start with valid ZIP/APK magic bytes'
        h.update(header)
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)

    actual_sha = h.hexdigest().lower()
    if actual_sha != expected_sha256.lower():
        return f'APK SHA-256 mismatch (got {actual_sha[:12]}..., expected {expected_sha256[:12]}...)'
    return None


def _http_get_bytes(url: str, timeout: int = 20, max_attempts: int = 3) -> bytes:
    last_err: Optional[Exception] = None
    backoff = 2
    for attempt in range(1, max_attempts + 1):
        req = urllib.request.Request(
            url,
            headers={
                'User-Agent': 'DueToday-CI/1.0',
                'Cache-Control': 'no-cache',
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status != 200:
                    raise urllib.error.HTTPError(url, resp.status, 'Non-200 status', resp.headers, None)
                return resp.read()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code in (429, 500, 502, 503, 504) and attempt < max_attempts:
                time.sleep(backoff)
                backoff *= 2
                continue
            raise
        except Exception as err:
            last_err = err
            if attempt < max_attempts:
                time.sleep(backoff)
                backoff *= 2
                continue
            raise
    assert last_err is not None
    raise last_err


def _http_download_file(url: str, dest_path: str, timeout: int = 60, max_attempts: int = 3) -> None:
    backoff = 3
    for attempt in range(1, max_attempts + 1):
        req = urllib.request.Request(
            url,
            headers={
                'User-Agent': 'DueToday-CI/1.0',
                'Cache-Control': 'no-cache',
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status != 200:
                    raise urllib.error.HTTPError(url, resp.status, 'Non-200 status', resp.headers, None)
                with open(dest_path, 'wb') as out:
                    shutil.copyfileobj(resp, out, length=65536)
                return
        except urllib.error.HTTPError as err:
            if err.code in (429, 500, 502, 503, 504) and attempt < max_attempts:
                time.sleep(backoff)
                backoff *= 2
                continue
            raise
        except Exception:
            if attempt < max_attempts:
                time.sleep(backoff)
                backoff *= 2
                continue
            raise


def preserve_release_from_urls(
    base_urls: List[str],
    output_dir: str,
    *,
    fetch_bytes=_http_get_bytes,
    download_file=_http_download_file,
) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    os.makedirs(output_dir, exist_ok=True)
    errors: List[str] = []
    cache_bust = int(time.time() * 1000)

    for base in base_urls:
        info_url = f'{base}/downloads/build-info.json?t={cache_bust}'
        try:
            raw_json = fetch_bytes(info_url)
            parsed = json.loads(raw_json.decode('utf-8'))
        except Exception as err:
            errors.append(f'{info_url}: {err}')
            continue

        info, val_err = validate_build_info(parsed)
        if val_err or not info:
            errors.append(f'{info_url}: invalid metadata ({val_err})')
            continue

        apk_filename = info['apkFilename']
        apk_candidates = [f'{base}/downloads/{apk_filename}']
        if apk_filename != 'DueToday.apk':
            apk_candidates.append(f'{base}/downloads/DueToday.apk')

        tmp_apk = os.path.join(output_dir, '.candidate.apk')
        downloaded_ok = False
        for apk_url in apk_candidates:
            try:
                if os.path.exists(tmp_apk):
                    os.remove(tmp_apk)
                download_file(f'{apk_url}?t={cache_bust}', tmp_apk)
                verify_err = verify_apk_file(tmp_apk, info['sizeBytes'], info['sha256'])
                if verify_err:
                    errors.append(f'{apk_url}: {verify_err}')
                    continue
                downloaded_ok = True
                break
            except Exception as err:
                errors.append(f'{apk_url}: {err}')

        if not downloaded_ok:
            if os.path.exists(tmp_apk):
                os.remove(tmp_apk)
            continue

        # Verified! Stage exact preserved files.
        canonical_apk = os.path.join(output_dir, 'DueToday.apk')
        shutil.move(tmp_apk, canonical_apk)
        if apk_filename != 'DueToday.apk':
            shutil.copy2(canonical_apk, os.path.join(output_dir, apk_filename))

        info_dest = os.path.join(output_dir, 'build-info.json')
        with open(info_dest, 'w', encoding='utf-8') as f:
            json.dump(info, f, indent=2)

        return (
            True,
            f'Preserved existing Android release v{info["versionName"]} ({info["commitSha"][:7]}, '
            f'{info["sizeBytes"]} bytes, sha256={info["sha256"][:12]}...) from {base}',
            info,
        )

    summary = '; '.join(errors) if errors else 'no candidate GitHub Pages URLs configured'
    return False, f'Could not preserve existing Android release ({summary})', None


def _write_github_output(preserved: bool, message: str, info: Optional[Dict[str, Any]]) -> None:
    out_path = os.environ.get('GITHUB_OUTPUT', '').strip()
    if not out_path:
        return
    safe_msg = message.replace('\r', ' ').replace('\n', ' ')
    with open(out_path, 'a', encoding='utf-8') as f:
        f.write(f'preserved={"true" if preserved else "false"}\n')
        f.write(f'message={safe_msg}\n')
        if info:
            f.write(f'version_name={info["versionName"]}\n')
            f.write(f'commit_sha={info["commitSha"]}\n')
            f.write(f'apk_filename={info["apkFilename"]}\n')


def main() -> int:
    output_dir = os.environ.get('PRESERVED_OUTPUT_DIR', '/tmp/preserved-android-release').strip()
    pages_base_url = os.environ.get('PAGES_BASE_URL', '').strip()
    github_repository = os.environ.get('GITHUB_REPOSITORY', '').strip()

    candidates = build_candidate_base_urls(pages_base_url, github_repository)
    preserved, message, info = preserve_release_from_urls(candidates, output_dir)

    if preserved:
        print(f'::notice::{message}')
    else:
        print(f'::warning::{message}. Falling back to building a fresh Android APK.')

    _write_github_output(preserved, message, info)
    return 0


if __name__ == '__main__':
    sys.exit(main())
