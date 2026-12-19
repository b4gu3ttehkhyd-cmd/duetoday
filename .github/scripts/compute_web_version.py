#!/usr/bin/env python3
"""
Compute and stamp the DueToday Web app version automatically during CI deploy.

Design principles:
- Web version (`v125`, `v126`, ...) is completely independent from Android APK
  version (`1.0.<run>`).
- Every web-affecting push automatically bumps the displayed Web version
  monotonically (no manual editing of `WEB_APP_VERSION` needed).
- Android-only pushes (no web-affecting files changed) preserve the live Web
  version unchanged so users do not get spurious Web update prompts.
- Combines live published `web-version.json` with deterministic git commit count
  since `web/web-version.json` was last updated as a monotonic offline fallback.
- Stamps `STAGE_DIR/web-version.json`, `STAGE_DIR/index.html` (`duetoday-web-version`
  meta tag), `STAGE_DIR/sw.js` (`CACHE_NAME`), and `STAGE_DIR/sitemap.xml` (`<lastmod>`).
"""

from __future__ import annotations

import datetime
import json
import os
import posixpath
import re
import subprocess
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Dict, Iterable, List, Optional, Tuple

ZERO_SHA = '0' * 40
DEFAULT_BASELINE_VERSION = 149
DEFAULT_CANONICAL_ORIGIN = 'https://duetodays.com'

WEB_AFFECTING_PREFIXES = (
    'web/',
    'cloudflare-worker/',
)

WEB_AFFECTING_EXACT_FILES = {
    'server.mjs',
    'package.json',
    'package-lock.json',
    'Dockerfile',
    'cloudbuild.yaml',
    '.github/workflows/build-apk.yml',
    '.github/scripts/compute_web_version.py',
}

# Git pathspecs matching web-affecting changes for deterministic commit counting
WEB_GIT_PATHSPECS = [
    'web',
    'cloudflare-worker',
    'server.mjs',
    'package.json',
    'package-lock.json',
    'Dockerfile',
    'cloudbuild.yaml',
    '.github/scripts/compute_web_version.py',
]


def normalize_repo_path(raw_path: str) -> str:
    cleaned = raw_path.strip().replace('\\', '/')
    while cleaned.startswith('./'):
        cleaned = cleaned[2:]
    return posixpath.normpath(cleaned) if cleaned else ''


def is_web_affecting_path(raw_path: str) -> bool:
    path = normalize_repo_path(raw_path)
    if not path or path == '.':
        return False
    if path in WEB_AFFECTING_EXACT_FILES:
        return True
    return any(path.startswith(prefix) for prefix in WEB_AFFECTING_PREFIXES)


def parse_version_number(raw: object) -> int:
    if isinstance(raw, int) and not isinstance(raw, bool):
        return raw if raw > 0 else 0
    text = str(raw or '').strip()
    m = re.match(r'^v?(\d+)$', text, re.IGNORECASE)
    return int(m.group(1)) if m else 0


def _run_git(args: List[str], cwd: Optional[str] = None) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ['git', *args],
        cwd=cwd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        check=False,
    )


def _commit_exists(sha: str, cwd: Optional[str] = None) -> bool:
    if not sha or sha == ZERO_SHA:
        return False
    return _run_git(['cat-file', '-e', f'{sha}^{{commit}}'], cwd=cwd).returncode == 0


def _diff_between(base_sha: str, head_sha: str, cwd: Optional[str] = None) -> Tuple[Optional[List[str]], Optional[str]]:
    if not _commit_exists(base_sha, cwd=cwd):
        return None, f'Base commit "{base_sha or "<empty>"}" unavailable'
    if not _commit_exists(head_sha, cwd=cwd):
        return None, f'Head commit "{head_sha or "<empty>"}" unavailable'
    anc = _run_git(['merge-base', '--is-ancestor', base_sha, head_sha], cwd=cwd)
    if anc.returncode != 0:
        return None, f'Base commit {base_sha[:7]} is not an ancestor of {head_sha[:7]}'
    diff = _run_git(['diff', '--name-only', '--no-renames', base_sha, head_sha], cwd=cwd)
    if diff.returncode != 0:
        return None, f'git diff failed: {diff.stderr.strip() or diff.returncode}'
    return [line.strip() for line in diff.stdout.splitlines() if line.strip()], None


def read_local_baseline(repo_root: str = '.') -> int:
    manifest_path = os.path.join(repo_root, 'web', 'web-version.json')
    try:
        with open(manifest_path, encoding='utf-8') as f:
            data = json.load(f)
        num = parse_version_number(data.get('versionNumber') or data.get('version'))
        if num > 0:
            return num
    except Exception:
        pass
    return DEFAULT_BASELINE_VERSION


def count_web_commits_since_baseline(head_sha: str = 'HEAD', cwd: Optional[str] = None) -> int:
    """Count commits after the last commit touching web/web-version.json that modified web files."""
    ref = head_sha if _commit_exists(head_sha, cwd=cwd) else 'HEAD'
    anchor_res = _run_git(['log', '-n', '1', '--format=%H', ref, '--', 'web/web-version.json'], cwd=cwd)
    anchor_sha = anchor_res.stdout.strip() if anchor_res.returncode == 0 else ''
    if not anchor_sha:
        return 0
    count_res = _run_git(
        ['rev-list', '--count', f'{anchor_sha}..{ref}', '--', *WEB_GIT_PATHSPECS],
        cwd=cwd,
    )
    if count_res.returncode != 0:
        return 0
    raw = count_res.stdout.strip()
    return int(raw) if raw.isdigit() else 0


def detect_web_changes(
    *,
    event_name: str,
    before_sha: str,
    after_sha: str,
    cwd: Optional[str] = None,
) -> Tuple[bool, List[str], str]:
    event = (event_name or '').strip().lower()

    if event == 'workflow_dispatch':
        parent = _run_git(['rev-parse', '--verify', 'HEAD~1'], cwd=cwd)
        head = _run_git(['rev-parse', '--verify', 'HEAD'], cwd=cwd)
        if parent.returncode == 0 and head.returncode == 0:
            files, err = _diff_between(parent.stdout.strip(), head.stdout.strip(), cwd=cwd)
            if err is None and files is not None:
                web_files = [normalize_repo_path(p) for p in files if is_web_affecting_path(p)]
                if web_files:
                    return True, web_files, f'Manual workflow_dispatch with web changes ({len(web_files)} files)'
                return False, [], 'Manual workflow_dispatch without web-affecting changes in HEAD'
        return True, [], 'Manual workflow_dispatch (unable to diff HEAD~1..HEAD; bumping web version safely)'

    if event != 'push':
        return True, [], f'Non-push event "{event or "unknown"}"; bumping web version safely'

    files, err = _diff_between((before_sha or '').strip(), (after_sha or '').strip(), cwd=cwd)
    if err is not None or files is None:
        return True, [], f'Web change detection uncertain ({err}); bumping web version safely'

    web_files = [normalize_repo_path(p) for p in files if is_web_affecting_path(p)]
    if web_files:
        preview = ', '.join(web_files[:5])
        more = f' (+{len(web_files) - 5} more)' if len(web_files) > 5 else ''
        return True, web_files, f'Web-affecting files changed ({len(web_files)}): {preview}{more}'

    return False, [], f'No web-affecting files changed ({len(files)} non-web file(s))'


def fetch_json_url(url: str, timeout: float = 8.0) -> Optional[Dict[str, object]]:
    req = urllib.request.Request(
        url,
        headers={
            'Accept': 'application/json',
            'Cache-Control': 'no-cache',
            'User-Agent': 'DueToday-CI-WebVersion/1.0 (+https://duetodays.com/)',
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            parsed = json.loads(resp.read().decode('utf-8'))
            if isinstance(parsed, dict):
                return parsed
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return None
    return None


def fetch_live_web_version(candidate_urls: Iterable[str]) -> Optional[Dict[str, object]]:
    best: Optional[Dict[str, object]] = None
    best_num = 0
    seen = set()
    for raw_url in candidate_urls:
        url = (raw_url or '').strip()
        if not url or url in seen:
            continue
        seen.add(url)
        data = fetch_json_url(url)
        if not data:
            continue
        num = parse_version_number(data.get('versionNumber') or data.get('version'))
        if num > best_num:
            best = data
            best_num = num
    return best


def build_candidate_live_urls(pages_base_url: str, repo_slug: str) -> List[str]:
    urls: List[str] = []
    if pages_base_url:
        urls.append(f'{pages_base_url.rstrip("/")}/web-version.json')
    if repo_slug and '/' in repo_slug:
        owner, repo = repo_slug.split('/', 1)
        if owner and repo:
            urls.append(f'https://{owner}.github.io/{repo}/web-version.json')
    urls.append(f'{DEFAULT_CANONICAL_ORIGIN}/web-version.json')
    return urls


@dataclass
class WebVersionDecision:
    version_number: int
    version: str
    web_changed: bool
    sw_cache_name: str
    commit_sha: str
    short_sha: str
    built_at_iso: str
    built_at_ms: int
    reason: str
    manifest: Dict[str, object]


def resolve_web_version(
    *,
    event_name: str,
    before_sha: str,
    after_sha: str,
    repo_root: str = '.',
    live_info: Optional[Dict[str, object]] = None,
    now_utc: Optional[datetime.datetime] = None,
) -> WebVersionDecision:
    now = now_utc or datetime.datetime.now(datetime.timezone.utc)
    built_at_ms = int(now.timestamp() * 1000)
    built_at_iso = now.replace(microsecond=0).isoformat().replace('+00:00', 'Z')

    commit_sha = (after_sha or '').strip()
    if not commit_sha:
        head_res = _run_git(['rev-parse', 'HEAD'], cwd=repo_root)
        commit_sha = head_res.stdout.strip() if head_res.returncode == 0 else ''
    short_sha = commit_sha[:7] if commit_sha else 'local'

    baseline_num = read_local_baseline(repo_root)
    commits_since = count_web_commits_since_baseline(commit_sha or 'HEAD', cwd=repo_root)
    git_computed_num = baseline_num + commits_since

    live_num = parse_version_number((live_info or {}).get('versionNumber') or (live_info or {}).get('version'))
    live_sha = str((live_info or {}).get('commitSha') or '').strip()

    web_changed, _web_files, change_reason = detect_web_changes(
        event_name=event_name,
        before_sha=before_sha,
        after_sha=commit_sha,
        cwd=repo_root,
    )

    if live_num > 0 and live_sha and commit_sha and live_sha == commit_sha:
        # Idempotent re-run of the exact same commit
        version_num = max(live_num, git_computed_num, baseline_num)
        effective_changed = False
        reason = f'Same commit {short_sha} already published as v{version_num}; keeping version unchanged'
    elif web_changed:
        if live_num > 0:
            version_num = max(live_num + 1, git_computed_num, baseline_num)
            reason = f'Bumped Web v{live_num} -> v{version_num} ({change_reason})'
        else:
            version_num = max(git_computed_num, baseline_num)
            reason = f'Initialized automated Web version v{version_num} ({change_reason})'
        effective_changed = True
    else:
        if live_num > 0:
            version_num = max(live_num, baseline_num)
            reason = f'Preserved Web v{version_num} unchanged ({change_reason})'
            # Preserve prior web commit/build metadata so clients do not think a new web release arrived
            preserved_sha = live_sha or commit_sha
            preserved_short = preserved_sha[:7] if preserved_sha else short_sha
            preserved_iso = str((live_info or {}).get('builtAtIso') or built_at_iso)
            preserved_ms_raw = (live_info or {}).get('builtAtMs')
            preserved_ms = int(preserved_ms_raw) if isinstance(preserved_ms_raw, int) and preserved_ms_raw > 0 else built_at_ms
            preserved_sw = str((live_info or {}).get('swCacheName') or f'duetoday-shell-v{version_num}-{preserved_short}')
            manifest: Dict[str, object] = {
                'version': f'v{version_num}',
                'versionNumber': version_num,
                'commitSha': preserved_sha,
                'shortSha': preserved_short,
                'builtAtIso': preserved_iso,
                'builtAtMs': preserved_ms,
                'swCacheName': preserved_sw,
                'webChanged': False,
            }
            return WebVersionDecision(
                version_number=version_num,
                version=f'v{version_num}',
                web_changed=False,
                sw_cache_name=preserved_sw,
                commit_sha=preserved_sha,
                short_sha=preserved_short,
                built_at_iso=preserved_iso,
                built_at_ms=preserved_ms,
                reason=reason,
                manifest=manifest,
            )
        version_num = max(git_computed_num, baseline_num)
        effective_changed = False
        reason = f'No live web-version.json found; initialized baseline Web v{version_num} ({change_reason})'

    version = f'v{version_num}'
    sw_cache_name = f'duetoday-shell-{version}-{short_sha}'
    manifest = {
        'version': version,
        'versionNumber': version_num,
        'commitSha': commit_sha,
        'shortSha': short_sha,
        'builtAtIso': built_at_iso,
        'builtAtMs': built_at_ms,
        'swCacheName': sw_cache_name,
        'webChanged': effective_changed,
    }
    return WebVersionDecision(
        version_number=version_num,
        version=version,
        web_changed=effective_changed,
        sw_cache_name=sw_cache_name,
        commit_sha=commit_sha,
        short_sha=short_sha,
        built_at_iso=built_at_iso,
        built_at_ms=built_at_ms,
        reason=reason,
        manifest=manifest,
    )


def stamp_stage_dir(stage_dir: str, decision: WebVersionDecision) -> None:
    os.makedirs(stage_dir, exist_ok=True)

    # 1. Write web-version.json
    manifest_path = os.path.join(stage_dir, 'web-version.json')
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(decision.manifest, f, indent=2)
        f.write('\n')

    # 2. Stamp <meta name="duetoday-web-version" content="v..." /> in index.html
    index_path = os.path.join(stage_dir, 'index.html')
    if os.path.isfile(index_path):
        html = open(index_path, encoding='utf-8').read()
        meta_re = re.compile(
            r'(<meta\s+name="duetoday-web-version"\s+content=")[^"]*("\s*/?>)',
            re.IGNORECASE,
        )
        if meta_re.search(html):
            html = meta_re.sub(rf'\g<1>{decision.version}\g<2>', html, count=1)
        else:
            html = html.replace(
                '</head>',
                f'  <meta name="duetoday-web-version" content="{decision.version}" />\n</head>',
                1,
            )
        with open(index_path, 'w', encoding='utf-8') as f:
            f.write(html)

    # 3. Stamp CACHE_NAME in sw.js so browsers always detect new web deploys & clear old caches
    sw_path = os.path.join(stage_dir, 'sw.js')
    if os.path.isfile(sw_path):
        sw_text = open(sw_path, encoding='utf-8').read()
        sw_re = re.compile(r"(const\s+CACHE_NAME\s*=\s*')[^']*(')")
        if sw_re.search(sw_text):
            sw_text = sw_re.sub(rf"\g<1>{decision.sw_cache_name}\g<2>", sw_text, count=1)
            with open(sw_path, 'w', encoding='utf-8') as f:
                f.write(sw_text)

    # 4. Refresh <lastmod> date in sitemap.xml when web changed
    sitemap_path = os.path.join(stage_dir, 'sitemap.xml')
    if decision.web_changed and os.path.isfile(sitemap_path):
        iso_date = decision.built_at_iso[:10]
        sitemap_text = open(sitemap_path, encoding='utf-8').read()
        updated = re.sub(r'<lastmod>[^<]+</lastmod>', f'<lastmod>{iso_date}</lastmod>', sitemap_text)
        with open(sitemap_path, 'w', encoding='utf-8') as f:
            f.write(updated)


def _write_github_output(decision: WebVersionDecision) -> None:
    out_path = os.environ.get('GITHUB_OUTPUT', '').strip()
    if not out_path:
        return
    safe_reason = decision.reason.replace('\r', ' ').replace('\n', ' ')
    with open(out_path, 'a', encoding='utf-8') as f:
        f.write(f'web_version={decision.version}\n')
        f.write(f'web_version_number={decision.version_number}\n')
        f.write(f'web_changed={"true" if decision.web_changed else "false"}\n')
        f.write(f'sw_cache_name={decision.sw_cache_name}\n')
        f.write(f'reason={safe_reason}\n')


def main() -> int:
    stage_dir = (os.environ.get('STAGE_DIR') or 'pages-dist').strip()
    event_name = os.environ.get('GITHUB_EVENT_NAME', '')
    before_sha = os.environ.get('BEFORE_SHA', '')
    after_sha = os.environ.get('AFTER_SHA', '') or os.environ.get('COMMIT_SHA', '')
    pages_base_url = os.environ.get('PAGES_BASE_URL', '')
    repo_slug = os.environ.get('GITHUB_REPOSITORY', '')
    skip_live_fetch = (os.environ.get('SKIP_LIVE_FETCH') or '').strip().lower() == 'true'

    live_info = None
    if not skip_live_fetch:
        live_info = fetch_live_web_version(build_candidate_live_urls(pages_base_url, repo_slug))

    decision = resolve_web_version(
        event_name=event_name,
        before_sha=before_sha,
        after_sha=after_sha,
        repo_root='.',
        live_info=live_info,
    )
    stamp_stage_dir(stage_dir, decision)
    _write_github_output(decision)

    print(f'web_version={decision.version}')
    print(f'web_version_number={decision.version_number}')
    print(f'web_changed={str(decision.web_changed).lower()}')
    print(f'sw_cache_name={decision.sw_cache_name}')
    print(f'reason={decision.reason}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
