"""把仓库发布到 GitHub，并邀请协作者。

为什么不用 git push：这台机器的 git 走 HTTPS 会被环境重置（schannel/openssl 都失败），
而 Python 的 HTTPS 是通的，所以直接走 GitHub REST API（Git Data API），
提交、树、blob 都按官方接口构造，历史是真实的一条 commit。

用法：
    python tools/publish_github.py --repo windmill-park --private --friends alice,bob
    python tools/publish_github.py --repo windmill-park --public

token 来源（按顺序）：
    1. 环境变量 GITHUB_TOKEN
    2. 仓库根目录的 .token 文件（一行，建议用完删掉）
"""
import argparse
import base64
import json
import os
import subprocess
import time
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://api.github.com'


def token():
    t = os.environ.get('GITHUB_TOKEN', '').strip()
    if t:
        return t
    p = os.path.join(ROOT, '.token')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            return f.read().strip()
    sys.exit('缺少 token：请设置 GITHUB_TOKEN，或把 token 写进 .token 文件')


def call(method, path, tok, body=None, ok=(200, 201, 204), tries=6):
    url = path if path.startswith('http') else API + path
    data = json.dumps(body).encode() if body is not None else None
    last = ''
    for attempt in range(tries):
        req = urllib.request.Request(url, data=data, method=method)
        req.add_header('Authorization', 'Bearer ' + tok)
        req.add_header('Accept', 'application/vnd.github+json')
        req.add_header('X-GitHub-Api-Version', '2022-11-28')
        req.add_header('User-Agent', 'dsh-publish')
        if data:
            req.add_header('Content-Type', 'application/json')
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                raw = r.read()
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            detail = e.read().decode('utf-8', 'ignore')[:300]
            if e.code in ok:
                return {}
            last = 'HTTP %s %s %s\n%s' % (e.code, method, path, detail)
            # 401/429/5xx 都重试：这台机器的 TLS 中间层偶尔会把响应弄坏
            if e.code in (401, 429, 500, 502, 503, 504) and attempt < tries - 1:
                time.sleep(3 * (attempt + 1))
                continue
            raise SystemExit(last)
        except Exception as e:  # 网络层
            last = '%s %s %s -> %s' % (method, path, type(e).__name__, e)
            if attempt < tries - 1:
                time.sleep(3 * (attempt + 1))
                continue
            raise SystemExit(last)
    raise SystemExit(last)


def tracked_files():
    """用 git 的文件清单，天然尊重 .gitignore。-z 避免中文路径被转义。"""
    out = subprocess.check_output(
        ['git', '-c', 'core.quotepath=false', 'ls-files', '-z'], cwd=ROOT)
    return [p for p in out.decode('utf-8').split('\0') if p.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='windmill-park')
    ap.add_argument('--desc', default='风车乐园 · 宠物纪念站：静态站 + 手写 WebGL + 照片重建')
    ap.add_argument('--private', action='store_true')
    ap.add_argument('--friends', default='', help='GitHub 用户名，逗号分隔')
    ap.add_argument('--branch', default='main')
    ap.add_argument('--message', default='风车乐园：宠物纪念站（静态站 + 手写 WebGL + 照片重建）')
    args = ap.parse_args()

    tok = token()
    me = call('GET', '/user', tok)
    owner = me['login']
    print('账号:', owner)

    # 1. 建仓库（已存在就复用）
    repo_path = '/repos/%s/%s' % (owner, args.repo)
    try:
        repo = call('GET', repo_path, tok)
        print('仓库已存在:', repo['html_url'])
    except SystemExit:
        repo = call('POST', '/user/repos', tok, {
            'name': args.repo,
            'description': args.desc,
            'private': bool(args.private),
            'has_issues': True,
            'has_wiki': False,
            'auto_init': False,
        })
        print('已创建:', repo['html_url'])

    # 2. 空仓库建不了 blob，先用 contents API 落一个初始提交
    try:
        ref = call('GET', '%s/git/ref/heads/%s' % (repo_path, args.branch), tok)
        parent = ref['object']['sha']
        print('已有提交:', parent[:8])
    except SystemExit:
        print('空仓库，先建初始提交…')
        with open(os.path.join(ROOT, 'README.md'), 'rb') as f:
            readme = base64.b64encode(f.read()).decode()
        init = call('PUT', '%s/contents/README.md' % repo_path, tok, {
            'message': 'init', 'content': readme, 'branch': args.branch})
        parent = init['commit']['sha']
        print('初始提交:', parent[:8])

    # 3. 生成 tree：小文本直接内联（省请求），二进制走 blob
    files = tracked_files()
    print('文件数:', len(files))
    tree, failed = [], []
    for i, rel in enumerate(files, 1):
        full = os.path.join(ROOT, rel)
        with open(full, 'rb') as f:
            raw = f.read()
        path = rel.replace(os.sep, '/')
        entry = None
        if len(raw) < 200 * 1024:
            try:
                text = raw.decode('utf-8')
                entry = {'path': path, 'mode': '100644', 'type': 'blob', 'content': text}
            except UnicodeDecodeError:
                entry = None
        if entry is None:
            try:
                blob = call('POST', '%s/git/blobs' % repo_path, tok,
                            {'content': base64.b64encode(raw).decode(), 'encoding': 'base64'})
                entry = {'path': path, 'mode': '100644', 'type': 'blob', 'sha': blob['sha']}
                time.sleep(1.0)
            except SystemExit as e:
                print('  跳过 %s（%s）' % (rel, str(e).splitlines()[0]))
                failed.append(rel)
                continue
        tree.append(entry)
        if i % 10 == 0 or i == len(files):
            print('  已处理 %d/%d' % (i, len(files)))
    if failed:
        print('未上传:', ', '.join(failed))

    # 4. 树 → 提交 → 更新分支
    t = call('POST', '%s/git/trees' % repo_path, tok, {'tree': tree})
    c = call('POST', '%s/git/commits' % repo_path, tok,
             {'message': args.message, 'tree': t['sha'], 'parents': [parent]})
    try:
        call('POST', '%s/git/refs' % repo_path, tok,
             {'ref': 'refs/heads/%s' % args.branch, 'sha': c['sha']})
        print('已创建分支', args.branch)
    except SystemExit:
        call('PATCH', '%s/git/refs/heads/%s' % (repo_path, args.branch), tok,
             {'sha': c['sha'], 'force': True})
        print('已更新分支', args.branch)

    try:
        call('PATCH', repo_path, tok, {'default_branch': args.branch})
    except SystemExit:
        pass

    # 4. 邀请协作者
    for name in [x.strip() for x in args.friends.split(',') if x.strip()]:
        try:
            call('PUT', '%s/collaborators/%s' % (repo_path, name), tok,
                 {'permission': 'push'})
            print('已邀请协作者:', name)
        except SystemExit as e:
            print('邀请失败:', name, e)

    print('\n完成 →', repo['html_url'])
    print('克隆: git clone %s' % repo['clone_url'])


if __name__ == '__main__':
    main()
