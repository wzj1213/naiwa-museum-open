# 神圣奶蛙博物馆 · HTTP 函数版

适合能托管静态资源、提供同域函数和共享数据库的站点。浏览器本地渲染场景，函数负责附近访客、座位、行礼和膜拜计数。没有配好函数或数据库时仍能单人看展。

对外提供站点前，请核对随包的 LICENSE、NOTICE 以及游戏内「作品来源与鸣谢」。部分素材的再分发许可仍待确认。

## 开馆

1. 解压后以 `naiwa-serverless/` 为项目根目录。只有 `dist/` 是公开资源。其余文件由构建环境和函数使用，保留目录层级。包内已包含构建好的前端，无需再下载模型或美术素材。
2. 所有函数实例共用一个数据库。在该库执行建表脚本 `server/sync/schema.sql`，重复执行会保留已有累计膜拜。按下表选择一种函数入口。
3. 使用 Node.js 24 和 npm，安装命令为 `npm ci`，构建命令为 `npm run build:serverless`。这个包的构建命令只校验预构建站点的资源和联机模式。修改场馆源码后，在源仓库运行 `npm run package:serverless` 重新出包。
4. 网页从同目录下的 `api/sync` 同步状态。让 `POST /api/sync` 进入函数，跳过静态资源缓存与首页重写。若放在子目录，如 `/museum/`，应将 `/museum/api/sync` 映射到同一个函数。域名被代理改写时，在函数环境设置 `PUBLIC_ORIGIN`，例如 `https://museum.example.com`，不含路径和末尾斜杠。

| 已有资源 | 函数与配置 |
| --- | --- |
| Vercel 函数与 Turso | `api/sync.js` 和 `vercel.json` |
| Netlify 函数与 Turso | `netlify/functions/sync.mjs` 和 `netlify.toml` |
| 其他支持 Web Request 的函数和 Turso | 把同域请求传给 `server/sync/turso.mjs` 导出的 `serveFunction(request, env)` |
| D1 绑定 | 复制 `wrangler.d1.jsonc.example` 为 `wrangler.d1.jsonc`，填写数据库名称与 ID，绑定 `DB` 给 `edge/d1.js`。函数配置选这份文件 |

使用 Turso 时，把 `TURSO_DATABASE_URL` 和 `TURSO_AUTH_TOKEN` 设在函数运行环境中。前者使用 `libsql://` 或 `https://` 地址，后者应能读写该数据库。D1 不需要这两项。不要把令牌写进浏览器、公开文件或 Git。

## 自检

在解压目录内运行以下命令。测试用本机内存 SQLite 和模拟接口，不访问生产库。

```sh
npm ci
npm run build:serverless
npm test
npm run bench:serverless
npm run bench:scores
```

上线后开两个浏览器窗口，在一边按 P 邀请另一边进入同一座馆。先看双方人数，再轮流按 J 招手、试坐同一把长凳。对准同伴按 F，另一人 8 秒内回礼，两边应看到光环。最后关闭一个窗口，看另一个窗口里座位能否再次使用。意外断线的记录在停止心跳 15 秒后由后续请求回收。

若只见单人，先看 `POST /api/sync` 的响应。收到首页 HTML 或 404 时检查函数路由，403 时核对实际页面来源。503 且原因是 `setup` 时核对环境变量或绑定，原因是 `storage` 时检查数据库权限、表结构和连接。请避免将会话值写入日志。

## 100 人入馆前

若希望将同馆上限设为 100，可在函数运行环境设置 `MAX_VISITORS=100`。默认附近最多显示 10 人，轻量模式最多显示 8 人。全员持续走动时，默认 950 毫秒间隔约需每秒 105 次函数调用和数据库事务，入馆、动作和重试会增加请求。请按实际平台检查频率、配额和开销。

每个页面同时只发一个位置请求，静止和后台会降低频率。函数在同一个事务中核对膜拜总数。计数不变时省略重复的分项列表，出现新膜拜时恢复完整列表。访客重新连接时重新取全量。该优化节省传输量，函数请求数仍取决于同步频率。

可设置 `SYNC_INTERVAL_MS` 为 500 至 2500 毫秒。间隔越长，远端动作等待越明显。需要高频动作时优先选能运行长连接的 Node 版。
