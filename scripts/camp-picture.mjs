/**
 * Takes the picture of Boot Camp that its poster uses, which is the game's own recruit jumping the log.
 * Run it with `node scripts/camp-picture.mjs`, and then `node scripts/posters.mjs boot-camp`. It needs Chrome.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const W = 720, H = 960;
/** The camera and what it looks at, in metres from the recruit's place on the ground. */
const VIEW = { at: [0.95, 0.72, 2.75], look: [0.05, 0.95, 0], fov: 52 };
/** How high the jump is, and what is where: [kind, across, how far behind]. Below 0 is in front. */
const HIGH = 0.6, THINGS = [['log', 0, 0.15, true], ['tank', 0, 9, true], ['sandbags', 2.2, 5.5, false], ['wall', -2.2, 17, false], ['wall', 0, 17, false]];

const server = await createServer({ server: { port: 5291, host: 'localhost' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => { throw e; });
  await page.goto(`${server.resolvedUrls.local[0]}play/camp/?debug&sim=1&course=5`);
  await page.waitForSelector('[data-drawn]');
  const webp = await page.evaluate(async ({ W, H, VIEW, HIGH, THINGS }) => {
    const { world, scene } = window.camp, cam = scene.camera, draw = scene.draw.bind(scene), look = cam.lookAt.bind(cam);
    scene.draw = () => {}; // the page's own loop
    scene.resize(W, H);
    Object.assign(world, { z: 40, x: 0, lane: 1, y: HIGH });
    world.course.tags = [];
    world.course.things = THINGS.map(([kind, x, behind, wide], i) => ({ id: 9000 + i, kind, x, z: 40 + behind, wide, swing: 0, rolling: false, done: false }));
    // The recruit turns round to run at the camera, so that the sun and the camp are where they always are.
    scene.man.all.rotation.y = Math.PI + 0.5;
    const [x, y, z] = VIEW.look;
    cam.fov = VIEW.fov;
    cam.updateProjectionMatrix();
    cam.lookAt = () => { cam.position.set(VIEW.at[0], VIEW.at[1], VIEW.at[2] - 40); look(x, y + HIGH * 0.6, z - 40); };
    for (let i = 0; i < 60; i++) draw(1 / 30, 1);
    for (const p of scene.puffs) p.age = 1;
    const b = scene.man.bones;
    b.hips.rotation.set(-0.2, 0, -0.1);
    b.waist.rotation.set(-0.12, -0.12, 0.06);
    b.head.rotation.set(0.16, -0.22, 0.05);
    b.legL.rotation.set(1.75, 0, -0.12); b.shinL.rotation.x = -1.45;
    b.legR.rotation.set(-0.45, 0, 0.1); b.shinR.rotation.x = -1.3;
    b.armL.rotation.set(-0.7, 0, -0.45); b.foreL.rotation.x = 1.35;
    b.armR.rotation.set(1.25, 0, 0.3); b.foreR.rotation.x = 1.15;
    scene.renderer.render(scene.scene, cam);
    const small = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(scene.renderer.domElement, 0, 0, W, H);
    return small.toDataURL('image/webp', 0.92).split(',')[1];
  }, { W, H, VIEW, HIGH, THINGS });
  mkdirSync('assets/camp', { recursive: true });
  writeFileSync('assets/camp/jump.webp', Buffer.from(webp, 'base64'));
} finally {
  await browser.close();
  await server.close();
}
