# 静态站联机 · Appwrite

适用于能托管网页、并有 Appwrite 文档数据库与 Realtime 的场馆。玩家共用一座馆，浏览器查询本厅和同行名单，只订阅选中的访客文档。游戏的本地移动、单人看展、收藏和 4K 拍照可独立运行。

运行 `npm run build:appwrite` 生成 `dist-appwrite/`。运行 `npm run package:appwrite` 可另生成联机包。以下路径按解压包说明。

| 目录 | 用途 |
| --- | --- |
| `site/` | 可直接托管的游戏和空白公开配置 |
| `adapter/` | 同游模块及其许可，供其他前端按需接入 |
| `cleanup/` | 可选的过期访客清理函数，独立运行 |

只托管网页目录。`dist-appwrite/` 对应 `site/`。再次构建会保留本机现有的 `appwrite.json`，打包命令则始终使用空白模板。

对外提供完整游戏前，请核对随包的 LICENSE、NOTICE 以及游戏内「作品来源与鸣谢」。部分素材的再分发许可仍待确认。

## 1　准备集合和权限

在 Appwrite 的 Databases 文档接口下建立专用集合，例如 `museum_visitors`。每个标签页对应一份临时文档。添加下列必填的单值属性并等待索引就绪。

| 属性 | 类型 | 索引 | 内容 |
| --- | --- | --- | --- |
| `hall` | Integer，0 到 17 | Key | 展区编号 |
| `party` | String，32 | Key | 同行码摘要，供排序和查询 |
| `spot` | String，16 | Unique | 访客编号，坐下后改为座位编号 |
| `state` | String，160 | 无 | 位置、速度、动作、回礼目标和序号 |

唯一索引负责同时入座时的冲突检测。页面还要按 `$updatedAt` 过滤和排序。使用 v7 协议时要覆盖 18 个展区，同时更新网页、适配器和清理函数。

开启 **Document Security**。集合级只向 Users 开放 Create，不开放 Any 或整组的 Update、Delete。适配器为文档设置项目用户可读、创建者可改和可删。项目内其他会话也能读到位置，请使用独立项目。同行码只影响可见优先级。详细规则见 [Appwrite 集合与文档权限](https://appwrite.io/docs/products/databases/tablesdb/legacy/permissions)。

## 2　填写公开配置

在 Appwrite 的 Web 平台设置中添加站点域名，允许浏览器连接服务的 HTTPS 和 WSS 地址。编辑 `site/appwrite.json`，将下方示例替换为实际的公开标识。

```json
{
  "endpoint": "https://appwrite.example.com/v1",
  "projectId": "museum",
  "databaseId": "exhibition",
  "collectionId": "museum_visitors",
  "allowAnonymousSession": false
}
```

默认用 `Account.get()` 验证已有会话。首次游玩没有会话时，若项目启用了[匿名登录](https://appwrite.io/docs/products/auth/anonymous)并接受创建匿名账号的开销，可将 `allowAnonymousSession` 改为 `true`。没有配置或无法建立会话时，页面保留单人模式。

- 配置文件只放公开 ID 和以 `/v1` 结尾的地址。不要加入凭据、Cookie、API 密钥或查询参数。
- 首页和 `appwrite.json` 保持可更新，带指纹的 `assets/` 可以长期缓存。用空白模板替换配置并刷新页面即可退回单人。
- 此模式的总人数是估算值，动作共鸣取决于实际收到的名单。浏览器无法强制全馆上限或可信计分，需要统一仲裁时使用 Node 或 HTTP 函数版。

## 3　两人试游

两位访客用同一条同行链接入馆。按 `J` 招手，坐同一个位置试试座位互斥，面对面按 `F` 发起膜拜和回礼。走到不同楼层后，同行名单仍应显示对方。再关闭一个页面，检查座位能否重新使用。

打开 `?syncStats=1`，按 `P` 查看本页近 30 秒的同步统计。写入耗时只计到收到响应，看到动作还需等待消息投递和插值。统计不会随同行链接转发。

| 现象 | 建议检查 |
| --- | --- |
| 400 | 字段范围、索引和按 `$updatedAt` 查询的支持情况 |
| 401 或 403 | 项目会话、允许的站点域名、集合与文档权限 |
| 持续出现 429 | 写入和订阅配额。客户端会暂停并降低更新频率后再尝试恢复 |
| 只能间歇看到动作 | WSS 连通性和文档频道。订阅列表应以具体 `documents.<访客编号>` 结尾 |

普通模式最多订阅 10 位附近或同行访客，轻量模式最多 8 位。每个客户端同时最多提交一次位置写入，等待时只保留最新状态。入座、动作和启停可优先占用下一次写入。

## 4　复现负载和延迟

在源码根目录运行以下命令，均使用本机模拟服务或虚拟时钟，不连接实际项目。

```sh
npm run test:appwrite
npm run bench:appwrite
npm run bench:appwrite:live -- --upper --staggered
npm run bench:appwrite:latency
NAIWA_WRITE_MS=150 NAIWA_EVENT_MS=50 npm run bench:appwrite:latency
node tools/appwrite/bows.mjs
```

跨层测试分配 100 位模拟访客。延迟测试把访客分成 30、30、20、20 人四厅，分别观测招手、起步、行走和停稳。默认写入固定延迟为 200 毫秒，写完后再等 100 毫秒投递。两个变量都接受 0 到 1000 的整数毫秒值。这些参数只用于模拟，不代表真实网络。

输出数组依次为样本数、中位数、P95 和 P99。`overshootCm` 记录停步时滑出的厘米数，其余时间量用毫秒。测试不含屏幕刷新或显卡渲染。运行 `npm run package:appwrite` 后可在延迟命令后加 `-- --packed`，核对包里的同游模块。设置 `NAIWA_RELEASE_DIR` 可改用其他压缩包目录。

## 5　可选的过期记录清理

正常离馆时客户端会尝试删除文档。超过 35 秒没有更新的记录会被查询忽略，但仍可能占用唯一座位键。可以按需在 Appwrite Functions 中配置 `cleanup/`。

- 选择 Node.js 运行环境，入口为 `main.mjs`。只使用定时触发，关闭公开执行。配置 `NAIWA_DATABASE_ID` 和 `NAIWA_COLLECTION_ID`。按 [Functions 文档](https://appwrite.io/docs/products/functions/develop) 给动态密钥所需的文档读取范围。
- 每次最多检查 32 条记录。默认只统计符合格式且超过两分钟未更新的文档。先核对目标、`dryRun` 和 `eligible`。
- 确实需要自动回收时，授予相应写入范围并设置 `NAIWA_DELETE_STALE=1`。函数删除前会再次比对时间，复查和删除之间仍有短暂间隔。函数不参与动作传输。

## 6　将同游模块接入其他前端


将 `adapter/visitor.mjs` 和同目录许可证放到自己的项目。它是浏览器 ES 模块，内含 Web SDK 17.0.2。调用前停用旧的全馆位置订阅和定时写入。以下代码展示数据接口，渲染函数和身份初始化由现有项目提供。

```js
import {visit, openAppwrite, peerPose, WAVE, HOMAGE, RETURN_MS, syncStats, track, interpolate} from './visitor.mjs'

const config = await fetch('./appwrite.json', {cache:'no-store'}).then(r => r.json())
const stats = syncStats()
const link = visit({
  pos: player,                  // 持续更新同一个对象，坐标为米，角度为弧度
  party: inviteCode,            // 同伴使用同一条八位同行码
  lite: false,
  stats,
  open: () => openAppwrite(config),
  receive(message) {
    // full 为 true 时移除未出现的旧访客，false 时只合并改变的记录
    for (const row of message.peers) updateVisitor(peerPose(...row), row[9])
    if (message.full) reconcileRoster(message)
  },
  bow: (work, voices) => showChorus(work, voices),
  busy: seat => releaseLocalSeat(seat),
  fail: phase => keepSinglePlayer(phase)
})

waveButton.addEventListener('click', () => link.send(WAVE))
// 对准站在近处的访客时，用同一个动作发起膜拜或回礼
// link.send(HOMAGE, target.id)
statsButton.addEventListener('click', () => console.log(stats.read()))
window.addEventListener('pagehide', () => link.close(), {once:true})
// 切单人或换组时也需要调用 link.close()
```

向访客行礼时，`target.id` 取自 `peerPose(...row).id`，可达 40 位，请保留完整数字。收到 `action === HOMAGE` 时，`recipient` 是收礼者编号，`age` 是已经过去的毫秒数。与完整名单中的自身 `message.id` 对照，在 `RETURN_MS`（8000 毫秒）内匹配双方相反方向的行礼。不要在每次收到名单时重复播放，也不要把它提交给藏品计数回调。

`player` 需提供 `x, z, yaw, pitch, lift, crouched, seat`，站立时座位号为 0。位置和朝向沿用本馆坐标系。膜拜使用作品编号，首次收到完整名单后才能同步。模块还导出 `SIGN`、`LAUGH` 和 `actionTime`。入馆连接期间会暂存最后一次招手、手势或大笑，登录成功后随访客状态发送，保留原始动作进度。已经结束的动作不再发送。若宿主支持中断动作，可传入 `stillPlaying: code => player.action === code`，取消后不会补发。

### 把位移平滑接进已有渲染循环

下面示例只处理位置。保留自己的项目的模型、动作和离馆处理。将 `visitors` 放在调用 `visit()` 之前初始化。收到完整名单时，在 `reconcileRoster` 中同步删除已离开者。项目已有插值时只保留一层，叠加会再次增加延迟。

```js
const visitors = new Map()

function updateVisitor(next, sample) {
  const t = performance.now() / 1000
  let peer = visitors.get(next.id)
  if (!peer) {
    peer = {...next, into: next, from: next, at: t, sample}
    visitors.set(next.id, peer)
  } else {
    if (sample.seq <= peer.sample.seq) return
    track(peer, next, t, 650, sample, canStand)
    peer.seat = next.seat
    peer.friend = next.friend
  }
  // 新动作由现有动画系统播放，用 sample.gesture 去重，next.age 以毫秒计
}

function drawVisitors(frameTimeMs) {
  link.frame() // 本帧已更新 player 后调用，帮助对方更早看到起步和停步
  for (const peer of visitors.values()) {
    interpolate(peer, frameTimeMs / 1000)
    drawModel(peer)
  }
}
```

在每帧更新时调用 `drawVisitors`，传入 `requestAnimationFrame` 的时间戳。用游戏的地面碰撞函数实现 `canStand(x, z, radius)`，返回该点能否容纳指定半径的访客。独立模块没有加载另一份场馆的墙柱数据。暂时无法提供碰撞检测时，可传 `() => false` 关闭向前预测。地图、座位和会合应使用 `peer.into` 中最近确认的坐标。

自定义 `open()` 时返回带有 `enter`、`write`、`leave`、`list`、`subscribe` 的对象。可选的 `readPeers(ids)` 应以一次查询返回最多 10 个文档编号的 `{documents, total}`。总数要准确，完整结果里缺失的编号会被视为已离开。未实现时使用本厅与同行名单补读。
