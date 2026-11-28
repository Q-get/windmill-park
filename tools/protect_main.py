"""给 main 分支加保护：要求 PR、禁止强推/删除，仓库管理员可绕过。

优先用 Rulesets（私有的免费仓库也能用），不行再退回传统的 branch protection。

    python tools/protect_main.py --repo windmill-park [--branch main] [--approvals 1]
    python tools/protect_main.py --repo windmill-park --remove
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish_github as P  # 复用 call / token


def ruleset_body(branch, approvals):
    rules = [
        {'type': 'deletion'},
        {'type': 'non_fast_forward'},
    ]
    if approvals > 0:
        rules.append({
            'type': 'pull_request',
            'parameters': {
                'required_approving_review_count': approvals,
                'dismiss_stale_reviews_on_push': True,
                'require_code_owner_review': False,
                'require_last_push_approval': False,
                'required_review_thread_resolution': False,
            },
        })
    return {
        'name': 'protect %s' % branch,
        'target': 'branch',
        'enforcement': 'active',
        'conditions': {'ref_name': {'include': ['refs/heads/%s' % branch], 'exclude': []}},
        'rules': rules,
        # 5 = repository admin，自己可以绕过，朋友必须走 PR
        'bypass_actors': [{'actor_id': 5, 'actor_type': 'RepositoryRole', 'bypass_mode': 'always'}],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--repo', default='windmill-park')
    ap.add_argument('--owner', default='')
    ap.add_argument('--branch', default='main')
    ap.add_argument('--approvals', type=int, default=1)
    ap.add_argument('--remove', action='store_true')
    args = ap.parse_args()

    tok = P.token()
    owner = args.owner or P.call('GET', '/user', tok)['login']
    repo_path = '/repos/%s/%s' % (owner, args.repo)

    # 找到已有规则
    existing = []
    try:
        existing = P.call('GET', repo_path + '/rulesets', tok) or []
    except SystemExit:
        existing = []

    mine = [r for r in existing if r.get('name') == 'protect %s' % args.branch]
    if args.remove:
        if not mine:
            print('没有找到保护规则')
            return
        for r in mine:
            P.call('DELETE', '%s/rulesets/%d' % (repo_path, r['id']), tok)
            print('已删除规则', r['name'])
        return

    body = ruleset_body(args.branch, args.approvals)
    try:
        if mine:
            r = P.call('PUT', '%s/rulesets/%d' % (repo_path, mine[0]['id']), tok, body)
            print('已更新规则:', r.get('name'))
        else:
            r = P.call('POST', repo_path + '/rulesets', tok, body)
            print('已创建规则:', r.get('name'))
        print('  目标:', body['conditions']['ref_name']['include'][0])
        print('  规则:', ', '.join(x['type'] for x in body['rules']))
        print('  需要批准数:', args.approvals, '| 管理员可绕过: 是')
    except SystemExit as e:
        print('Rulesets 失败，改用传统 branch protection…')
        print(e)
        legacy = {
            'required_status_checks': None,
            'enforce_admins': False,
            'required_pull_request_reviews': {
                'required_approving_review_count': args.approvals,
                'dismiss_stale_reviews': True,
            } if args.approvals > 0 else None,
            'restrictions': None,
            'allow_force_pushes': False,
            'allow_deletions': False,
        }
        P.call('PUT', '%s/branches/%s/protection' % (repo_path, args.branch), tok, legacy)
        print('已启用 branch protection')

    # 顺手把合并后删分支打开
    try:
        P.call('PATCH', repo_path, tok, {'delete_branch_on_merge': True})
        print('已开启：合并后自动删除分支')
    except SystemExit:
        pass

    # 读回来确认
    try:
        rs = P.call('GET', repo_path + '/rulesets', tok)
        for r in rs:
            print('当前规则:', r['name'], '| 状态:', r['enforcement'])
    except SystemExit:
        pass


if __name__ == '__main__':
    main()
