// 개발용 에셋 미리보기 (배포에는 포함되지 않음)
import * as THREE from 'three';
import { load, skinned, piece, pieceNames, clips, preload, CORE_ASSETS } from '../engine/assets';
import { Avatar, GRIP, type Anim } from '../char/avatar';
import { JOBS } from '../data';
import { WEAPON_LOOKS } from '../char/weapons';
import { Batcher, buildHouse } from '../world/kit';

const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping;
r.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9ab0c8);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445533, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(5, 10, 6); sun.castShadow = true; scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x6a7a55 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const q = new URLSearchParams(location.search); const mode = q.get('m') || 'chars';
const mixers: THREE.AnimationMixer[] = [];
(window as any).ready = false;

async function main() {
  await preload(CORE_ASSETS, () => {});
  const C = await clips();
  const avatars: Avatar[] = [];
  if (mode === 'wsize') {
    const g = await load('weapons.glb');
    for (const c of g.scene.children) { const b = new THREE.Box3().setFromObject(c); const sz = b.getSize(new THREE.Vector3()); console.log(c.name, 'size', sz.toArray().map(v => v.toFixed(2)).join(' '), 'min', b.min.toArray().map(v => v.toFixed(2)).join(' ')); }
    (window as any).ready = true; return;
  }
  if (mode === 'looks') {
    // ?m=looks&w=job.idx&a=combat&t=0.3 : 그 무기의 모든 모양을 한 줄로
    const J = JOBS as any;
    const w = (q.get('w') || 'warrior.0').split('.');
    const wd = J[w[0]].weapons[+w[1]];
    const n = WEAPON_LOOKS[wd.kind as keyof typeof WEAPON_LOOKS].length;
    const anims = (q.get('as') || q.get('a') || 'combat').split(',');
    const cols = n * anims.length;
    let i = 0;
    for (const a of anims) for (let k = 0; k < n; k++, i++) {
      const av = new Avatar({ model: 0, hair: '', skin: '', outfit: '', height: 1 } as any, 'human');
      av.setWeapon(wd, k);
      av.root.position.x = (i - (cols - 1) / 2) * 1.5;
      av.root.rotation.y = Number(q.get('yaw') || 0.6);
      av.play(a as Anim, true);
      av.update(Number(q.get('t') || 0.3));
      scene.add(av.root); avatars.push(av);
    }
    cam.position.set(0, 1.4, Number(q.get('cz') || cols * 1.6 + 2)); cam.lookAt(0, 1.0, 0);
    r.render(scene, cam); (window as any).ready = true;
    return;
  }
  if (mode === 'grip') {
    for (const k of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const) if (q.get(k) !== null) (GRIP as any)[k] = Number(q.get(k)) * (k.startsWith('r') ? Math.PI : 1);
    const J = JOBS as any;
    const w = (q.get('w') || 'warrior.0').split('.');
    const anims = (q.get('as') || 'combat,run,attack1,attack2,attack3,idle').split(',');
    const ts = (q.get('ts') || '0.3,0.3,0.25,0.25,0.3,0.3').split(',').map(Number);
    const variants = q.get('v') ? q.get('v')!.split(';').map(x => x.split(',').map(Number)) : null;
    const list = variants ? variants.map(() => anims[0]) : anims;
    list.forEach((a, i) => {
      if (variants) { GRIP.rx = variants[i][0] * Math.PI; GRIP.ry = variants[i][1] * Math.PI; GRIP.rz = variants[i][2] * Math.PI }
      const av = new Avatar({ model: 0, hair: '', skin: '', outfit: '', height: 1 } as any, 'human');
      av.setWeapon(J[w[0]].weapons[+w[1]]);
      av.root.position.x = (i - (list.length - 1) / 2) * 1.9;
      av.root.rotation.y = Number(q.get('yaw') || 0.9);
      av.play(a as Anim, true);
      av.update(ts[i] ?? 0.3);
      scene.add(av.root); avatars.push(av);
    });
    cam.position.set(0, 1.5, Number(q.get('cz') || 9.5)); cam.lookAt(0, 1.0, 0);
    if (q.get('axes')) for (const a of avatars) a.handR?.add(new THREE.AxesHelper(0.3));
    r.render(scene, cam); (window as any).ready = true;
    return;
  }
  if (mode === 'dress') {
    const L = (o: any) => ({ model: 0, hair: '#3b2a20', skin: '#f2d2bc', outfit: '#ffffff', height: 1, body: 'm', style: 'ranger', hairStyle: 2, ...o });
    const sets: Record<string, any[]> = {
      base: [L({}), L({ acc: { hat: 1 } }), L({ body: 'f', hairStyle: 0, acc: { hat: 1 } }), L({ body: 'f', hairStyle: 1, style: 'peasant' })],
      face: [L({}), L({ face: { eyeSize: 1, eyeTilt: 1, mouthW: -1, smile: 1, jaw: -1, chin: 1, noseSize: -1 } }), L({ face: { eyeSize: -1, eyeTilt: -1, mouthW: 1, smile: -1, jaw: 1, chin: -1, noseSize: 1, browTilt: 1, browThick: 1, lip: 1 } }),
        L({ body: 'f', hairStyle: 0, eye: { color: '#3f6fb0' }, makeup: { lip: '#c2414e', lipA: 0.8, blush: 0.6, shadow: '#8a5a9a', shadowA: 0.6, mark: 4, markColor: '#b0201a' }, face: { eyeSize: 1, eyeTilt: 0.6 } }),
        L({ body: 'f', hairStyle: 1, eye: { color: '#b0302a', slit: true, glow: true }, makeup: { freckles: 1, mark: 2, markColor: '#1a2a6a' } })],
      acc: [L({ acc: { hat: 2, ear: 1, deco: 1 }, colors: { acc: '#5a2a2a' } }), L({ acc: { hat: 3, deco: 2 }, colors: { acc: '#3a3a8a' } }), L({ body: 'f', hairStyle: 4, acc: { hat: 5, ear: 2, deco: 3, tie: 1 } }), L({ body: 'f', hairStyle: 3, acc: { hat: 6, tie: 3, ear: 3 } }), L({ hairStyle: 3, acc: { tie: 2, hat: 4, deco: 4 }, colors: { acc: '#b0302a' } }), L({ body: 'f', hairStyle: 2, acc: { tie: 4, hat: 8, hat2: 0 } })],
      parts: [L({ parts: { top: 'peasant', arms: 'ranger', legs: 'ranger', feet: 'peasant' }, colors: { top: '#c8d8ff', legs: '#9aa0aa' } }), L({ style: 'peasant', acc: { pauldron: true, belt: true }, colors: { top: '#ffd0c8' } }), L({ body: 'f', parts: { top: 'ranger', legs: 'peasant' }, acc: { bracer: false, pauldron: false } })],
      knight: [L({ body: 'f', style: 'peasant', hairStyle: 1, hair: '#d9b46a', skin: '#ffe9dc', height: 1.04, acc: { pauldron: true, bracer: true, belt: true, deco: 5 }, colors: { top: '#d8dde8', legs: '#3a4258', acc: '#2a5cb0' } }), L({ acc: { deco: 5 }, colors: { acc: '#8a1a1a' } })],
      body: [L({ bodyS: { build: -1 } }), L({ bodyS: { build: 1 } }), L({ bodyS: { shoulder: 1 } }), L({ bodyS: { head: 1 } }), L({ bodyS: { leg: 1 } }), L({ bodyS: { leg: -1, head: -1 } })],
    };
    const looks = sets[q.get('set') || 'base'];
    looks.forEach((lk, i) => {
      const av = new Avatar(lk, (q.get('race') || 'human') as any);
      av.root.position.x = (i - (looks.length - 1) / 2) * Number(q.get('sp') || 1.1);
      av.root.rotation.y = Number(q.get('yaw') || 0);
      av.play((q.get('a') || 'idle') as Anim, true);
      scene.add(av.root); avatars.push(av);
    });
    cam.position.set(Number(q.get('cx') || 0), Number(q.get('cy') || 1.4), Number(q.get('cz') || 6)); cam.lookAt(Number(q.get('cx') || 0), Number(q.get('ly') || 1), 0);
    for (const a of avatars) a.update(Number(q.get('t') || 0.5));
    r.render(scene, cam); (window as any).ready = true;
    r.setAnimationLoop(() => { for (const a of avatars) a.update(1 / 60); r.render(scene, cam); });
    return;
  }
  if (mode === 'facemap') {
    const out: any = {};
    for (const b of ['m', 'f'] as const) {
      const g = (await load(b === 'm' ? 'chars/Superhero_Male.glb' : 'chars/Superhero_Female.glb')).scene;
      g.updateMatrixWorld(true);
      g.traverse((n: any) => {
        if (!n.isSkinnedMesh) return;
        const pos = n.geometry.attributes.position; const v = new THREE.Vector3();
        n.skeleton.update();
        const pts: number[][] = [];
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); n.applyBoneTransform(i, v); pts.push([v.x, v.y, v.z]); }
        const bb = (arr: number[][]) => { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const p of arr) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } return [mn.map(x => +x.toFixed(4)), mx.map(x => +x.toFixed(4))]; };
        const info: any = { name: n.name, mat: n.material.name, count: pos.count, bb: bb(pts) };
        if (/Eyes/.test(n.material.name)) { info.L = bb(pts.filter(p => p[0] > 0)); info.R = bb(pts.filter(p => p[0] < 0)); info.mw = n.matrixWorld.elements.map((x: number) => +x.toFixed(4)); info.bm = n.bindMatrix.elements.map((x: number) => +x.toFixed(4)); }
        if (/Superhero/.test(n.material.name)) {
          const head = pts.filter(p => p[1] > 1.45);
          info.head = bb(head);
          const front = head.filter(p => Math.abs(p[0]) < 0.006).sort((a, b) => b[1] - a[1]);
          // 얼굴 가운데 줄 옆모습: 높이별 가장 앞쪽 z
          const prof: any[] = []; for (let y = 1.45; y < 1.8; y += 0.005) { const row = front.filter(p => p[1] >= y && p[1] < y + 0.005); if (row.length) prof.push([+y.toFixed(3), +Math.max(...row.map(p => p[2])).toFixed(4)]); }
          info.profile = prof;
          const eyeRow = head.filter(p => p[1] > 1.6 && p[1] < 1.66 && p[0] > 0.02 && p[0] < 0.06);
          info.eyeRowZ = bb(eyeRow);
        }
        (out[b] ||= []).push(info);
      });
    }
    (window as any).out = out; (window as any).ready = true; return;
  }
  if (mode === 'avatar') {
    const races = (q.get('races') ? q.get('races')!.split(',') : q.get('one') ? ['human'] : ['human', 'elf', 'beast', 'yokai', 'dragon', 'dwarf', 'machina']) as readonly string[];
    const J = JOBS as any; const kinds = [J.warrior.weapons[0], J.warrior.weapons[1], J.swordsman.weapons[0], J.mage.weapons[0], J.mage.weapons[1], J.swordsman.weapons[1], J.warrior.weapons[1]];
    races.forEach((race, i) => {
      const av = new Avatar({ model: i % 4, hair: '', skin: '', outfit: '', height: 1 }, race as any);
      av.setWeapon(kinds[i]);
      av.root.position.x = (i - (races.length - 1) / 2) * 1.6;
      if (q.get('back')) av.root.rotation.y = Math.PI; if (q.get('yaw')) av.root.rotation.y = Number(q.get('yaw'));
      av.play((q.get('a') || 'combat') as Anim, true);
      if (q.get('axes')) av.handR?.add(new THREE.AxesHelper(0.4));
      scene.add(av.root); avatars.push(av);
    });
    cam.position.set(Number(q.get('cx') || 0), Number(q.get('cy') || 1.4), Number(q.get('cz') || 8)); cam.lookAt(0, Number(q.get('ly') || 1), 0);
    for (const a of avatars) a.update(Number(q.get('t') || 0.5));
    r.render(scene, cam); (window as any).ready = true;
    r.setAnimationLoop(() => { for (const a of avatars) a.update(1 / 60); r.render(scene, cam); });
    return;
  }
  if (mode === 'house') {
    const b = new Batcher();
    const specs: any[] = [{ w: 4, l: 6, floors: 1, brick: true }, { w: 6, l: 8, floors: 2, brick: true, chimney: true }, { w: 8, l: 10, floors: 2, chimney: true }, { w: 6, l: 10, floors: 2 }];
    let x = -12;
    specs.forEach((s, i) => { buildHouse(b, new THREE.Matrix4().makeRotationY(Number(q.get('ry') || 0)).setPosition(x, 0, 0), { ...s, seed: i + 3 + Number(q.get('s') || 0) }); x += s.w + 6; });
    scene.add(b.build()); (window as any).dbgMats = () => { const o: string[] = []; scene.traverse((m: any) => { if (m.isMesh) o.push(m.material.name + ':' + m.material.color.getHexString()) }); return o };
    cam.position.set(Number(q.get('cx') || 2), Number(q.get('cy') || 9), Number(q.get('cz') || 26)); cam.lookAt(2, 3, 0);
    sun.shadow.camera.left = -30; sun.shadow.camera.right = 30; sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  } else if (mode === 'chars') {
    const files = ['chars/Superhero_Male.glb', 'chars/Male_Ranger.glb', 'chars/Male_Peasant.glb', 'chars/Superhero_Female.glb', 'chars/Female_Ranger.glb', 'chars/Female_Peasant.glb', 'chars/Hair_Long.glb'];
    let x = -6;
    for (const f of files) {
      const { root } = await skinned(f); root.position.x = x; x += 2; scene.add(root);
      const mx = new THREE.AnimationMixer(root); mx.clipAction(C.get(q.get('a') || 'Idle_Loop')!).play(); mixers.push(mx);
      const names: string[] = []; root.traverse(n => { if ((n as any).isMesh) names.push(n.name + ':' + ((n as any).material?.name)); });
      console.log(f, names.join(' | '));
    }
    cam.position.set(0, 1.6, 9); cam.lookAt(0, 1, 0);
  } else if (mode === 'pieces') {
    const file = (q.get('f') || 'nature.glb') as any;
    const names = (await pieceNames(file)).filter(n => !q.get('only') || n.includes(q.get('only')!));
    const cols = Math.ceil(Math.sqrt(names.length)); const sp = Number(q.get('s') || 6);
    let i = 0;
    for (const n of names) { const o = await piece(file, n); o.position.set((i % cols - cols / 2) * sp, 0, Math.floor(i / cols) * sp); scene.add(o); i++; }
    console.log(names.join(','));
    const d = cols * sp; cam.position.set(0, d * 0.7, d * 1.3); cam.lookAt(0, 0, d * 0.35);
  } else if (mode === 'foes') {
    const { buildModel, tickEnemyFx } = await import('../game/enemy');
    const { preload } = await import('../engine/assets');
    const kinds = (q.get('k') || 'mutant,yeti,wolf,skeleton').split(',') as any[];
    const { CORE_ASSETS } = await import('../engine/assets');
    await preload(CORE_ASSETS, () => {});
    const sp = Number(q.get('sp') || 2.8);
    let x = -(kinds.length - 1) * sp / 2;
    for (const k of kinds) {
      const m = buildModel(k); m.g.position.x = x; m.g.rotation.y = Number(q.get('yaw') || 0.4); x += sp; scene.add(m.g);
      const a = m.actions.get((q.get('a') || 'idle') as any); a?.play(); mixers.push(m.mixer);
    }
    tickEnemyFx(1.2);
    cam.position.set(0, Number(q.get('cy') || 1.8), Number(q.get('cz') || 8)); cam.lookAt(0, Number(q.get('ly') || 1.1), 0);
  } else if (mode === 'foes_old') {
    const { buildModel } = await import('../game/enemy')
    const { CORE_ASSETS, preload } = await import('../engine/assets')
    await preload(CORE_ASSETS, () => {})
    const kinds = (q.get('k') || 'fox,bison,skrogue,skmage,skullghost').split(',') as any[]
    let x = -(kinds.length - 1) * 2.2
    for (const k of kinds) {
      const { g, mixer, actions } = buildModel(k)
      g.position.x = x; x += 4.4; scene.add(g)
      const a = actions.get((q.get('as') as any) || 'idle'); a?.play(); mixers.push(mixer)
    }
    cam.position.set(0, 2.6, Number(q.get('cz') || 13)); cam.lookAt(0, 1.4, 0);
  } else if (mode === 'enemies') {
    let x = -6;
    for (const f of ['Wolf', 'Orc', 'Orc_Enemy', 'Bull', 'Demon', 'Yeti', 'Tribal']) {
      const { root, animations } = await skinned('enemies/' + f + '.glb'); root.position.x = x; x += 2.5; scene.add(root);
      const box = new THREE.Box3().setFromObject(root); console.log(f, box.getSize(new THREE.Vector3()).toArray().map(v => v.toFixed(2)), animations.map(a => a.name).join(','));
      const mx = new THREE.AnimationMixer(root); const idle = animations.find(a => /Idle$/.test(a.name)) || animations[0]; mx.clipAction(idle).play(); mixers.push(mx);
    }
    cam.position.set(0, 2.5, 11); cam.lookAt(0, 0.8, 0);
  }
  const clock = new THREE.Clock();
  let t = Number(q.get('t') || 0.5);
  for (const m of mixers) m.update(t);
  r.render(scene, cam);
  (window as any).ready = true;
  r.setAnimationLoop(() => { const d = clock.getDelta(); for (const m of mixers) m.update(d); r.render(scene, cam); });
}
main().catch(e => { console.error(e); (window as any).err = String(e); });
