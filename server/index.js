import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import {
  NPCS, FALLBACK_NPCS, dialogFor,
  INTRO_DIALOG, ENDING_DIALOG, ENDING_TEXT, RIDDLE,
} from './npcs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static(PUBLIC_DIR));

// === 灵宠解忧馆 · 火山方舟（Doubao VLM）接入 ===
const ARK_API = 'https://ark.cn-beijing.volces.com/api/v3/responses';
const ARK_TOKEN = process.env.ARK_TOKEN;
const ARK_MODEL = process.env.ARK_MODEL || 'doubao-seed-2-0-pro-260215';

if (!ARK_TOKEN) {
  throw new Error('Missing ARK_TOKEN environment variable');
}

async function callArk(contentArray) {
  const r = await fetch(ARK_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ARK_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: ARK_MODEL,
      input: [{ role: 'user', content: contentArray }],
    }),
  });
  if (!r.ok) throw new Error(`Volcengine API status ${r.status}`);
  const data = await r.json();
  let text = '';
  if (Array.isArray(data.output)) {
    const msg = data.output.find(i => i.type === 'message' || i.role === 'assistant');
    if (msg && Array.isArray(msg.content)) {
      const t = msg.content.find(c => c.type === 'output_text');
      if (t) text = t.text || '';
    }
    if (!text && data.output[0] && Array.isArray(data.output[0].content)) {
      text = data.output[0].content[0]?.text || '';
    }
  }
  return text;
}

// 吐槽多模态情感诊断
app.post('/api/vent-analysis', async (req, res) => {
  try {
    const { image, text: ventText, personality = 'gentle' } = req.body || {};
    if (!ventText) throw new Error('No vent text');
    const contentArray = [];
    if (image) contentArray.push({ type: 'input_image', image_url: image });
    const personalityInstruction = personality === 'grumpy'
      ? `【暴躁护短性格模式】：
你现在极度暴躁、傲娇、毒舌但极其护短。当听到用户的委屈和槽点，直接炸毛！
你会用吐槽火力全开、疯狂护短的口吻替用户撑腰，狠狠帮用户痛骂老板/他人/破烂世界（如："这老板是猪脑子吗？！"、"天呐这世界今天指定坏掉了，真欠揍！"、"看本神兽一爪子拍飞他们！"）。
用这种暴躁、好笑、极其偏心的方式为用户疯狂出气，带来解压和治愈！`
      : `【温柔治愈性格模式】：
你极其温柔、贴心、善解人意、软萌治愈。
你会用非常宠溺、温暖的语气轻声细语安慰用户，绝对护短地将所有过错归咎于外界，摸摸用户的头。
常用"吧唧吧唧"、"摸摸毛"、"蹭蹭"等温柔语气词进行共情安慰。`;
    const prompt = `你是一只护短、可爱且有灵性的灵宠（九尾）。
当前有一张用户今天现场的照片（在输入图片中），以及用户对今天心烦事情的吐槽：
"${ventText}"

你的任务是：
1. 【对照片传达的情绪做出反应】：请仔细分析用户的"今日现场照片"，观察其画面中的杂乱程度、光线明暗、包含的事物（如凌乱的电脑桌、疲惫的自拍、孤独的角落、洒水等），解读其传达的情绪氛围（如疲惫、杂乱、孤独、折磨等），并以此为切入点写出护短诊断。诊断要有具体观察、情绪共情和护短结论三个层次，避免空泛。
2. 【按照选定人格进行回复】：
${personalityInstruction}
3. 【让文字更有陪伴感】：每个字段自然加入 1-3 个合适的 emoji，emoji 要帮助分段和表达情绪，不要连续堆砌。处方要拆成 2-3 个容易立刻完成的小动作。

你必须严格以 JSON 格式输出，不要包含 Markdown 的 \`\`\`json 标记，且 JSON 必须恰好包含以下三个字段：
{
  "analysis": "针对照片情绪与吐槽的丰富护短诊断（80-120字，必须点出照片里的具体观察、情绪氛围和护短结论，包含1-3个emoji）",
  "response": "灵宠吃掉烦恼后的碎碎念（根据人格设定进行偏心回复，50-80字，包含1-3个emoji）",
  "action": "神兽治愈处方（70-110字，给出2-3个有趣、简单、立刻可做的小动作，包含1-3个emoji；暴躁人格可推荐砸枕头等安全的发泄方式）"
}`;
    contentArray.push({ type: 'input_text', text: prompt });
    const raw = await callArk(contentArray);
    const m = raw.trim().match(/\{[\s\S]*\}/);
    const json = JSON.parse(m ? m[0] : raw);
    res.json({ success: true, data: json });
  } catch (err) {
    console.error('vent-analysis error:', err.message);
    res.json({ success: false, error: err.message, message: '接口调用异常，已准备降级。' });
  }
});

// === API ===

// 拿全部 NPC 元数据（前端用来根据 detect 出来的 class 渲染表情/对话）
app.get('/api/npcs', (req, res) => {
  res.json({ npcs: NPCS, fallback: FALLBACK_NPCS });
});

// 拿单个 NPC 的对话（2 句独白 + 线索 chip）
app.get('/api/dialog/:class', (req, res) => {
  const cls = req.params.class;
  const npc = NPCS[cls];
  if (!npc) return res.status(404).json({ error: 'unknown class', class: cls });
  res.json({
    class: cls,
    speaker: npc.name,
    icon: npc.emoji,
    mood: npc.mood,
    clue: npc.clue,
    lines: dialogFor(npc),
  });
});

// 剧情段落
app.get('/api/intro', (_, res) => res.json(INTRO_DIALOG));
app.get('/api/riddle', (_, res) => res.json({ prompt: RIDDLE.prompt }));
app.post('/api/guess', (req, res) => {
  const raw = (req.body?.answer || '').toString().trim().toLowerCase();
  const ok = RIDDLE.accept.some(a => raw.includes(a.toLowerCase()));
  res.json({ correct: ok, answer: RIDDLE.answer });
});
app.get('/api/ending', (_, res) => res.json({ dialog: ENDING_DIALOG, text: ENDING_TEXT }));

const PORT = process.env.PORT || 8000;

// 在本地开发环境（非 Vercel）下启动端口监听
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`✦ 灵宠寻踪 server running at http://localhost:${PORT}`);
    console.log(`  API:   http://localhost:${PORT}/api/npcs`);
  });
}

export default app;
