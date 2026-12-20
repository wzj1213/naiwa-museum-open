# 神圣奶蛙博物馆 · Node 联机版

这份开馆指南适用于 `npm run release` 生成的 `naiwa-live.zip`。解压后进入 `naiwa-live/`。包内已有网页、运行依赖和许可说明。准备好 Node.js 24 或更新版本和支持 WebGL 2 的浏览器即可试玩。

## 本机开馆

```sh
npm start
```

打开[展馆正门](http://127.0.0.1:4179/)，或直接去[穹顶下](http://127.0.0.1:4179/?view=cupola)、[天泉花园](http://127.0.0.1:4179/?view=fountain)、[天使回廊](http://127.0.0.1:4179/?view=ambulatory)。在同一台电脑开第二个窗口。按 P 复制同行链接，让另一位访客打开它，在同一展厅互相招手。

| 操作 | 默认按键 |
| --- | --- |
| 走动、环视、冲刺和跳跃 | WASD、鼠标、Shift、空格。N 换视角，Esc 释放鼠标 |
| 读展签、查图录、地图导航、坐下 | E、G、M、X |
| 同游、动作轮盘、膜拜或回礼 | P、R、F |
| 招手、以下犯上、捧腹大笑 | J、T、L |
| 合影、保存 4K 照片 | B、K。集体合照从「同游」发起 |
| 调整画质、交互距离和动作键 | / |

对准近处的同伴按 F，对方在 8 秒内回礼，两人会一起亮起光环。在「手札」里可以查看六项奇遇。现实 12 分钟过完馆内一天。

## 局域网与托管

在可信局域网里，可以在启动时指定主机的局域网地址。若使用下面的命令监听全部网卡，请限定可访问端口的设备。两台设备都要用主机的局域网地址打开网页，再分享同行链接。

```sh
HOST=0.0.0.0 PORT=4179 MAX_VISITORS=100 npm start
```

默认服务只在 `127.0.0.1:4179` 监听。所有访客共享同一座馆，保留一个 Node 进程即可。浏览器负责渲染，进程在内存中管理附近访客、同行关系、座位和计数。重启后在线状态与计数会重置。点开[健康检查](http://127.0.0.1:4179/healthz)可查看人数和上限。

对外提供站点前，请先核对 `LICENSE`、`NOTICE` 和游戏内「作品来源与鸣谢」。第三方素材有单独的使用条件，完整收录内容仍有再分发权限待确认。

### 直接使用 Node

由本机反向代理提供 HTTPS 时，先替换下面的示例域名。`PUBLIC_ORIGIN` 是浏览器打开网页时的来源，包含协议、主机和非默认端口，不含路径或末尾斜杠。

```sh
PUBLIC_ORIGIN=https://museum.example.com MAX_VISITORS=100 VISIBLE_PEERS=10 npm start
```

`MAX_VISITORS` 限制准入，`VISIBLE_PEERS` 控制每位访客接收的附近人数。启动脚本限制 V8 老生代为 192 MiB，实际进程内存还包含静态资源缓存、网络缓冲和其他开销。

### 使用 Docker Compose

在解压目录建一个 `.env` 供 Compose 读取。使用实际域名替换示例，若只在本机测试，可不设 `PUBLIC_ORIGIN`。

```dotenv
PUBLIC_ORIGIN=https://museum.example.com
MAX_VISITORS=100
VISIBLE_PEERS=10
```

```sh
docker compose config -q
docker compose up -d --build
docker compose ps
docker compose logs --tail=60 museum
```

宿主机通过 `127.0.0.1:4179` 访问容器。示例限制为 1.5 个 CPU、512 MiB 内存，启用了健康检查和日志轮转。

### 代理和缓存

`Caddyfile.example` 替换域名后使用。`nginx.locations.conf` 放在馆址专用的 HTTPS `server` 块内。保留 Host 和 WebSocket 升级头，`/live` 走长连接，`/healthz` 不缓存。转发细节可参考 [Caddy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) 和 [Nginx](https://nginx.org/en/docs/http/websocket.html)。

带指纹的 `assets/` 可长期缓存。首页需要重新验证。更新时先放好新资源，再同步替换 `web/index.html` 与其 `.br`、`.gz` 副本，重启 Node 服务。网页和服务使用同一版协议。

## 本地验收

```sh
npm test
npm run bench:halls
```

以上命令在本机临时端口运行。后者模拟 100 位访客在四个厅持续走动 30 秒，输出到达时间、CPU、峰值内存和膜拜次数。只统计模拟客户端的消息传递，不含实际公网链路和画面渲染。若想测集中进入，可运行 `node tools/opening.mjs 100 3 web`。

部署到自己管理的站点后，可用 `node warmup.mjs https://museum.example.com --all --check` 检查首页和每个指纹资源。请将地址替换为实际站点。去掉 `--all` 只检查入馆必需资源。若报内容不一致，排查缓存、自动转码和脚本改写。

## 估算首次加载

本节的数值在打包时根据实际文件填入。按 Brotli 压缩计算，入馆共 {{REQUESTS}} 个请求，约 {{ENTRY_BYTES}} 字节。另有 {{PREVIEWS}} 份预览供按需加载和恢复。100 人同时首次进馆、无缓存时，主机需传输约 {{RUSH_GB}} GB，在独占 100 Mbit/s 出口上理论最短约 {{RUSH_SEC}} 秒。公网体验还会受往返时间、重试、高清纹理和缓存影响。

联机流量与游戏首次下载分开评估。主机兼作游玩设备时建议使用「自动」画质，必要时切到「轻量」。4K 拍照由玩家设备完成。
