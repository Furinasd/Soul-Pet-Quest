import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';

delete process.env.ARK_TOKEN;
const { default: app } = await import('../api/index.js');
let server;
let base;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  const closed = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await closed;
});

test('首页与拍立得可单独访问，配置及源码留在服务端', async () => {
  for (const page of ['/', '/vent.html']) {
    assert.match(await (await fetch(base + page)).text(), /赛博拍立得/);
  }
  for (const path of ['/app.js', '/vent.js', '/characters/灵宠-九尾.png', '/scenes/bg_warm_room.png']) {
    assert.equal((await fetch(base + path)).status, 200, path);
  }
  for (const path of ['/.env.local', '/server/index.js', '/.git/config']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
});

test('不开摄像头也能从 NPC 对话走到猜谜和结局', async () => {
  const get = async path => (await fetch(base + path)).json();
  const { npcs, fallback } = await get('/api/npcs');
  assert.ok((await get('/api/intro')).lines.length);
  assert.equal(fallback.length, 3);
  assert.deepEqual(npcs['wine glass'], npcs.cup);
  assert.deepEqual(npcs.couch, npcs.chair);
  for (const npc of fallback) {
    const dialog = await get('/api/dialog/' + npc.class);
    assert.ok(dialog.lines.length);
    assert.equal(dialog.clue, npcs[npc.class].clue);
  }
  assert.equal((await fetch(base + '/api/dialog/unknown')).status, 404);
  assert.ok((await get('/api/riddle')).prompt);
  for (const [answer, expected] of [['月亮', false], ['微笑', true]]) {
    const response = await fetch(base + '/api/guess', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer })
    });
    assert.equal((await response.json()).correct, expected);
  }
  assert.ok((await get('/api/ending')).dialog.lines.length);
});

test('无密钥时明确告知客户端使用本地效果', async () => {
  for (const api of ['/api/style-transfer', '/api/vent-analysis']) {
    const response = await fetch(base + api, { method: 'POST' });
    assert.equal(response.status, 503);
    const result = await response.json();
    assert.equal(result.success, false);
    assert.equal(result.mode, 'local');
  }
});
