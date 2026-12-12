# 灵宠寻踪 · Soul Pet Quest

一只九尾，两种和现实世界打交道的玩法。**捉迷藏**把桌边的杯子、椅子和人变成线索。**赛博拍立得**让你把一句烦恼揉成纸团，弹给九尾，拿回一张可以保存的照片。

[玩捉迷藏](https://soul-pet-quest.vercel.app/) · [直达赛博拍立得](https://soul-pet-quest.vercel.app/vent.html) · [版本说明](CHANGELOG.md) · [原片实验 #2](https://github.com/Furinasd/Soul-Pet-Quest/pull/2)

<p>
  <img src="docs/screenshots/home.png" width="30%" alt="灵宠解忧馆的两个入口">
  <img src="docs/screenshots/clues.png" width="30%" alt="与人灵、杯灵和椅灵对话后收集到的三条线索">
  <img src="docs/screenshots/polaroid.png" width="32.4%" alt="用测试图生成的九尾拍立得">
</p>

上图来自本分支的本地运行。线上地址跟随生产部署，旧菜单里「表情分析」对应拍立得。试拍可以用风景照片和虚构句子，先别放入人脸、住址等私人信息。

## 五分钟拆开试玩

需要 Node.js 22.9+ 和 npm。默认无需模型账号。

```sh
npm ci
npm run dev
```

| 打开 | 试一次 | 可以复用的部分 |
| --- | --- | --- |
| [首页](http://127.0.0.1:8000/) → 捉迷藏模式 | 对准桌椅，或拒绝摄像头使用随机场景。点亮居民，点气泡读完对话，按线索猜谜 | 物体框与屏幕映射、可点击区域、三位居民的对话与线索 |
| [赛博拍立得](http://127.0.0.1:8000/vent.html) | 上传照片，写一句话，点「揉成纸团」，下拉再松手。点「下载 PNG」保存成片 | 文件上传与相机取景、纸团手势、Canvas 排版与导出 |

开发服务默认仅监听本机。可通过 `PORT` 改端口。摄像头需要浏览器授权，在其他设备上调试请使用 HTTPS。改服务端可用 `npm run dev` 自动重启，改页面后刷新即可。

## 复用路线

**把一件物品变成角色。** [server/npcs.js](server/npcs.js) 定义居民、对话、谜题和结局。浏览器按需加载 TensorFlow.js 和 COCO-SSD，识别画面后由 [public/app.js](public/app.js) 的 `getVideoMapper` 与 `createHitZone` 定位角色。杯子和酒杯共用杯灵，椅子和沙发共用椅灵。相机不可用时，`placeFallbackObjects` 从同一份配置取角色。要换谜底，记得同步检查页面中的反馈文案和离线猜谜分支。

**单独拿走拍立得。** 从 [vent.html](public/vent.html)、[vent.css](public/vent.css)、[vent.js](public/vent.js) 和 [characters](public/characters/) 开始。先改 `drawReceipt` 的标题、相片裁切和留白，生成一张 800 × 1620 的 PNG。需要预设场景时一并保留 [scenes](public/scenes/) 和 [服务端接口](server/index.js)。页面中的返回按钮指向根路径，迁移时记得改目的地。

| 能力 | 默认本地启动 | 启用服务端模型 |
| --- | --- | --- |
| 相片 | 保留照片，叠加暖色滤镜 | 识别室内、街景或花园，再从三张现有插画中匹配一张 |
| 回信 | 用输入文字选择本地预写回应 | 将照片、文字和所选性格发给方舟，生成本次回应 |
| 导出 | 浏览器绘制、下载 PNG | 同样在浏览器绘制 |

想始终保留原片，可对照 [#2](https://github.com/Furinasd/Soul-Pet-Quest/pull/2) 的另一版交互。研究从文字到视觉参数的思路，可读[设计笔记](docs/TEXT-EMOTION-VISUAL-PARAMETER-PIPELINE.md)，其中也包含尚未实现的设想。

## 模型与数据

- 拍立得页面会向当前站点的 `/api/style-transfer` 和 `/api/vent-analysis` 提交照片或文字。已部署站点的服务配置可能与本机不同。
- 本地默认不填密钥，两个接口用 HTTP 503 和 `mode: local` 告诉页面使用本地效果。需要模型时在根目录的 `.env.local` 设置服务端 `ARK_TOKEN`，可选 `ARK_MODEL`。不要将令牌放进前端或提交到 Git。
- AR 识别在浏览器端完成，首次识别需要下载模型。浏览器本地存储记录本轮进度。Vercel 用 [api/index.js](api/index.js) 导出同一套 Express 服务，[vercel.json](vercel.json) 分流静态页面与 API。

## 验证

`npm test` 检查两个入口、素材、NPC 对话、猜谜、结局和无密钥响应。`npm run test:browser` 在无相机、无模型配置下打通两条真实页面流程，并在 `output/` 留下实测图。可指定 `CHROME_PATH`，或执行 `npx playwright install chromium`。

真机验收另看相机权限、竖屏物体框位置、弱网时的随机场景和真实模型回信。浏览器测试用合成的日落图，不会读取个人相册。
