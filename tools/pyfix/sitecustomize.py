"""让 os.mkdir 忽略 0o700 这类受限 mode。

Python 在 Windows 上给 os.mkdir(path, mode) 生成 DACL：
mode=0o700 时只授予受限的访问权限，在 DSH 沙箱的受限令牌下，
随后往该目录里写文件会 PermissionError（tempfile.mkdtemp 全程踩这个坑）。
这里把所有带 mode 的调用改成默认 ACL（0o777），其它行为不变。
"""
import os as _os

_real_mkdir = _os.mkdir


def mkdir(path, mode=0o777, *, dir_fd=None):
    if dir_fd is None:
        return _real_mkdir(path)
    return _real_mkdir(path, mode, dir_fd=dir_fd)


_os.mkdir = mkdir
