# 灵宠寻迹（Soul Pet Quest）

一个结合浏览器摄像头、轻量 AR 识别和多模态 AI 的 Web 互动体验 MVP。用户可以在现实环境中寻找“灵宠”，也可以拍照并倾诉当天的烦恼，由灵宠生成一份带有插画感的解忧结果。

## 项目定位

项目包含两条主要体验链路：

1. **捉迷藏模式**：调用浏览器摄像头和 COCO-SSD 识别常见物体，为物体叠加灵宠、对话和线索，完成寻找灵宠的互动任务。
2. **表情分析模式**：拍摄或上传照片，输入一段倾诉文本，选择灵宠性格，由 Doubao VLM 生成分析、回应和可执行的放松建议，并通过 Canvas 生成可下载的“解忧拍立得”。

AI 仅用于理解输入和生成文案；场景映射、交互流程、NPC 配置和本地降级结果由程序控制。

## 技术栈

- 前端：原生 HTML、CSS、JavaScript、Canvas
- 识别：TensorFlow.js、COCO-SSD（浏览器端加载）
- 服务端：Node.js、Express 4
- 多模态模型：火山方舟 / Doubao VLM
- 部署：Vercel（通过 `vercel.json` 将 API 和静态资源分流）
- 状态：MVP 阶段，暂无数据库，主要状态保存在浏览器页面中

## 目录结构

```text
mood/
├─ api/
│  └─ index.js              # Vercel Serverless 入口
├─ public/
│  ├─ index.html             # 捉迷藏模式入口
│  ├─ app.js                 # AR 识别、任务流程和 NPC 互动
│  ├─ styles.css             # 捉迷藏模式样式与动画
│  ├─ vent.html              # 表情分析模式入口
│  ├─ vent.js                # 拍照、倾诉、AI 结果和 Canvas 生成
│  ├─ vent.css               # 表情分析模式样式
│  ├─ characters/            # 灵宠素材
│  ├─ scenes/                # 场景背景素材
│  └─ videos/                # 页面视频素材
├─ server/
│  ├─ index.js               # Express 服务、静态资源和 AI API
│  └─ npcs.js                # NPC、对话、谜题和结局配置
├─ TEXT-EMOTION-VISUAL-PARAMETER-PIPELINE.md
│                             # 情绪语义到视觉参数的设计说明
├─ package.json
└─ vercel.json
```

## 本地运行

### 环境要求

- Node.js 20.6 或更高版本（项目使用 Node 的 `--env-file` 参数）
- npm
- 如需使用 AI 功能，需要可访问火山方舟 API 的 `ARK_TOKEN`

### 安装依赖

```bash
npm install
```

### 配置环境变量

在项目根目录创建 `.env.local`：

```env
ARK_TOKEN=你的火山方舟访问令牌
ARK_MODEL=doubao-seed-2-0-pro-260215
PORT=8000
```

`.env.local` 已加入 Git 忽略规则，不应提交到仓库。

### 启动开发服务

```bash
npm run dev
```

或使用普通启动模式：

```bash
npm start
```

启动后访问：

- 首页：<http://localhost:8000/>
- 表情分析模式：<http://localhost:8000/vent.html>
- NPC API：<http://localhost:8000/api/npcs>

首次使用捉迷藏模式时，浏览器可能请求摄像头权限。拒绝权限时，页面会使用降级背景继续运行基础流程。

## API 概览

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| `GET` | `/api/npcs` | 获取 NPC 元数据和降级配置 |
| `GET` | `/api/dialog/:class` | 获取指定物体类别对应的 NPC 对话 |
| `GET` | `/api/intro` | 获取开场对话 |
| `GET` | `/api/riddle` | 获取最终谜题 |
| `POST` | `/api/guess` | 提交谜题答案，JSON body 为 `{ "answer": "..." }` |
| `GET` | `/api/ending` | 获取结局对话和结局文案 |
| `POST` | `/api/style-transfer` | 根据图片识别 `room`、`street` 或 `garden` 场景 |
| `POST` | `/api/vent-analysis` | 根据图片、倾诉文本和性格生成解忧结果 |

表情分析接口的请求字段为：

```json
{
  "image": "data:image/jpeg;base64,...",
  "text": "今天有点累，事情很多。",
  "personality": "gentle"
}
```

其中 `image` 可选，`text` 必填，`personality` 支持 `gentle` 和 `grumpy`。

## 降级与失败处理

- 摄像头不可用时，捉迷藏模式使用预设背景。
- 场景分析失败时，表情分析模式回退到室内场景。
- 解忧 AI 请求失败或返回格式不符合 JSON 约定时，前端使用本地固定样例。
- 前端会对高风险关键词先做本地判断，并显示安全提示，不继续普通娱乐化回复。

这些降级策略用于保证演示流程可完成，不代表 AI 结果具备医疗诊断或心理咨询效力。

## Vercel 部署

`vercel.json` 已配置：

- `/api/*` → `api/index.js`
- 其他路径 → `public/`

部署时需要在 Vercel 项目环境变量中配置 `ARK_TOKEN`，并按需配置 `ARK_MODEL`。不要把令牌写进前端代码、静态资源或 Git 提交历史。

## 已知限制

- COCO-SSD 和字体目前通过外部 CDN 加载，完全离线时捉迷藏模式的识别能力会受影响。
- 当前没有用户账号、数据库、历史记录或服务端会话。
- AI 输出依赖模型响应格式，服务端目前通过正则提取 JSON，生产环境建议进一步引入 schema 校验和超时/限流。
- 视觉效果和交互以移动端浏览器为主要目标，桌面端体验需要继续适配。

## 开发说明

新增或修改功能时，优先保持以下边界：

- `public/app.js` 负责捉迷藏模式的页面交互和识别流程。
- `public/vent.js` 负责表情分析模式的输入、动画和结果渲染。
- `server/index.js` 负责 API、模型调用和服务端降级。
- `server/npcs.js` 负责可配置的 NPC 与剧情数据。

情绪视觉参数的后续设计见 [`TEXT-EMOTION-VISUAL-PARAMETER-PIPELINE.md`](./TEXT-EMOTION-VISUAL-PARAMETER-PIPELINE.md)。

## 免责声明

本项目是创意互动体验原型。AI 生成的内容仅用于娱乐和情绪表达，不构成医疗、心理或其他专业建议。出现紧急安全风险时，请优先联系身边可信任的人和当地紧急服务。
