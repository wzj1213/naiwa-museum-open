# 神圣奶蛙博物馆 · Naiwa Museum

一座能和朋友一起逛的 3D 博物馆。走上管风琴旁的弧梯，回头看中殿里合掌的奶蛙天使。要是身后忽然传来笑声，可能是另外两位访客正等你加入。

![天泉花园的金像和穹顶，游戏内实拍](preview/garden-4k.jpg)

[穹顶细节](preview/cupola-4k.jpg) · [访客合影](preview/players-4k.jpg) · [玩家指南](docs/PLAY.md) · [联机与部署](docs/HOSTING.md) · [参与开发](CONTRIBUTING.md)

两层共 **17 间展厅和一座花园**。沿途有 124 幅画、16 座立体雕塑、4 幅雕塑图像和 120 个座位。昼夜每 12 分钟轮转一次。浏览器里就能自由走动、看原图、收集印章、互拜回礼、拍 4K 合照。

## 本机开馆

安装 Node.js 24 或更新版本，使用支持 WebGL 2 的浏览器。在项目根目录运行

```sh
npm ci --include=dev
npm run build:web
npm start
```

打开 [展馆正门](http://127.0.0.1:4179/)。也可以直接去 [天使圣殿](http://127.0.0.1:4179/?view=cupola)、[天泉花园](http://127.0.0.1:4179/?view=fountain) 或 [二层的《白衣皮埃罗》](http://127.0.0.1:4179/?work=pierrot)。默认只在本机监听，无需注册、数据库或云服务账号。

**两人试游**　打开两个浏览器窗口。在第一个窗口按 `P`，复制同行链接给第二个窗口打开。走到对方面前，按 `J` 招手，再对准名字按 `F` 行礼。对方在 8 秒内回礼，两只奶蛙会一起亮起光环。跨设备同游请按[局域网说明](docs/HOSTING.md#局域网同游)操作，本机地址只对当前电脑有效。

**离线参观**　运行 `npm run build`，双击项目根目录生成的 `index.html`。画作、模型、字体、动作和声音都在这个文件里，离线版只支持单人。

## 第一次进馆

| 想做什么 | 默认操作 |
| --- | --- |
| 漫游和切换视角 | WASD 移动，鼠标环视，Shift 冲刺，空格跳跃，N 切换视角 |
| 走近看画或坐下 | E 阅读展签，X 入座或起身，M 导览，G 查图录 |
| 和朋友互动 | P 同游，R 动作轮盘，F 膜拜或回礼，T 以下犯上，L 捧腹大笑 |
| 合影留念 | B 取景，K 拍照。多人合照在「同游」里发起 |
| 调整手感 | / 打开设置，可改键、调交互距离和画质。Esc 释放鼠标 |

手机可用摇杆和触控按钮。打开「手札」可以看到六项奇遇的线索，包括笑声传染、招手接力和圣光降临。

## 和朋友一起开馆

| 环境 | 构建命令 | 联机方式 |
| --- | --- | --- |
| 一台电脑或服务器 | `npm run build:web`，再 `npm start` | Node.js + WebSocket，同馆实时同步 |
| 纯静态空间 | `npm run build:static` | 默认单人，可接独立的 WebSocket 服务 |
| 静态站已有 Appwrite | `npm run build:appwrite` | 文档与 Realtime，需另配项目 |
| HTTP 函数和共享数据库 | `npm run build:serverless` | HTTP 同步，配 Turso 或 D1 |
| Worker 和 Durable Objects | `npm run build:worker` | WebSocket，由同一个对象管理访客 |

用 [部署指南](docs/HOSTING.md) 选择入口。只上传相应的网页目录，保留服务端配置和密钥在运行环境中。

## 开发与许可

项目采用 Three.js、原生 JavaScript 和 Web Audio。修改后重新构建，运行 `npm test` 检查游戏逻辑，运行 `npm run test:live` 验证本机联机。更多测试、目录结构和加展流程见 [贡献指南](CONTRIBUTING.md)。

本项目原创程序代码和文档采用 [MIT 许可证](LICENSE)。馆藏、模型、音频、字体和第三方组件各有来源与使用条件。**完整素材仍有待确认的再分发权限**，请在对外提供完整游戏、源码包或站点前核对[素材与依赖说明](THIRD_PARTY.md)和[逐项清单](docs/ASSETS.md)。
