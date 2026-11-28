# 一起做

这个项目是纯静态前端：**没有构建步骤、没有 npm 依赖、没有 CDN**。改完刷新页面就能看到效果。

## 跑起来

```bat
start.cmd
```

或者任何静态服务器：

```bash
node serve.mjs          # 自带，零依赖，默认 8791
python -m http.server 8791
```

然后打开 <http://127.0.0.1:8791/>。

> 直接双击 `index.html`（file://）也能看，但 IndexedDB 存照片会被浏览器限制，建议用上面的方式。

## 仓库结构

| 路径 | 负责什么 |
|---|---|
| `index.html` | 页面骨架、导航、脚本加载顺序 |
| `assets/css/style.css` | 全部样式与设计令牌（纸/石/光） |
| `assets/js/scenery.js` | 插画：首页草地、宠物剪影、地图、图标 |
| `assets/js/store.js` | 数据层：localStorage + IndexedDB（照片/视频/重建网格） |
| `assets/js/pet3d.js` | 手写 WebGL 宠物模型与查看器 |
| `assets/js/garden3d.js` | 3D 草地：玩家、宠物 AI、公共草地与多人 |
| `assets/js/views.js` | 各页面渲染（首页/乐园/小屋/工坊/玩耍/公共草地/关于） |
| `assets/js/wizard.js` | 三步入住向导 |
| `assets/js/app.js` | 哈希路由 |
| `assets/js/photomodel.js` | 从照片读毛色/花纹 |
| `assets/js/photogram.js` | 多视图轮廓重建（浏览器内） |
| `tools/recon/` | 本地 AI 重建服务（权重不入库，见 `SETUP.md`） |

## 改代码的约定

- **不加依赖**。所有 3D 都是手写 WebGL，插画是手写 SVG。要加库先在这里讨论。
- **不用外链资源**。图片/字体之外的东西不引 CDN，离线也要能跑。
- **术语**：这里是"乐园"，不是墓园。用 *草地 / 小屋 / 门牌 / 入住 / 一句话 / 纪念日 / 送花 / 点灯*，不要出现墓、碑、安葬、祭扫这类词——关于页有解释。
- **中文文案**用全角标点，句子短，别用营销腔。
- 新增页面＝在 `views.js` 里加一个导出 + 在 `app.js` 的 `routes` / `titles` 里登记 + 需要的话加导航项。

## 提交前自查

```powershell
# 1. 语法
Get-ChildItem assets/js/*.js | ForEach-Object { node --check $_.FullName }

# 2. 打开对应页面，看控制台有没有报错
# 3. 缩到 375px 宽看一眼有没有横向滚动
```

## 分支与合并

- 直接从 `main` 开分支：`feat/xxx`、`fix/xxx`、`content/xxx`
- 改动大就开 PR，写清楚「改了什么 / 为什么 / 怎么验」
- 小改（文案、配色、一个 bug）直接推 `main` 也行
- 冲突了先 `git pull --rebase`，别 force push

## 不要提交

- `tools/recon/` 下的 `lib/ weights/ u2net/ hf/`（加起来 6G 多，`.gitignore` 已排除）
- `.chrome-profile/`、`.shots/`、各种 `*.log`
- 真实用户照片（这个仓库只放代码）

## 想加什么

`README.md` 的「已知限制」和「如果继续做成产品」里列了还缺的东西：后端账号体系、真正的多人在线（现在是同浏览器 BroadcastChannel）、多视角三维重建。任一件都可以单独开分支做。
