"""邀请协作者（只做邀请，不重新提交文件）。

    python tools/invite.py Jz-520521 [另一个用户名 ...]
    python tools/invite.py --list
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publish_github as P

REPO = '/repos/Q-get/windmill-park'


def main():
    args = [a for a in sys.argv[1:] if a]
    tok = P.token()

    if args and args[0] == '--list':
        inv = P.call('GET', REPO + '/invitations', tok) or []
        if not inv:
            print('没有待接受的邀请')
        for x in inv:
            print('待接受:', x['invitee']['login'], '| 权限:', x.get('permissions'))
        cols = P.call('GET', REPO + '/collaborators', tok) or []
        print('已是协作者:', ', '.join(c['login'] for c in cols))
        return

    if not args:
        print(__doc__)
        return

    for name in args:
        try:
            P.call('PUT', '%s/collaborators/%s' % (REPO, name), tok,
                   {'permission': 'push'})
            print('已邀请 %s（push 权限）' % name)
        except SystemExit as e:
            msg = str(e)
            if '404' in msg:
                print('失败：找不到用户 %s（用户名拼错了？）' % name)
            elif '422' in msg:
                print('失败：%s 不能当协作者（可能是组织策略或已是成员）' % name)
            else:
                print('失败：%s\n%s' % (name, msg))

    inv = P.call('GET', REPO + '/invitations', tok) or []
    if inv:
        print('\n待对方接受:')
        for x in inv:
            print('  %s（%s）' % (x['invitee']['login'], x.get('permissions')))
            print('  让对方打开 https://github.com/notifications 或点邮件里的接受按钮')


if __name__ == '__main__':
    main()
