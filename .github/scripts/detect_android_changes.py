#!/usr/bin/env python3
"""
Determine whether a GitHub Actions run should rebuild the DueToday Android APK.

Design principles:
- Web-only changes (web/, server.mjs, Dockerfile/Cloud Run, cloudflare-worker/,
  docs/markdown, Firebase web/rules config) must NOT trigger an Android APK build,
  version bump, or Android update prompt.
- Android-affecting changes (app/, gradle/, Gradle build files, signing/keystores,
  .env/.env.example compiled via Secrets Gradle Plugin, Android CI workflow/scripts)
  MUST trigger an Android APK build.
- Fail-safe by default: if change detection is uncertain (missing base commit,
  initial push, force-push, git error, or an unrecognized file path outside the
  explicit non-Android allowlist), prefer building Android rather than risking
  skipping a real Android update.
- Manual workflow_dispatch runs default to forcing an Android build unless the
  caller explicitly selects build_android=auto.
"""

from __future__ import annotations

import os
import posixpath
import subprocess
import sys
from dataclasses import dataclass
from typing import Iterable, List, Optional, Tuple

ZERO_SHA = '0' * 40

# Explicit Android-affecting prefixes and files
ANDROID_PREFIXES = (
    'app/',
    'gradle/',
    '.github/scripts/',
)

ANDROID_EXACT_FILES = {
    'build.gradle',
    'build.gradle.kts',
    'settings.gradle',
    'settings.gradle.kts',
    'gradle.properties',
    'gradlew',
    'gradlew.bat',
    'debug.keystore',
    'debug.keystore.base64',
    '.env',
    '.env.example',
    '.github/workflows/build-apk.yml',
}

ANDROID_EXTENSIONS = (
    '.kt',
    '.kts',
    '.java',
    '.jks',
    '.keystore',
    '.pro',
    '.aidl',
)

# Explicit allowlist of paths verified to have ZERO effect on the Android APK build.
# Anything outside this list is treated conservatively as uncertain -> build Android.
NON_ANDROID_PREFIXES = (
    'web/',
    'cloudflare-worker/',
    'docs/',
)

NON_ANDROID_EXACT_FILES = {
    'server.mjs',
    'package.json',
    'package-lock.json',
    'Dockerfile',
    '.dockerignore',
    '.gcloudignore',
    'cloudbuild.yaml',
    '.gitignore',
    '.editorconfig',
    'firebase.json',
    'firestore.rules',
    'firestore.test.js',
    'firebase-blueprint.json',
    'firebase-applet-config.json',
    'metadata.json',
    'LICENSE',
    'LICENSE.txt',
    'LICENSE.md',
}

NON_ANDROID_DOC_EXTENSIONS = (
    '.md',
    '.mdx',
    '.txt',
)


def normalize_repo_path(raw_path: str) -> str:
    cleaned = raw_path.strip().replace('\\', '/')
    while cleaned.startswith('./'):
        cleaned = cleaned[2:]
    return posixpath.normpath(cleaned) if cleaned else ''


def classify_path(raw_path: str) -> str:
    """Return 'android', 'non-android', or 'uncertain' for a repository path."""
    path = normalize_repo_path(raw_path)
    if not path or path == '.':
        return 'uncertain'

    lower = path.lower()

    # 0. Web-only helper scripts under .github/scripts/ that never affect Android APKs
    if path == '.github/scripts/compute_web_version.py':
        return 'non-android'

    # 1. Explicit Android paths always win
    if path in ANDROID_EXACT_FILES or any(path.startswith(p) for p in ANDROID_PREFIXES):
        return 'android'
    if any(lower.endswith(ext) for ext in ANDROID_EXTENSIONS):
        return 'android'

    # 2. Explicit non-Android-only paths (web app, Cloud Run server, worker, docs)
    if path in NON_ANDROID_EXACT_FILES or any(path.startswith(p) for p in NON_ANDROID_PREFIXES):
        return 'non-android'
    # Top-level markdown/text documentation files (e.g. README.md, CHANGELOG.md)
    if '/' not in path and any(lower.endswith(ext) for ext in NON_ANDROID_DOC_EXTENSIONS):
        return 'non-android'

    # 3. Any unrecognized path fails safe to uncertain -> build Android
    return 'uncertain'


@dataclass
class DetectionResult:
    should_build_android: bool
    reason: str
    android_files: List[str]
    uncertain_files: List[str]
    non_android_files: List[str]


def evaluate_changed_files(changed_files: Iterable[str]) -> DetectionResult:
    android_files: List[str] = []
    uncertain_files: List[str] = []
    non_android_files: List[str] = []

    for raw in changed_files:
        path = normalize_repo_path(raw)
        if not path or path == '.':
            continue
        kind = classify_path(path)
        if kind == 'android':
            android_files.append(path)
        elif kind == 'non-android':
            non_android_files.append(path)
        else:
            uncertain_files.append(path)

    if android_files:
        preview = ', '.join(android_files[:5])
        more = f' (+{len(android_files) - 5} more)' if len(android_files) > 5 else ''
        return DetectionResult(
            should_build_android=True,
            reason=f'Android-affecting files changed ({len(android_files)}): {preview}{more}',
            android_files=android_files,
            uncertain_files=uncertain_files,
            non_android_files=non_android_files,
        )

    if uncertain_files:
        preview = ', '.join(uncertain_files[:5])
        more = f' (+{len(uncertain_files) - 5} more)' if len(uncertain_files) > 5 else ''
        return DetectionResult(
            should_build_android=True,
            reason=f'Unrecognized files changed; failing safe to Android build ({len(uncertain_files)}): {preview}{more}',
            android_files=android_files,
            uncertain_files=uncertain_files,
            non_android_files=non_android_files,
        )

    if not non_android_files:
        return DetectionResult(
            should_build_android=False,
            reason='No file changes detected in commit range; skipping Android build',
            android_files=[],
            uncertain_files=[],
            non_android_files=[],
        )

    preview = ', '.join(non_android_files[:5])
    more = f' (+{len(non_android_files) - 5} more)' if len(non_android_files) > 5 else ''
    return DetectionResult(
        should_build_android=False,
        reason=f'Only non-Android/web files changed ({len(non_android_files)}): {preview}{more}',
        android_files=[],
        uncertain_files=[],
        non_android_files=non_android_files,
    )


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
    res = _run_git(['cat-file', '-e', f'{sha}^{{commit}}'], cwd=cwd)
    return res.returncode == 0


def _diff_between(base_sha: str, head_sha: str, cwd: Optional[str] = None) -> Tuple[Optional[List[str]], Optional[str]]:
    if not _commit_exists(base_sha, cwd=cwd):
        return None, f'Base commit "{base_sha or "<empty>"}" is unavailable in local git history'
    if not _commit_exists(head_sha, cwd=cwd):
        return None, f'Head commit "{head_sha or "<empty>"}" is unavailable in local git history'

    anc = _run_git(['merge-base', '--is-ancestor', base_sha, head_sha], cwd=cwd)
    if anc.returncode != 0:
        return None, f'Base commit {base_sha[:7]} is not an ancestor of {head_sha[:7]} (force-push or rewritten history)'

    diff = _run_git(['diff', '--name-only', '--no-renames', base_sha, head_sha], cwd=cwd)
    if diff.returncode != 0:
        return None, f'git diff failed: {diff.stderr.strip() or diff.returncode}'

    files = [line.strip() for line in diff.stdout.splitlines() if line.strip()]
    return files, None


def decide_android_build(
    *,
    event_name: str,
    before_sha: str,
    after_sha: str,
    dispatch_mode: str = 'force',
    cwd: Optional[str] = None,
) -> DetectionResult:
    event = (event_name or '').strip().lower()
    mode = (dispatch_mode or 'force').strip().lower()

    if event == 'workflow_dispatch':
        if mode == 'skip':
            return DetectionResult(
                should_build_android=False,
                reason='Manual workflow_dispatch with build_android=skip (web-only deploy; preserving existing Android release)',
                android_files=[],
                uncertain_files=[],
                non_android_files=[],
            )
        if mode != 'auto':
            return DetectionResult(
                should_build_android=True,
                reason=f'Manual workflow_dispatch with build_android={mode or "force"} (forcing Android build)',
                android_files=[],
                uncertain_files=[],
                non_android_files=[],
            )
        # Auto mode on manual dispatch: compare HEAD~1..HEAD when available
        parent = _run_git(['rev-parse', '--verify', 'HEAD~1'], cwd=cwd)
        head = _run_git(['rev-parse', '--verify', 'HEAD'], cwd=cwd)
        if parent.returncode != 0 or head.returncode != 0:
            return DetectionResult(
                should_build_android=True,
                reason='Manual workflow_dispatch (auto) could not resolve HEAD~1..HEAD; failing safe to Android build',
                android_files=[],
                uncertain_files=[],
                non_android_files=[],
            )
        files, err = _diff_between(parent.stdout.strip(), head.stdout.strip(), cwd=cwd)
        if err is not None or files is None:
            return DetectionResult(
                should_build_android=True,
                reason=f'Manual workflow_dispatch (auto) diff uncertain ({err}); failing safe to Android build',
                android_files=[],
                uncertain_files=[],
                non_android_files=[],
            )
        result = evaluate_changed_files(files)
        result.reason = f'Manual workflow_dispatch (auto): {result.reason}'
        return result

    if event != 'push':
        return DetectionResult(
            should_build_android=True,
            reason=f'Event "{event or "unknown"}" is not a standard push; failing safe to Android build',
            android_files=[],
            uncertain_files=[],
            non_android_files=[],
        )

    files, err = _diff_between((before_sha or '').strip(), (after_sha or '').strip(), cwd=cwd)
    if err is not None or files is None:
        return DetectionResult(
            should_build_android=True,
            reason=f'Change detection uncertain ({err}); failing safe to Android build',
            android_files=[],
            uncertain_files=[],
            non_android_files=[],
        )

    return evaluate_changed_files(files)


def _write_github_output(result: DetectionResult) -> None:
    out_path = os.environ.get('GITHUB_OUTPUT', '').strip()
    if not out_path:
        return
    safe_reason = result.reason.replace('\r', ' ').replace('\n', ' ')
    with open(out_path, 'a', encoding='utf-8') as f:
        f.write(f'should_build_android={"true" if result.should_build_android else "false"}\n')
        f.write(f'reason={safe_reason}\n')
        f.write(f'android_file_count={len(result.android_files)}\n')
        f.write(f'non_android_file_count={len(result.non_android_files)}\n')
        f.write(f'uncertain_file_count={len(result.uncertain_files)}\n')


def main() -> int:
    result = decide_android_build(
        event_name=os.environ.get('GITHUB_EVENT_NAME', ''),
        before_sha=os.environ.get('BEFORE_SHA', ''),
        after_sha=os.environ.get('AFTER_SHA', ''),
        dispatch_mode=os.environ.get('DISPATCH_BUILD_ANDROID', 'force'),
    )
    print(f'should_build_android={str(result.should_build_android).lower()}')
    print(f'reason={result.reason}')
    if result.android_files:
        print('android_files=' + ', '.join(result.android_files[:15]))
    if result.uncertain_files:
        print('uncertain_files=' + ', '.join(result.uncertain_files[:15]))
    if result.non_android_files:
        print('non_android_files=' + ', '.join(result.non_android_files[:15]))
    _write_github_output(result)
    return 0


if __name__ == '__main__':
    sys.exit(main())
