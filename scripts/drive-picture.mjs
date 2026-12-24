/**
 * Takes the picture of Street Shift that its poster uses, which is the game's own car sliding round a corner in its own city.
 * Run it with `node scripts/drive-picture.mjs`, and then `node scripts/posters.mjs street-shift`. It needs Chrome.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const W = 720, H = 960;
/** Where the camera is from the car, in metres: in front, to its right and up. Then what it looks at, the same way. */
const VIEW = { at: [8.3, 4.6, 1.3], look: [0.5, 0, 0.62], fov: 47 };

const server = await createServer({ server: { port: 5290, host: 'localhost' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`${server.resolvedUrls.local[0]}play/drive/?debug&sim=1`);
  await page.waitForSelector('[data-drawn]');
  const webp = await page.evaluate(async ({ W, H, VIEW }) => {
    const { world, scene } = window.drive, city = world.city, cam = scene.camera;
    scene.resize(W, H);
    // South down a road, and then right at a junction with the handbrake on, which has the sun on its nose
    world.put({ x: city.upX[1] - 3, z: city.acrossZ[0] + 12, heading: Math.PI });
    const drive = (s, d) => { for (let t = 0; t < s; t += 1 / 60) { world.step(1 / 120, d); world.step(1 / 120, d); scene.draw(d, 1 / 60, 0); } };
    scene.jump();
    const until = city.acrossZ[1] - 13;
    while (world.z < until) drive(1 / 60, { holding: true, steer: 0, gear: 1, handbrake: 0 });
    const slide = { holding: true, steer: 1, gear: 1, handbrake: 1 };
    drive(0.75, slide);
    scene.follow = () => {
      const s = Math.sin(world.heading), c = Math.cos(world.heading);
      const place = ([ahead, right, up]) => [world.x + s * ahead + c * right, up, world.z - c * ahead + s * right];
      cam.position.set(...place(VIEW.at));
      cam.lookAt(...place(VIEW.look));
      cam.fov = VIEW.fov;
      cam.updateProjectionMatrix();
    };
    scene.draw(slide, 0, 0);
    const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(scene.renderer.domElement, 0, 0, W, H);
    return small.toDataURL('image/webp', 0.92).split(',')[1];
  }, { W, H, VIEW });
  mkdirSync('assets/drive', { recursive: true });
  writeFileSync('assets/drive/slide.webp', Buffer.from(webp, 'base64'));
} finally {
  await browser.close();
  await server.close();
}
