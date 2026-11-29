"""把 GitHub 上 main 的最新内容同步到本地（git 走不通时用）。

    python tools/pull_updates.py [--dry-run] [--branch main]

只改动 git 跟踪的文件：新增、修改会下载，远端删掉的本地也会删。
未跟踪的东西（.token、tools/recon 的权重）一律不碰。
"""
import argparse
import base64
import hashlib
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish_github as P

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = '/repos/Q-get/windmill-park'


def git_blob_sha(data):
    """和 git 一样的对象哈希：sha1('blob <len>\\0' + content)。"""
    h = hashlib.sha1()
    h.update(b'blob %d\0' % len(data))
    h.update(data)
    return h.hexdigest()


def local_tracked():
    out = subprocess.check_output(
        ['git', '-c', 'core.quotepath=false', 'ls-files', '-z'], cwd=ROOT)
    return [p for p in out.decode('utf-8').split('\0') if p.strip()]


def remote_tree(tok, branch):
    t = P.call('GET', '%s/git/trees/%s?recursive=1' % (REPO, branch), tok)
    return {x['path']: x['sha'] for x in t['tree'] if x['type'] == 'blob'}


def fetch_blob(tok, sha):
    b = P.call('GET', '%s/git/blobs/%s' % (REPO, sha), tok)
    return base64.b64decode(b['content'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--branch', default='main')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    tok = P.token()
    remote = remote_tree(tok, args.branch)
    tracked = local_tracked()
    print('远端文件 %d 个，本地跟踪 %d 个' % (len(remote), len(tracked)))

    added, modified, same = [], [], []
    for path, sha in sorted(remote.items()):
        full = os.path.join(ROOT, path.replace('/', os.sep))
        if not os.path.exists(full):
            added.append(path)
            continue
        with open(full, 'rb') as f:
            data = f.read()
        (same if git_blob_sha(data) == sha else modified).append(path)

    deleted = [p for p in tracked if p.replace(os.sep, '/') not in remote]

    print('\n新增 %d / 修改 %d / 删除 %d / 未变 %d' % (
        len(added), len(modified), len(deleted), len(same)))
    for p in added:
        print('  + ' + p)
    for p in modified:
        print('  ~ ' + p)
    for p in deleted:
        print('  - ' + p)

    if args.dry_run:
        print('\n--dry-run，没有写任何文件')
        return
    if not (added or modified or deleted):
        print('\n已经是最新的')
        return

    for path in added + modified:
        data = fetch_blob(tok, remote[path])
        full = os.path.join(ROOT, path.replace('/', os.sep))
        os.makedirs(os.path.dirname(full) or ROOT, exist_ok=True)
        with open(full, 'wb') as f:
            f.write(data)
        print('已写入', path, '(%d 字节)' % len(data))

    for path in deleted:
        full = os.path.join(ROOT, path.replace('/', os.sep))
        if os.path.exists(full):
            os.remove(full)
            print('已删除', path)

    print('\n完成。本地文件和远端 %s 一致。' % args.branch)


if __name__ == '__main__':
    main()
