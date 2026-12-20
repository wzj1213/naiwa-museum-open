# 联机与部署

[返回首页](../README.md) · [玩家指南](PLAY.md) · [测试与打包](../CONTRIBUTING.md)

朋友一起玩，优先选 **Node.js + WebSocket**。一个进程管理同一座展馆的访客、座位和膜拜次数，浏览器负责 3D 画面。联机协议 v7 支持两层、18 个区域、144 件馆藏和 120 个座位。更新时让页面和服务端使用同一版本。

以下命令都在项目根目录运行，先执行 `npm ci --include=dev`。各构建目标共享部分输出目录，按需选一种。对外分发前，先查阅[完整素材的使用条件](../THIRD_PARTY.md)。

## 局域网同游

1. 在主机上运行 `npm run build:web`。默认 `npm start` 只监听本机。
2. 让主机监听可信局域网的地址。下面的命令监听全部网卡，只建议在可信网络使用，并限制允许连接的设备和端口。

```sh
HOST=0.0.0.0 PORT=4179 MAX_VISITORS=100 npm start
```

PowerShell 可以分行设置环境变量。

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "4179"
$env:MAX_VISITORS = "100"
npm start
```

3. 两台设备都用主机的局域网地址打开游戏，例如 `http://<主机局域网地址>:4179/`。不要把 `127.0.0.1` 或 `0.0.0.0` 当作邀请地址。按 `P` 生成同行链接，也可以直接交换八位同行码。
4. 两边各按一次 `J`，再同时尝试坐同一个座位。站起后，另一位应能入座。主机访问 [本机健康检查](http://127.0.0.1:4179/healthz) 可查看 `online`、`capacity` 和 `ok`。按 Ctrl+C 关馆。

所有访客共享展馆。同行码用于优先显示伙伴，不提供私密房间。其他玩家仍能看到附近的移动、座位和动作。照片和印章留在本机。进程重启后，Node 版在线状态和计数重新开始。

## 反向代理和独立 WebSocket

默认的 Node 启动方式适合由本机反向代理转发。代理保留 Host、Origin 和 `/live` 的 WebSocket 升级，`/healthz` 不缓存。网页和服务分域时，把 `PUBLIC_ORIGIN` 设为**网页**实际使用的来源，含协议和端口，不含子路径。示例均使用保留域名。

```sh
npm run build:web
PUBLIC_ORIGIN=https://museum.example.com MAX_VISITORS=100 VISIBLE_PEERS=10 npm start
```

`MAX_VISITORS` 限制同一进程的访客数，`VISIBLE_PEERS` 控制附近同步数量，默认 10。上限配置不能代替实测。一个馆运行一个进程，多个独立进程会形成互不可见的访客组。代理示例和 Docker Compose 文件随 [Node 部署包](../tools/deploy/README.md) 提供。

## 只有静态空间

`npm run build:static` 输出 `dist/`，默认不连接任何联机服务。保留目录层级并托管其中内容即可。若另有上面的联机服务，在构建静态站时指定公开的 WebSocket 地址。

```sh
MUSEUM_WS_URL=wss://live.example.com/live npm run build:static
```

地址会写进网页，不应包含密钥、查询串或片段。切换至下列模式前清除 `MUSEUM_WS_URL`。网页通过 HTTPS 提供时使用 WSS。静态托管可长期缓存带指纹的 `assets/`，首页保持可重新验证。需要在浏览器直接打开文件时，使用 `npm run build` 生成的根目录 `index.html`。

## 静态站与 Appwrite

运行 `npm run build:appwrite`，网页在 `dist-appwrite/`。按 [Appwrite 指南](../tools/appwrite/README.md) 创建访客集合，填写 `appwrite.json` 里的公开 ID 和服务地址。空配置时可以单人参观。网页依赖 Appwrite 会话、数据库及 Realtime。此模式以附近访客和同行者为主，无法强制全馆准入上限。需要统一计数和座位仲裁时推荐 Node 版。

## 共享数据库与 HTTP 函数

`npm run build:serverless` 输出 `dist/`。在共享数据库执行 [schema.sql](../server/sync/schema.sql)，保持 `POST /api/sync` 与网页同域，避免缓存或把请求重写成首页。静态资源直接交由托管站点提供。

| 运行环境 | 入口与配置 |
| --- | --- |
| Vercel + Turso | [api/sync.js](../api/sync.js) 和 [vercel.json](../vercel.json) |
| Netlify + Turso | [sync.mjs](../netlify/functions/sync.mjs) 和 [netlify.toml](../netlify.toml) |
| 其他支持 Web Request 的平台 | [serveFunction](../server/sync/turso.mjs)，使用 Turso |
| Worker + D1 | 将 [示例](../wrangler.d1.jsonc.example) 另存为 `wrangler.d1.jsonc`，填写库名和 ID，绑定 `DB` 给 [edge/d1.js](../edge/d1.js) |

使用 Turso 时，仅在函数运行环境提供 `TURSO_DATABASE_URL` 和 `TURSO_AUTH_TOKEN`。使用 D1 时不需要这两个变量。函数按间隔同步，默认移动间隔 950 毫秒。只在本机测试时可用 `npm run bench:scores` 和 `node tools/functions-bench.mjs 100 5`，无需云账号。

## Worker 与 Durable Objects

`npm run build:worker` 输出 `dist/`。以 [wrangler.jsonc](../wrangler.jsonc) 和 [edge/worker.js](../edge/worker.js) 为入口，绑定 `MUSEUM`，将同馆的 `/live` 和 `/healthz` 交给同一个对象。其余路径由静态资源服务提供。该模式与上面的 D1 函数模式使用不同的配置文件。运行构建命令只会生成本地文件。

## 联机排查

| 现象 | 先检查什么 |
| --- | --- |
| 本地正常，朋友打不开 | 主机监听地址、访问网址、端口和设备能否互访 |
| 能进馆，双方看不见 | 先在同一厅靠近。确认未主动切换单人，`/live` 返回 101，检查来源和网页协议版本 |
| HTTP 函数返回首页或 404 | 核对函数路径、子目录和重写规则，保留 POST 请求 |
| Appwrite 只有单人 | 检查公开配置、会话、集合权限和 WSS。诊断方法见接入指南 |
| 换版后白屏或缺画 | 先上传新指纹资源，最后更新首页和预压缩副本，保留上一版资源供已打开的页面使用 |

可先运行 `npm run bench:halls` 测 100 位模拟访客分四厅走动。初次集中加载还受出口带宽、缓存命中率和设备性能影响。测试时分别观察网页载入时间、联机延迟和画面帧率。
