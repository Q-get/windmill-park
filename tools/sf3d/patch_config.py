"""把 SF3D 的材质估计器关掉（我们从照片取色，不需要 CLIP）。

改两处：
1. weights/config.yaml：image_estimator_cls / global_estimator_cls 置空
2. sf3d/system.py：configure() 里为空时跳过实例化
"""
import io
import re

CFG = r'D:\DSH-Animal\tools\sf3d\weights\config.yaml'
SYS = r'D:\DSH-Animal\tools\sf3d\stable-fast-3d-main\sf3d\system.py'

s = io.open(CFG, encoding='utf-8').read()
s = re.sub(r'^image_estimator_cls:.*$', 'image_estimator_cls: ""', s, flags=re.M)
s = re.sub(r'^global_estimator_cls:.*$', 'global_estimator_cls: ""', s, flags=re.M)
io.open(CFG, 'w', encoding='utf-8').write(s)
print('config 已更新')

p = io.open(SYS, encoding='utf-8').read()
old = """        self.image_estimator = find_class(self.cfg.image_estimator_cls)(
            self.cfg.image_estimator
        )"""
new = """        self.image_estimator = (
            find_class(self.cfg.image_estimator_cls)(self.cfg.image_estimator)
            if self.cfg.get("image_estimator_cls")
            else None
        )"""
if old not in p:
    raise SystemExit('image_estimator 段没匹配上')
p = p.replace(old, new)

old2 = """        self.global_estimator = find_class(self.cfg.global_estimator_cls)(
            self.cfg.global_estimator
        )"""
new2 = """        self.global_estimator = (
            find_class(self.cfg.global_estimator_cls)(self.cfg.global_estimator)
            if self.cfg.get("global_estimator_cls")
            else None
        )"""
if old2 not in p:
    raise SystemExit('global_estimator 段没匹配上')
p = p.replace(old2, new2)
io.open(SYS, 'w', encoding='utf-8').write(p)
print('system.py 已打补丁')
