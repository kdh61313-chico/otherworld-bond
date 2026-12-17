// 무료(CC0) 원본 에셋을 게임용으로 묶고 줄이는 스크립트
// 사용법: node scripts/pack-assets.mjs <원본 폴더>
// 원본 폴더에는 아래 저장소들을 내려받아 둡니다 (README의 "에셋 출처" 참고).
//   moorfall-assets      (github.com/Dallolz/moorfall-assets)
//   tilakverse-assets    (github.com/tilakpatell/tilakverse-assets, quaternius/ 폴더)
//   mvk                  (github.com/J-Ponzo/gltf-medieval-village-megakit)
//   kk-adv               (github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0)
//   pirate               (github.com/SGTpepperoni94/quaternius-pirate-kit, Quaternius Pirate Kit)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup, prune, resample, textureCompress, meshopt, mergeDocuments, unpartition, weld,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2];
if (!SRC) { console.error('원본 폴더를 지정하세요'); process.exit(1); }
const OUT = path.resolve('public/assets');
fs.mkdirSync(OUT, { recursive: true });

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const MF = path.join(SRC, 'moorfall-assets');
const QT = path.join(SRC, 'tilakverse-assets/quaternius');
const NAT = path.join(QT, 'stylized-nature-megakit/glTF');
const VIL = path.join(SRC, 'mvk/glTF');
const PK = path.join(SRC, 'pirate/models');
const KK = path.join(SRC, 'kk-adv/addons/kaykit_character_pack_adventures/Assets/gltf');

async function finish(doc, out, { tex = 1024, anim = false, compress = true, lossless = false } = {}) {
  const steps = [dedup(), prune({ keepLeaves: false })];
  if (anim) steps.push(resample({ tolerance: 0.002 }));
  if (doc.getRoot().listTextures().length) {
    // 작은 색 팔레트 아틀라스는 손실 압축하면 색이 다 뭉개져요 → 무손실
    steps.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: 85, lossless }));
  }
  await doc.transform(...steps);
  await doc.transform(prune({ keepLeaves: false }), unpartition());
  if (compress) {
    await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await doc.transform(prune({ keepLeaves: true }));
  }
  if (process.env.DBG) { const r = doc.getRoot(); console.log('acc', r.listAccessors().length, 'orph', r.listAccessors().filter(a => a.listParents().length === 1).length, 'anims', r.listAnimations().length); }
  await io.write(path.join(OUT, out), doc);
  const kb = Math.round(fs.statSync(path.join(OUT, out)).size / 1024);
  console.log(`${out}: ${kb} KB`);
}

// 여러 파일을 하나로: 각 파일의 장면 루트를 파일 이름으로 묶은 노드 하나로 넣는다
async function bundle(files, out, opts) {
  const doc = await io.read(files[0].file);
  const root = doc.getRoot();
  const wrap = (scene, name) => {
    const g = doc.createNode(name);
    for (const c of scene.listChildren()) { scene.removeChild(c); g.addChild(c); }
    return g;
  };
  const main = root.listScenes()[0];
  const first = wrap(main, files[0].name);
  main.addChild(first);
  for (const f of files.slice(1)) {
    const other = await io.read(f.file);
    const map = mergeDocuments(doc, other);
    for (const s of other.getRoot().listScenes()) {
      const ns = map.get(s);
      const g = wrap(ns, f.name);
      main.addChild(g);
      ns.dispose();
    }
  }
  for (const s of root.listScenes()) if (s !== main) s.dispose();
  root.setDefaultScene(main);
  await finish(doc, out, opts);
}

// 애니메이션만 남긴다
async function animPack(file, keep, out) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  for (const a of root.listAnimations()) if (!keep.includes(a.getName())) {
    for (const c of a.listChannels()) c.dispose();
    for (const sm of a.listSamplers()) sm.dispose();
    a.dispose();
  }
  for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); }
  for (const m of root.listMeshes()) m.dispose();
  for (const s of root.listSkins()) s.dispose();
  // 손가락 끝과 위치·크기 채널은 빼서 용량을 줄인다 (골반과 루트 위치만 남김)
  for (const a of root.listAnimations()) {
    for (const ch of a.listChannels()) {
      const node = ch.getTargetNode(); const p = ch.getTargetPath(); const nm = node?.getName() || '';
      const drop = p === 'scale' || (p === 'translation' && nm !== 'pelvis' && nm !== 'root') || /_04_leaf|ball_leaf/.test(nm);
      if (drop) { const smp = ch.getSampler(); ch.dispose(); smp?.dispose(); }
    }
  }
  const got = root.listAnimations().map(a => a.getName());
  const miss = keep.filter(k => !got.includes(k));
  if (miss.length) console.warn('없는 동작:', miss.join(', '));
  await finish(doc, out, { anim: true, compress: true });
}

async function single(file, out, opts) {
  const doc = await io.read(file);
  await finish(doc, out, opts);
}

const only = process.argv[3];
const run = (k) => !only || only === k;

// ---------- 동작 ----------
if (run('anims')) {
  await animPack(path.join(QT, 'universal-animation-library/Unreal-Godot/UAL1.glb'), [
    'A_TPose', 'Idle_Loop', 'Idle_LookAround_Loop', 'Idle_Talking_Loop', 'Idle_Tired_Loop', 'Idle_Torch_Loop',
    'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Jog_Bwd_Loop', 'Jog_Left_Loop', 'Jog_Right_Loop', 'Sprint_Loop',
    'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll', 'Dodge_Left', 'Dodge_Right',
    'Hit_Chest', 'Hit_Head', 'Death01', 'Death02',
    'Spell_Simple_Enter', 'Spell_Simple_Shoot', 'Spell_Simple_Idle_Loop', 'Spell_Double_Shoot_Loop',
    'Sword_Idle', 'Sword_Attack', 'Sword_Attack_Standing', 'Sword_Enter',
    'Interact', 'Celebration', 'Drink', 'Counter_Idle_Loop', 'Counter_Give', 'Sitting_Idle_Loop',
    'Kick', 'Punch_Jab', 'Punch_Cross',
  ], 'anims-1.glb');
  await animPack(path.join(QT, 'universal-animation-library-2/Unreal-Godot/UAL2.glb'), [
    'Sword_Light_A', 'Sword_Light_B', 'Sword_Light_C', 'Sword_Light_Combo',
    'Sword_Heavy_A', 'Sword_Heavy_B', 'Sword_Heavy_C',
    'Sword_Regular_A', 'Sword_Regular_B', 'Sword_Regular_C',
    'Sword_Dash', 'Sword_Block', 'Sword_GroundPound', 'Sword_UpperCut',
    'Shield_OneShot', 'Idle_Shield_Loop', 'Shield_Dash',
    'DoubleJump', 'NinjaJump_Idle_Loop', 'Hit_Knockback', 'Consume',
    'Idle_FoldArms_Loop', 'Idle_No_Loop', 'Yes', 'Surprise', 'Idle_Lantern_Loop',
    'Bow_Shoot', 'Bow_Notch', 'Bow_Aim_Neutral', 'OverhandThrow', 'MonsterTransformation',
  ], 'anims-2.glb');
}

// ---------- 사람 ----------
if (run('chars')) {
  fs.mkdirSync(path.join(OUT, 'chars'), { recursive: true });
  for (const n of ['Superhero_Male', 'Superhero_Female']) await single(path.join(MF, 'characters', n + '.glb'), `chars/${n}.glb`);
  for (const n of ['Male_Peasant', 'Female_Peasant', 'Male_Ranger', 'Female_Ranger']) await single(path.join(MF, 'outfits', n + '.glb'), `chars/${n}.glb`);
  for (const n of ['Hair_Long', 'Hair_Buns', 'Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Beard']) await single(path.join(MF, 'hair', n + '.glb'), `chars/${n}.glb`);
}

// ---------- 무기 ----------
if (run('weapons')) {
  const kk = ['sword_1handed', 'sword_2handed', 'sword_2handed_color', 'staff', 'wand', 'dagger', 'shield_round', 'shield_round_color',
    'shield_badge', 'shield_badge_color', 'shield_spikes', 'shield_square', 'spellbook_open', 'spellbook_closed', 'axe_1handed', 'axe_2handed',
    'crossbow_1handed', 'crossbow_2handed', 'quiver', 'arrow'];
  const mf = ['Claymore', 'Shield_Heater', 'Shield_Heater_2', 'Shield_Celtic_Golden', 'Bow_Wooden', 'Bow_Wooden2', 'Bow_Golden', 'Bow_Evil',
    'Axe_Double', 'Hammer_Double', 'Scythe', 'Dagger_2'];
  await bundle([
    ...kk.map(n => ({ file: path.join(KK, n + '.gltf'), name: n })),
    ...mf.map(n => ({ file: path.join(MF, 'weapons', n + '.glb'), name: n })),
  ], 'weapons.glb', { tex: 512 });
}

// ---------- 적 ----------
if (run('enemies')) {
  fs.mkdirSync(path.join(OUT, 'enemies'), { recursive: true });
  for (const n of ['Wolf', 'Orc', 'Orc_Enemy', 'Demon', 'Bull', 'Yeti', 'Tribal', 'Skeleton_Warrior', 'Skeleton_Minion']) {
    await single(path.join(MF, 'enemies', n + '.glb'), `enemies/${n}.glb`, { tex: 512 });
  }
}

// ---------- 항구 (해적 키트) ----------
if (run('harbor')) {
  const names = ['Ship_Large', 'Ship_Small', 'Environment_Dock', 'Environment_Dock_Broken', 'Environment_Dock_Pole', 'Environment_Cliff1', 'Environment_Cliff2', 'Environment_Cliff3', 'Environment_Cliff4',
    'Environment_Rock_1', 'Environment_Rock_3', 'Environment_Sawmill', 'Prop_Anchor', 'Prop_Barrel', 'Prop_Bucket', 'Prop_Bucket_Fishes', 'Prop_Cannon', 'Prop_CannonBall',
    'Prop_Chest_Closed', 'Prop_Chest_Gold', 'Prop_Coins', 'Prop_Fish_Mackerel', 'Prop_Fish_Tuna', 'Prop_GoldBag', 'Prop_Bottle_1', 'Prop_Bottle_2', 'Weapon_Cutlass', 'Weapon_Sword_2'];
  await bundle(names.map(n => ({ file: path.join(PK, n + '.gltf'), name: n })), 'harbor.glb', { tex: 512, lossless: true });
  fs.mkdirSync(path.join(OUT, 'enemies'), { recursive: true });
  for (const n of ['Characters_Henry', 'Characters_Anne', 'Characters_Captain_Barbarossa', 'Enemy_Tentacle']) {
    await single(path.join(PK, n + '.gltf'), `enemies/${n.replace('Characters_', '')}.glb`, { tex: 512, anim: true, lossless: true });
  }
}

// ---------- 자연 ----------
if (run('nature')) {
  const names = [
    'CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5',
    'Pine_1', 'Pine_2', 'Pine_3', 'Pine_4', 'Pine_5', 'Birch_1', 'Birch_2', 'Birch_3',
    'TwistedTree_1', 'TwistedTree_2', 'TwistedTree_3', 'DeadTree_1', 'DeadTree_2', 'DeadTree_3',
    'GiantPine_1', 'TallThick_1', 'TallThick_2',
    'Bush_Common', 'Bush_Common_Flowers', 'Bush_Large', 'Bush_Large_Flowers', 'Bush_Long_1', 'Fern_1', 'Fern_2',
    'Grass_Common_Short', 'Grass_Common_Tall', 'Grass_Wispy_Short', 'Grass_Wispy_Tall', 'Grass_Wide_Short', 'Grass_Wheat',
    'Flower_1_Group', 'Flower_2_Group', 'Flower_3_Group', 'Flower_4_Group', 'Flower_7_Group', 'Clover_1', 'Clover_2',
    'Mushroom_Common', 'Mushroom_RedCap', 'Mushroom_Laetiporus', 'Plant_1', 'Plant_2', 'Plant_7',
    'Rock_Big_1', 'Rock_Big_2', 'Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Rock_Medium_4',
    'Pebble_Round_1', 'Pebble_Round_2', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_2',
    'RockPath_Round_Wide', 'RockPath_Round_Small_1', 'RockPath_Square_Wide', 'RockPath_Square_Small_1',
  ];
  await bundle(names.map(n => ({ file: path.join(NAT, n + '.gltf'), name: n })), 'nature.glb', { tex: 1024 });
}

// ---------- 마을 ----------
if (run('village')) {
  const names = fs.readdirSync(VIL).filter(f => f.endsWith('.gltf')).map(f => f.replace('.gltf', ''));
  await bundle(names.map(n => ({ file: path.join(VIL, n + '.gltf'), name: n })), 'village.glb', { tex: 1024 });
}
console.log('끝');
