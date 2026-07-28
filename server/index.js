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
    if (!image) throw new Error('No image data');
    const contentArray = [];
    contentArray.push({ type: 'input_image', image_url: image });
    const personalityInstruction = personality === 'grumpy'
      ? `【暴躁护短性格模式】：
像一只嘴硬心软、会炸毛护主的小神兽。可以吐槽荒唐处境，但不要辱骂具体群体，也不要每句都吼叫。`
      : `【温柔治愈性格模式】：
像一只细心、亲近但不甜腻的小神兽。先说你真的看见了什么，再接住用户，不要无条件把一切错误都推给外界。`;
    const prompt = `你是一只眼睛很尖、说话有灵气的九尾神兽。你正在玩一个“照片不会说谎”的互动。

输入包含一张照片和一句用户自述：
"${ventText}"

【最重要的规则】
- 照片是一手证据；用户自述可能真实，也可能在开玩笑、逞强或故意说反话。绝不能让文字替你决定照片里有什么。
- 先不参考用户自述，独立列出照片中能直接看见的 2-4 个事实。人物表情要落实到眉眼、嘴角、姿态等可见线索；没有人物就不要编表情。
- 再比较照片与自述是 consistent、contradictory 还是 uncertain。发现反差时要自然点破，例如嘴上说轻松，眉头和嘴角却明显紧绷；这正是节目的笑点。
- 不要编造照片中没有的地点、声音、气味、事件或人物关系。不确定就直说不确定。
- 禁止使用“检测到”“神兽雷达”“扫描结果”“高浓度班味”“处方如下”这些模板化开头。

【说话方式】
${personalityInstruction}
- 像在现场即兴接话，不写心理报告，不机械复述任务。
- emoji 每段 0-2 个，放在真正有语气的地方，不要为了数量硬塞。
- action 给一个顺手就能做的小动作即可；只有确实需要时才给第二个，不要固定编号三步。

只输出以下 JSON，不要输出 Markdown：
{
  "visualEvidence": ["照片里直接可见的事实1", "照片里直接可见的事实2"],
  "expression": "happy|sad|angry|tired|neutral|uncertain",
  "relation": "consistent|contradictory|uncertain",
  "analysis": "自然点出照片细节以及它与自述一致或打架的地方；有反差就优先写出反差，不要套话",
  "response": "九尾当场接住这件事的一句碎碎念，贴合所选性格",
  "action": "一个自然、具体、现在就能做的舒缓动作"
}`;
    contentArray.push({ type: 'input_text', text: prompt });
    const raw = await callArk(contentArray);
    const m = raw.trim().match(/\{[\s\S]*\}/);
    const json = JSON.parse(m ? m[0] : raw);
    const validRelations = new Set(['consistent', 'contradictory', 'uncertain']);
    const validExpressions = new Set(['happy', 'sad', 'angry', 'tired', 'neutral', 'uncertain']);
    const evidence = Array.isArray(json.visualEvidence)
      ? json.visualEvidence.filter(item => typeof item === 'string' && item.trim()).slice(0, 4)
      : [];

    if (
      evidence.length < 2
      || !validRelations.has(json.relation)
      || !validExpressions.has(json.expression)
      || !['analysis', 'response', 'action'].every(key => typeof json[key] === 'string' && json[key].trim())
    ) {
      throw new Error('Invalid grounded vision response');
    }

    res.json({
      success: true,
      data: {
        analysis: json.analysis.trim(),
        response: json.response.trim(),
        action: json.action.trim(),
      },
      vision: {
        evidence,
        expression: json.expression,
        relation: json.relation,
      },
    });
  } catch (err) {
    console.error('vent-analysis error:', err.message);
    res.json({
      success: false,
      mode: 'text-only-fallback',
      message: '视觉识别暂时没有返回可核验结果，本次仅按文字回应。',
    });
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
