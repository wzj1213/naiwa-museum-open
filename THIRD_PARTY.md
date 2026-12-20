# 素材与依赖

[回到首页](README.md) · [逐项清单](docs/ASSETS.md) · [原始出处](src/credits.json) · [项目许可证](LICENSE)

本项目原创代码与文档采用 MIT。独立素材、录音、字体、第三方代码以及素材中涉及的形象和作品权利分别处理。游戏内可在「馆藏图录 → 作品来源与鸣谢」查看各自的出处和许可文本。

用 `npm run review:assets` 可生成离线核对页，筛选并导出当前范围的 CSV 表格，详见[核对说明](CONTRIBUTING.md#离线核对素材)。

## 再分发前要核对的内容

完整游戏保留了 **97 项需要补充授权依据的来源**。这个数字按来源记录统计，含异本、模型和录音，不等于展品数量。部分文件有缩略图、重新编码的副本、重绘或衍生模型，见 [逐项文件对应表](docs/ASSETS.md)。

| 来源 | 数量 | 需要确认的范围 |
| --- | ---: | --- |
| [Neta · 奶蛙百科](https://neta.art/w/26a32a63-6a42-4a67-80ce-5c6ed8461591) | 71 | 图像及异本的作者、展出、改编与再分发权限 |
| [Naiwa Hub · 名画与艺术二创](https://naiwahub.com/zh/topics/art-remix) | 22 | 逐件核对原始出处及许可，包括《白衣皮埃罗》等的重绘和预览 |
| [Naiwa Hub · 三维模型](https://naiwahub.com/zh/assets/3d-models) | 3 | 奶天使、奶蛙、奶神的预览和 GLB 文件，以及表面修整、合模和压缩版本 |
| [MemeBako · 网络笑声](https://memebako.com/meme/nailong/laugh) | 1 | `assets/audio/laughter.mp3` 节选约 3.7 秒，录音权利人和随游戏分发许可待核实 |

[Naiwa Hub 使用条款](https://naiwahub.com/zh/terms) 说明了投稿许可和第三方权利的范围。部分网站提供在线展示、下载或二创入口。就本清单的用途而言，仍需能够覆盖具体文件和拟议分发方式的依据。即使是以古典艺术为蓝本的作品，也请核对本次使用的版本。

核对时，记录作品编号、许可提供者、依据链接、适用版本和允许用途。涉及个人联系资料的授权文件宜单独保管。如果需要更换内容，同时检查 `art/editions/`、`assets/arrival/`、`assets/model/`、`preview/` 和生成文件。重新构建离线包与站点，检查旧压缩文件和缓存。对外提供完整源码、试玩站、安装包或截图前也应考虑图中出现的素材。

## 已有上游许可记录的馆藏

项目引用了 [NaiWa-Wallpaper](https://github.com/Nailong-Studio/NaiWa-Wallpaper) 中的 51 项素材。该项目在[上游清单](https://raw.githubusercontent.com/Nailong-Studio/NaiWa-Wallpaper/main/assets.json)中按文件记录许可。[本地摘录](licenses/wallpaper.json)保存匹配的路径、来源、上游表述和本地文件的 SHA-256。部分本地图片已转码，校验值只对应本地版本。

| 上游记录的来源 | 数量 | 随附声明 |
| --- | ---: | --- |
| 奶蛙艺术圣殿 | 28 | [NaiWa-Wallpaper · MIT](licenses/NaiWa-Wallpaper.txt) |
| nit5607/naiwa-art-style | 22 | [naiwa-art-style · MIT](licenses/naiwa-art-style.txt) |
| WencueCryforme/NaiWa-Universe | 1 | [NaiWa-Universe · MIT](licenses/NaiWa-Universe.txt) |

以上只记载上游声明。再次使用相应文件应保留相关声明，并核实适用版本及第三方权利。不要从仓库根目录的代码许可推断整组图片的使用条件。

## 展馆制作

- 展厅、花园、动作与部分造像使用程序建模。主殿天使参考「天使模式」表情。`prayer.bin` 和 `relief.bin` 是几何和明暗数据。楼上雕塑预览来自馆内造像。手部由程序生成。管风琴和钟声由浏览器合成。
- [场景创作记录](src/materials.json) 保存部分石材、装饰、壁画和天使概念图的生成说明。[重绘记录](src/editions.json) 保存 12 幅画的图像生成提示词。重绘保留采集版对照，仍应核对参考作品。截图、轮盘小像和预览图按画面所含内容一并核查。
- [材质清单](src/finishes.json) 记录木材、皮革、石材及金属的资源编号和作者。它们来自 [Poly Haven](https://polyhaven.com/license) 和 [ambientCG](https://docs.ambientcg.com/license/)，上游标注 CC0。天空取材自 [Waterkloof Farm](https://polyhaven.com/a/waterkloof_farm)。
- `assets/fonts/` 包含 [Cinzel](licenses/Cinzel.txt) 与 [Noto Serif SC](licenses/Noto-Serif-SC.txt) 字体文件，适用 SIL Open Font License 1.1。

## 程序依赖

| 组件 | 用途 | 许可 |
| --- | --- | --- |
| [Three.js](licenses/Three.txt) | 三维渲染、几何与资源加载 | MIT |
| [meshoptimizer](licenses/Meshoptimizer.txt) | 网格简化、压缩与解码 | MIT |
| [ws](https://github.com/websockets/ws) | Node WebSocket 服务及测试 | MIT，Node 运行包在 `node_modules/ws/LICENSE` 保留声明 |
| [Appwrite Web SDK](https://github.com/appwrite/sdk-for-web) | 可选的文档与 Realtime 适配器 | BSD-3-Clause，使用该适配器的构建随附 SDK 许可 |
| [@tursodatabase/serverless](https://www.npmjs.com/package/@tursodatabase/serverless) | 可选 HTTP 函数数据库驱动 | MIT，按锁文件安装 |
| [esbuild](https://esbuild.github.io/) · [Playwright Core](https://playwright.dev/) | 构建与浏览器测试 | 分别为 MIT 和 Apache-2.0 |

版本和安装来源以 [package-lock.json](package-lock.json) 为准。源代码安装的依赖保留各自许可证。只想检查清单时可在项目根目录运行 `npm run check:assets`。这条命令只核对文件、记录和引用，不能判断某项授权是否有效。
