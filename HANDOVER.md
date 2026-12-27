# 放课后掼蛋 · 开发与运维交接

[仓库主页](https://github.com/Dexterche598/dt-guandan) · [使用说明](README.md) · [大厅](docs/lobby.png) · [桌面对局](docs/table.png) · [手机横屏](docs/table-mobile.png) · [手机竖屏](docs/table-portrait.png)

## 1. 接手先看

项目面向朋友之间的四人联机掼蛋，目标是让 10 人在中国大陆同时在线玩 1 小时，优先控制成本。每个房间支持 4 位玩家和最多 6 位观众。10 人中若要有 8 人同时打牌，开两间房，其余 2 人观战。

本版已实现四主题大厅、候场、单局与完整升级、进还贡、观战、房间聊天、掉线重连、提示和桌面及手机横屏牌桌。浏览器标题、大厅和牌桌水印均为「放课后掼蛋」。英文副标题为 After School Guandan。

| 项目 | 当前约定 |
| --- | --- |
| 源码 | `Dexterche598/dt-guandan` 的 `main` 分支 |
| 正式环境 | [现有 Cloudflare Worker](https://dt-guandan.coherent-guavaberry.workers.dev/)，本次只更新 GitHub，未执行生产发布 |
| 配置 | [wrangler.jsonc](wrangler.jsonc) 中的 `dt-guandan`、`ROOMS`、`Table` 和迁移标识保持原值 |
| 验证结论 | 通过本地双房间 10 连接短测。大陆公网 60 分钟和真机切网仍待验证 |

## 2. 从干净环境启动

使用 Node.js 24.12+ 和 pnpm 11。在 PowerShell 中执行以下命令。已有项目目录时从安装依赖一步开始。

```powershell
git clone https://github.com/Dexterche598/dt-guandan.git
Set-Location dt-guandan
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm test
pnpm start
```

浏览器打开 [本机大厅](http://127.0.0.1:8788/)。Windows 也可双击 [start.cmd](start.cmd)。保留终端窗口，按 Ctrl+C 停止。本地服务使用当前工作目录的 `dt.sqlite`。切换到 Cloudflare 模拟器时运行 `pnpm dev`，按终端给出的地址访问。两个后端的房间不会同步。

**首次验收**  用四个独立浏览器配置文件打开同一个房间，另开一个独立会话观战。四人准备后应各见 27 张牌，观战者看不到手牌。让首家出一张，另三人不出，首家应能重新领出。刷新其中一位玩家的页面，核对座位和手牌。

## 3. 维护入口

| 要改的内容 | 优先查看 | 注意事项 |
| --- | --- | --- |
| 大厅、名称、布局 | [index.html](web/index.html)、[style.css](web/style.css)、[app.js](web/app.js) | 大厅主标题和页面标题在 HTML，牌桌水印在 app.js，素材页另有独立标题 |
| 按钮、SVG、扑克牌 | [kit.js](web/kit.js)、[hints.js](web/hints.js) | 卡牌以实体编号区分两副牌，按 5∶7 渲染，提示只负责选牌 |
| 规则与结算 | [cards.ts](src/cards.ts)、[game.ts](src/game.ts) | 调整牌型后执行 `pnpm sync-rules` 并提交生成的 [rules.js](web/rules.js)，检查命令会检测不同步 |
| 房间与可见信息 | [room.ts](src/room.ts) | 通过 `processMessage` 校验状态，`project` 只向各客户端发送该身份可见的数据 |
| 网络与持久化 | [worker.ts](src/worker.ts)、[local.js](src/local.js) | 云端按房间映射 Durable Object，本地为 Node、ws 和 SQLite。修改协议要同时测试两端 |
| 主题与出处 | [素材说明](web/art/credits.html)、[美术目录](web/art) | 立绘、牌面、实景照片分别维护，保留照片作者、原始链接和许可。截图只供文档展示 |

### 联机链路

1. 客户端发送 `POST /api/create` 取得六位房号。邀请链接使用 `/?room=房号`，WebSocket 路径为 `/ws/房号`。
2. 首条消息为 `join`，带房间身份、昵称和观战意愿。后续牌局操作带版本号 `v`。服务端拒绝过期操作，配牌有歧义时返回可选牌型。
3. 玩家只见自己的完整手牌。其他人剩余超过 10 张时服务端返回空值，界面显示 10+。倒计时是本地提醒，归零不自动托管。
4. 同源浏览器通过 `dt:房号` 恢复身份，`dtName` 和 `dtPrefs` 保存昵称与偏好。更名时保留了这些键。重复打开同一身份会接管旧连接，清除站点数据后无法自行恢复座位。
5. 房间保留最近 100 副结果和 20 条聊天。无人在线的房间约两小时后清理。游戏期间掉线保留座位，当前没有自动替补。

### 美术约定

牌桌使用本地程序生成的绒布、胡桃木和皮革平铺纹理（`baize.webp`、`walnut.webp`、`hide.webp`），牌背和大厅徽记为自制 SVG。切换主题会改变毡面颜色、收藏牌立绘和场景照片。桌面上的小牌背仅示意持牌状态，余牌数以座位旁的文字为准。

手牌按钮保持 5∶7，内部的 `.stock` 按位置旋转并沿弧线排布。发牌翻面依靠正反两个图层，不要在翻转容器上设置半透明，否则浏览器会把两个图层合并。滑选从首次按下的实体牌开始按横向移动距离计算。改动手牌尺寸时请同时检查双排角标、两端牌边和选中后的操作区。

黑桃、红桃、梅花、方块依次对应编号 0 到 3，主题依次为 MyGO!!!!!、结束乐队、有刺无刺、Ave Mujica。`hero0.webp` 至 `hero3.webp` 为透明立绘，花色编号加 `-j`、`-q`、`-k` 为人头牌，`joker0.webp` 和 `joker1.webp` 分别为小王和大王。使用原创插画和实景照片。校园为武藏野北高校，尚未接入羽丘学园原景及原作立绘。

## 4. 回归和发布

- `pnpm run check` 校验类型和前后端规则一致性。`pnpm test` 覆盖 15 项测试，包括 100 副规则流程、进还贡、双房间隔离、重连、牌面点数和提示校验。
- [浏览器基础测试](test/browser.cjs) 验证建房、邀请、准备、观战、刷新和出牌。[布局测试](test/layout.cjs) 检查标题、牌桌水印、四主题、27 张手牌、牌边越界、按钮遮挡、悬停与选中位移、鼠标和触摸滑选、聊天及设置。覆盖 1440×900、1280×720、1024×768、932×430、844×390、667×375、568×320、320×568、768×1024、390×844。
- 两个可选脚本需要已安装 Edge 和可供 Node 解析的 `playwright` 包。先启动本地服务，再开一个终端执行下面的命令。测试会创建房间，仅指向测试服务。

```powershell
$env:DT_URL = 'http://127.0.0.1:8788'
node test/browser.cjs
node test/layout.cjs
node --test test/online.test.js
Remove-Item Env:DT_URL
pnpm exec wrangler deploy --dry-run
```

需要发布时，先用 `pnpm exec wrangler whoami` 核对账户和目标 Worker，记录上一个可用部署版本。确定发布窗口后在项目根目录运行 `pnpm exec wrangler deploy`。发布后用全新会话验证标题、静态资源、建房和重连。若新版出现阻断性故障，使用 Cloudflare 控制台回滚至上一个可用版本，并检查存量房间能否继续使用。代码回滚不会恢复已变更的房间数据。

不要提交令牌、认领链接、浏览器身份值、数据库、日志、`.env`、`.dev.vars` 或 `.wrangler` 目录。

## 5. 常见问题与下次验收

| 现象 | 排查顺序 |
| --- | --- |
| GitHub 已更新，网页仍是旧名称 | 核对访问域名、实际部署的 Worker 版本，再检查浏览器缓存 |
| 两个标签互相挤下线 | 同一浏览器配置共用房间身份，改用独立配置或不同设备 |
| 看不到房间或原有座位 | 核对域名、后端、六位房号和站点存储，确认房间是否已清理 |
| 提示牌型和实际不符 | 先跑规则同步检查，再用实体牌编号、级牌、上手牌型和版本号定位 |
| 本地可玩，朋友无法进入 | 回环地址仅本机可用。外网玩家使用已发布的同一 HTTPS 地址 |

下一步优先验证大陆公网稳定性。让 8 名玩家分两桌、2 名观众各进一桌，连续运行 60 分钟。记录网络类型、掉线次数、恢复时长及牌局能否继续。中途分别测试刷新、切后台和 Wi-Fi 与移动网络切换，核对座位、手牌和轮次。结束后核对 Cloudflare 用量与费用。当前未完成这项耐久测试。

后续可按需要补充房主掉线处理、座位恢复、房间密码和限流。机器人与智能理牌暂缓。
