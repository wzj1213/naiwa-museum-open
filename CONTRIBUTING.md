# 参与开发

[游戏首页](README.md) · [玩家指南](docs/PLAY.md) · [联机与部署](docs/HOSTING.md) · [素材使用条件](THIRD_PARTY.md)

第一次参与可以从给一件作品校对展签、改善触屏操作、复现一段移动问题开始。报告问题时写明浏览器、画质设置、展区、操作顺序和预期结果。可以附 `?work=编号` 这样的相对链接。请把同行码、密钥和个人信息从截图和日志中去掉。

## 跑起来

使用 Node.js 24 或更新版本和 npm。在项目根目录运行

```sh
npm ci --include=dev
npm run check:assets
npm test
npm run build:web
npm start
```

打开 [本机展馆](http://127.0.0.1:4179/)。普通构建直接使用已有美术资源，不需要先运行建模、制图脚本或配置云服务。修改源码后需重新构建并重启进程。`package.json` 中的 `private` 用于避免误发 npm 包。

## 从哪里改

| 工作 | 入口 |
| --- | --- |
| 页面、输入、视角 | [shell.html](src/shell.html)、[main.js](src/main.js)、[walk.js](src/walk.js)、[bindings.js](src/bindings.js) |
| 作品、展签和本机收藏 | [collection.js](src/collection.js)、[viewer.js](src/viewer.js)、[bookmarks.js](src/bookmarks.js) |
| 建筑、展位、两层通行 | [palace.js](src/palace.js)、[layout.js](src/layout.js)、[rooms.js](src/rooms.js)、[upper.js](src/upper.js) |
| 同游、动作和奇遇 | [fellowship.js](src/fellowship.js)、[ritual.js](src/ritual.js)、[festivities.js](src/festivities.js) |
| 通信与服务端 | [protocol.js](src/protocol.js)、[serve.mjs](serve.mjs)、[server/](server/)、[edge/](edge/)、[Appwrite 适配器](src/appwrite/) |
| 资源生成与打包 | [build.mjs](build.mjs)、[工具目录](tools/)、[现有测试](tests/) |

## 提交新的馆藏或修订

1. 保留现有作品的稳定编号，避免旧链接和本机收藏失效。更新图录、展签、展位和实际碰撞范围。涉及联机编号时同时检查客户端与各服务端。
2. 使用可以授权的资源。在 [credits.json](src/credits.json) 记录作者和出处。区分原图、异本、重绘和衍生模型。将需要保留的许可文本加入 `licenses/` 和 [随包声明列表](tools/notices.mjs)。请勿提交含私人信息的授权往来。
3. 替换画作时同时核对 `assets/arrival/` 的预览。对照重绘需更新 [editions.json](src/editions.json)。更新过上游许可记录的素材还需重新核对 [文件对应关系](licenses/wallpaper.json)。清单检查会阻止同名替换沿用旧文件的记录。
4. 更新 [登记工具](tools/asset-register.mjs) 中的关联路径或类别，运行 `npm run docs:assets`，查看 [清单](docs/ASSETS.md) 的变化。再执行 `npm run check:assets` 和相关测试。未提供许可记录的收录素材默认列在待确认项下。

## 离线核对素材

运行 `npm run review:assets` 生成 `release/馆藏授权核对.html`。直接打开即可看缩略图、试听大笑、按文件名搜索或按来源筛选。方向键切换条目，「导出表格」把当前筛选结果保存为 CSV，方便逐项记录所需依据。页面包含缩略图和音轨，与完整素材一起保管，默认不进入网页构建。

## 按改动选择测试

| 命令 | 范围 |
| --- | --- |
| `npm test` | 碰撞、动作、交互、联机协议、计数和文档引用 |
| `npm run test:live` | 构建 `web/` 后验证实际 WebSocket、座位、动作和资源 |
| `npm run test:appwrite` | 本机模拟数据库和 Realtime，验证 SDK 与清理逻辑 |
| `npm run test:browser` | 重新构建网页，用 Chrome 检查首页、同游、来源、深链、触控和异常恢复 |
| `npm run test:review` | 生成核对页后，在断网模式下检查缩略图、音频、筛选、导出和手机布局 |
| `npm run bench:tour -- --low` | 低画质下巡检展位和到达位置 |
| `npm run bench:halls` | 构建 `web/` 后用 100 位访客分四厅走动 30 秒 |
| `node tools/functions-bench.mjs 100 5` | 本机内存 SQLite 和 HTTP 函数同步 |
| `npm run bench:appwrite:latency` | 两段可调的模拟延迟，详见 [Appwrite 指南](tools/appwrite/README.md) |

浏览器测试使用本机 Google Chrome，或用 `CHROME_PATH` 指定可执行文件路径。测试和负载脚本使用本机临时端口。涉及交互时，另用键鼠和触屏各走一遍。修改协议时，同步更新协议版本、所有传输方式以及相关的边界测试。

## 构建与检查成品

单独构建离线单文件可运行 `npm run build`，同时会生成 `web/`。`npm run build:editions` 另生成可离线比较重绘和原图的页面。部署方式见 [部署指南](docs/HOSTING.md)。

验证压缩包需要 `zip`、`unzip` 和 Chrome。清除 `MUSEUM_WS_URL` 后依次运行

```sh
npm run release
npm run package:static
npm run package:appwrite
npm run package:serverless
npm run test:packages
```

这些命令只生成和检查本地文件。默认输出到 `release/`，可用 `NAIWA_RELEASE_DIR` 指定其他目录，运行测试时保持相同设置。`npm run release` 还会更新项目根目录的离线 `index.html`，供最后一步直接读取。

| 压缩包 | 内容 |
| --- | --- |
| `naiwa-live.zip` | 含 ws 运行依赖、Node 服务、网页、代理和容器配置示例 |
| `naiwa-static.zip` | 无联机配置的完整静态站 |
| `naiwa-appwrite.zip` | 静态页面、空白配置、同游模块和可选清理函数 |
| `naiwa-serverless.zip` | 预构建站点、HTTP 函数、建表脚本和本机测试 |

请勿提交 `.env`、真实服务配置、密钥、构建目录和归档文件。代码修改遵循项目的 [MIT 许可](LICENSE)，随附素材需要单独的来源和许可依据。
