// 에셋 불러오기: 압축된 glb를 한 번만 읽고 필요할 때 복제해서 쓴다
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = import.meta.env.BASE_URL + 'assets/';

export const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const cache = new Map<string, Promise<GLTF>>();
const ready = new Map<string, GLTF>();
export function load(path: string): Promise<GLTF> {
  let p = cache.get(path);
  if (!p) {
    p = loader.loadAsync(BASE + path).then(g => { ready.set(path, g); return g; });
    cache.set(path, p);
  }
  return p;
}
// 미리 받아 둔 에셋을 바로 꺼낸다 (preload 이후에만)
export function getSync(path: string): GLTF {
  const g = ready.get(path);
  if (!g) throw new Error('아직 불러오지 않은 에셋: ' + path);
  return g;
}

// 장면 전체를 불러오기 전에 모두 받아 둔다 (진행률 표시용)
export async function preload(paths: string[], onProgress: (done: number, total: number) => void) {
  let done = 0;
  onProgress(0, paths.length);
  await Promise.all(paths.map(p => load(p).then(() => { done++; onProgress(done, paths.length); })));
}

export const CHAR_PARTS = {
  heads: { m: 'chars/Superhero_Male.glb', f: 'chars/Superhero_Female.glb' },
  outfits: {
    peasant: { m: 'chars/Male_Peasant.glb', f: 'chars/Female_Peasant.glb' },
    ranger: { m: 'chars/Male_Ranger.glb', f: 'chars/Female_Ranger.glb' },
  },
  hair: ['chars/Hair_Long.glb', 'chars/Hair_Buns.glb', 'chars/Hair_SimpleParted.glb', 'chars/Hair_Buzzed.glb', 'chars/Hair_BuzzedFemale.glb'],
  beard: 'chars/Hair_Beard.glb',
};

export const CORE_ASSETS = [
  'anims-1.glb', 'anims-2.glb', 'weapons.glb', 'nature.glb', 'village.glb',
  CHAR_PARTS.heads.m, CHAR_PARTS.heads.f,
  CHAR_PARTS.outfits.peasant.m, CHAR_PARTS.outfits.peasant.f, CHAR_PARTS.outfits.ranger.m, CHAR_PARTS.outfits.ranger.f,
  ...CHAR_PARTS.hair, CHAR_PARTS.beard,
  'enemies/Wolf.glb', 'enemies/Orc.glb', 'enemies/Bull.glb', 'enemies/Skeleton_Minion.glb', 'enemies/Skeleton_Warrior.glb', 'enemies/Yeti.glb', 'enemies/Demon.glb',
  'harbor.glb', 'enemies/Henry.glb', 'enemies/Anne.glb', 'enemies/Captain_Barbarossa.glb', 'enemies/Enemy_Tentacle.glb', 'enemies/Tribal.glb',
  'enemies/Fox.glb', 'enemies/Skeleton_Rogue.glb', 'enemies/Skeleton_Mage.glb', 'enemies/Ghost_Skull.glb', 'enemies/Mushroom_King.glb', 'enemies/Blue_Demon.glb', 'enemies/Goleling.glb', 'enemies/Dragon_Evolved.glb',
  'enemies/Orc_Enemy.glb', 'enemies/Squidle.glb', 'enemies/Green_Spiky_Blob.glb', 'enemies/Frog.glb', 'enemies/Glub.glb', 'enemies/Mushnub_Evolved.glb', 'enemies/Ghost.glb',
  'enemies/RPG_Knight.glb', 'enemies/RPG_Knight2H.glb', 'enemies/RPG_Barbarian.glb', 'enemies/RPG_BarbarianDual.glb', 'enemies/RPG_Mage.glb', 'enemies/RPG_Rogue.glb', 'enemies/RPG_Crossbow.glb',
];

// ---------- 동작 ----------
let clipMap: Map<string, THREE.AnimationClip> | null = null;
export async function clips(): Promise<Map<string, THREE.AnimationClip>> {
  if (clipMap) return clipMap;
  const [a, b] = await Promise.all([load('anims-1.glb'), load('anims-2.glb')]);
  clipMap = new Map();
  for (const c of [...a.animations, ...b.animations]) {
    // 제자리 동작: 루트 뼈의 위치 이동은 지운다 (이동은 게임이 직접 한다)
    c.tracks = c.tracks.filter(t => !t.name.startsWith('root.'));
    clipMap.set(c.name, c);
  }
  return clipMap;
}
export function clipSync(name: string) { return clipMap?.get(name); }
export function hasClips() { return !!clipMap; }
export async function animRig() { return (await load('anims-1.glb')).scene; }

// ---------- 소품 ----------
const partCache = new Map<string, Map<string, THREE.Object3D>>();
async function parts(file: string) {
  let m = partCache.get(file);
  if (m) return m;
  const g = await load(file);
  m = new Map();
  for (const c of g.scene.children) m.set(c.name, c);
  partCache.set(file, m);
  return m;
}
function prepStatic(o: THREE.Object3D, shadows = true) {
  o.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) { mesh.castShadow = shadows; mesh.receiveShadow = true; }
  });
  return o;
}
export async function piece(file: 'nature.glb' | 'village.glb' | 'weapons.glb', name: string): Promise<THREE.Object3D> {
  const m = await parts(file);
  const src = m.get(name);
  if (!src) throw new Error(`없는 조각: ${file} / ${name}`);
  return prepStatic(src.clone(true));
}
export async function pieceNames(file: 'nature.glb' | 'village.glb' | 'weapons.glb') {
  return [...(await parts(file)).keys()];
}
// 원본 (인스턴싱용: 복제하지 않음)
export async function pieceSource(file: 'nature.glb' | 'village.glb', name: string) {
  const m = await parts(file);
  const src = m.get(name);
  if (!src) throw new Error(`없는 조각: ${file} / ${name}`);
  return src;
}

// ---------- 뼈대 있는 모델 ----------
export async function skinned(path: string): Promise<{ root: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const g = await load(path);
  const root = SkeletonUtils.clone(g.scene);
  root.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; }
  });
  return { root, animations: g.animations };
}
