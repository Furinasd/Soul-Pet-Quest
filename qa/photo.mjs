import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// A synthetic photo exercises the real file picker and canvas without personal images.
export async function photoFlow(page, output) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    const sky = ctx.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#466798');
    sky.addColorStop(0.68, '#f0ae86');
    sky.addColorStop(1, '#fdca9d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 480);
    ctx.fillStyle = '#fff3ca';
    ctx.beginPath();
    ctx.arc(200, 185, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#588796';
    ctx.fillRect(0, 320, 640, 160);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await page.locator('#upload').setInputFiles({
    name: 'dusk.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64')
  });
  await page.locator('#ventInput').waitFor();
  assert.match(await page.textContent('#status'), /暖色滤镜/);
  await page.fill('#ventInput', '下班路上，差一点就错过了今天的晚霞。');
  await page.click('#feed');
  const ball = page.locator('#paperBall');
  await ball.hover();
  const { x, y, width, height } = await ball.boundingBox();
  await page.mouse.down();
  await page.mouse.move(x + width / 2, y + height / 2 + 85, { steps: 9 });
  await page.mouse.up();
  await page.locator('#download[href^="data:image/png"]').waitFor();
  assert.match(await page.textContent('#status'), /本地文字回应/);
  const download = page.waitForEvent('download');
  await page.click('#download');
  const file = await download;
  await file.saveAs(output);
  const png = await readFile(output);
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), 800);
  assert.equal(png.readUInt32BE(20), 1620);
  await page.click('#reset');
  assert.equal(await page.getAttribute('#download', 'href'), null);
  assert.equal(await page.inputValue('#ventInput'), '');
  console.log('PASS 上传 → 暖色滤镜 → 发射纸团 → 本地回应 → 下载 800 × 1620 PNG → 重置');
}
