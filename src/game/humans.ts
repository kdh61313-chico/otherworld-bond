// 사람 적: 기사·산적·사교도·해적을 주인공과 같은 사람 비율 몸으로 만들어요
// (옷·투구·망토·무기를 적마다 다르게 입혀요)
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Avatar, type Anim } from '../char/avatar'
import type { EnemyKind, WeaponDef, WeaponKind } from '../data'
import type { Look } from '../save'

type EAnim = 'idle' | 'walk' | 'run' | 'attack' | 'heavy' | 'hit' | 'dead' | 'roar'

interface HumanSpec {
  body: 'm' | 'f'
  style: 'peasant' | 'ranger'
  weapon: WeaponKind
  look?: number // 무기 모양 번호
  hat: number // 9 기사 투구, 10 복면 두건, 11 뿔 투구, 12 가면 두건, 3 마법사 모자 ...
  top: string; legs: string; feet: string; acc: string
  deco?: number // 5 기사 망토, 2 짧은 망토, 4 어깨 두름
  pauldron?: boolean
  beard?: boolean
  skin?: string
  hair?: string
  hairStyle?: number
  attack?: Anim
  heavy?: Anim
  // ── 괴물용 ──
  race?: import('../data').RaceId
  bodyS?: { build?: number; shoulder?: number; head?: number; leg?: number }
  dress?: 'skeleton' | 'golem' | 'ghost' | 'spikes' | 'orc' | 'fur' | 'frog' | 'mushroom'
  glow?: number // 눈빛
  tint?: number // 뼈·돌·유령 색
}

const S: Partial<Record<EnemyKind, HumanSpec>> = {
  // 기사 계열
  duelist: { body: 'm', style: 'ranger', weapon: 'light', look: 2, hat: 0, top: '#d8dce8', legs: '#4a4a5a', feet: '#2a2420', acc: '#3a5aa8', deco: 2, hairStyle: 2 },
  darkknight: { body: 'm', style: 'ranger', weapon: 'shield', look: 1, hat: 9, top: '#4a4a56', legs: '#2a2a32', feet: '#1a1a1e', acc: '#7a1a24', deco: 5, pauldron: true },
  greatknight: { body: 'm', style: 'ranger', weapon: 'heavy', look: 1, hat: 9, top: '#5a5060', legs: '#2a2630', feet: '#1a1a1e', acc: '#4a2a6a', deco: 5, pauldron: true },
  // 산적 계열
  bandit: { body: 'm', style: 'peasant', weapon: 'light', look: 0, hat: 10, top: '#7a6048', legs: '#4a3a2a', feet: '#3a2a1a', acc: '#5a3a24', beard: true, deco: 4 },
  banditchief: { body: 'm', style: 'ranger', weapon: 'heavy', look: 0, hat: 11, top: '#6a4a34', legs: '#3a2a20', feet: '#2a1e16', acc: '#8a2a1a', beard: true, deco: 4, pauldron: true, hairStyle: 0, attack: 'attack2', heavy: 'slam' },
  crossbowman: { body: 'm', style: 'ranger', weapon: 'crossbow', look: 0, hat: 10, top: '#6a5a44', legs: '#3a3026', feet: '#2a2016', acc: '#4a3a2a', attack: 'cast', heavy: 'cast' },
  berserker: { body: 'm', style: 'peasant', weapon: 'heavy', look: 2, hat: 11, top: '#9a7a5a', legs: '#4a3020', feet: '#2a1e16', acc: '#a03a2a', beard: true, skin: '#e8c8a8', hair: '#8a3a1a', deco: 4, attack: 'attack3', heavy: 'spin' },
  raider: { body: 'm', style: 'ranger', weapon: 'dual', look: 1, hat: 11, top: '#5a6a44', legs: '#3a3a26', feet: '#2a2416', acc: '#6a8a3a', beard: true, skin: '#b5876a', heavy: 'spin' },
  assassin: { body: 'f', style: 'ranger', weapon: 'dual', look: 0, hat: 12, top: '#2a2a36', legs: '#1e1e28', feet: '#141418', acc: '#2a2a3a', heavy: 'dash' },
  // 사교도
  cultist: { body: 'm', style: 'peasant', weapon: 'book', look: 1, hat: 12, top: '#4a3a5a', legs: '#2a2234', feet: '#1a1620', acc: '#3a2a4a', deco: 2, attack: 'cast', heavy: 'cast2' },
  warlock: { body: 'f', style: 'peasant', weapon: 'staff', look: 2, hat: 3, top: '#3a2050', legs: '#24142e', feet: '#18101e', acc: '#6a2a9a', deco: 2, attack: 'cast', heavy: 'cast2' },
  // 해적
  smuggler: { body: 'm', style: 'peasant', weapon: 'light', look: 1, hat: 10, top: '#e0d8c8', legs: '#3a3a4a', feet: '#2a2016', acc: '#2a2a2a', beard: true, hairStyle: 3 },
  corsair: { body: 'f', style: 'ranger', weapon: 'light', look: 3, hat: 4, top: '#8a2a2a', legs: '#2a2a34', feet: '#2a1e16', acc: '#c8a040', hairStyle: 0, hair: '#1a1410' },
  captain: { body: 'm', style: 'ranger', weapon: 'heavy', look: 3, hat: 7, top: '#2a2a4a', legs: '#1e1e28', feet: '#1a1410', acc: '#c8a040', beard: true, deco: 5, pauldron: true, hair: '#1a1410', attack: 'attack2', heavy: 'slam' },
  morg: { body: 'm', style: 'ranger', weapon: 'heavy', look: 4, hat: 12, top: '#3a3448', legs: '#1e1a26', feet: '#141018', acc: '#5a2a8a', deco: 5, pauldron: true, attack: 'attack2', heavy: 'slam' },
  // ── 괴물: 사람 비율 뼈대에 뼈·바위·유령·결정을 입혀요 ──
  skeleton: { body: 'm', style: 'peasant', weapon: 'light', look: 0, hat: 0, top: '#5a4a3a', legs: '#3a3026', feet: '#2a2016', acc: '#4a3a2a', dress: 'skeleton', glow: 0x7ad0ff, tint: 0xe6dcc4 },
  skknight: { body: 'm', style: 'ranger', weapon: 'shield', look: 0, hat: 0, top: '#4a4a52', legs: '#2a2a30', feet: '#1a1a1e', acc: '#6a2020', dress: 'skeleton', glow: 0xff5a3a, tint: 0xd8d0c0, attack: 'attack2' },
  skrogue: { body: 'm', style: 'ranger', weapon: 'dual', look: 2, hat: 0, top: '#2a2a2a', legs: '#1e1e1e', feet: '#141414', acc: '#2a2a2a', dress: 'skeleton', glow: 0x9aff6a, tint: 0xd8ccb8, heavy: 'dash' },
  skmage: { body: 'm', style: 'peasant', weapon: 'staff', look: 1, hat: 0, top: '#3a2a4a', legs: '#2a2234', feet: '#1a1620', acc: '#5a3a8a', dress: 'skeleton', glow: 0xc080ff, tint: 0xd0c8d8, attack: 'cast', heavy: 'cast2' },
  golem: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#555', legs: '#555', feet: '#555', acc: '#555', dress: 'golem', glow: 0xff8a2a, tint: 0x6e665c, attack: 'attack2', heavy: 'slam' },
  phantom: { body: 'f', style: 'peasant', weapon: 'fist', hat: 10, top: '#9ab0d8', legs: '#9ab0d8', feet: '#9ab0d8', acc: '#7a8ab0', dress: 'ghost', glow: 0xbfe0ff, tint: 0x9ab8e8, attack: 'cast', heavy: 'cast2' },
  wraith: { body: 'm', style: 'peasant', weapon: 'fist', hat: 12, top: '#6a5a8a', legs: '#6a5a8a', feet: '#6a5a8a', acc: '#4a3a6a', dress: 'ghost', glow: 0xd080ff, tint: 0xa890d8, attack: 'cast', heavy: 'slam' },
  skullghost: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#6a8a7a', legs: '#6a8a7a', feet: '#6a8a7a', acc: '#4a6a5a', dress: 'ghost', glow: 0x9aff9a, tint: 0x8ad0a8, attack: 'cast', heavy: 'cast2' },
  orcbrute: { body: 'm', style: 'peasant', weapon: 'heavy', look: 3, hat: 0, top: '#a07a52', legs: '#6a5038', feet: '#3a2a1a', acc: '#8a4a2a', skin: '#9ac860', hairStyle: 4, beard: false, dress: 'orc', glow: 0xffd040, bodyS: { build: 2.5, shoulder: 2.2, head: -1, leg: -1 }, attack: 'attack2', heavy: 'slam' },
  fiend: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#e0907a', legs: '#a85a48', feet: '#5a2a20', acc: '#ff6a3a', skin: '#ff8a70', race: 'dragon', hairStyle: 5, glow: 0xff4020, dress: 'spikes', tint: 0x3a1010, bodyS: { build: 1.2, shoulder: 1.6 } },
  snowyeti: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#c8d8e8', legs: '#8aa0b8', feet: '#5a6a7a', acc: '#a8c8e8', skin: '#d8e8f4', hairStyle: 0, hair: '#e8f0f8', beard: true, dress: 'fur', glow: 0x6ad0ff, tint: 0xa8e4ff, bodyS: { build: 2, shoulder: 2, head: -1.2, leg: -0.5 }, attack: 'attack2', heavy: 'slam' },
  mutant: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#b8a8d0', legs: '#8a78a8', feet: '#4a3a5a', acc: '#a070e0', skin: '#d8c8e8', hairStyle: 5, dress: 'spikes', glow: 0xd080ff, tint: 0xc58cff, bodyS: { build: 1.8, shoulder: 1.8, head: -1 }, attack: 'attack2', heavy: 'slam' },
  yeti: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#dfe6f0', legs: '#9aaac0', feet: '#6a7a8a', acc: '#a8c8e8', skin: '#e8eef8', hairStyle: 0, hair: '#f0f4fa', beard: true, dress: 'fur', glow: 0x6ad0ff, tint: 0xa8e4ff, bodyS: { build: 2.5, shoulder: 2.4, head: -1.5, leg: -1 }, attack: 'attack2', heavy: 'slam' },
  frostgiant: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#c8d8e8', legs: '#8aa0b8', feet: '#5a6a7a', acc: '#a8c8e8', skin: '#cfe0f0', hairStyle: 0, hair: '#e8f0f8', beard: true, dress: 'fur', glow: 0x40b0ff, tint: 0x80d8ff, bodyS: { build: 2.4, shoulder: 2.4, head: -1.4, leg: -0.8 }, attack: 'attack2', heavy: 'slam' },
  toadman: { body: 'm', style: 'peasant', weapon: 'pole', look: 0, hat: 0, top: '#6a5a3a', legs: '#4a4028', feet: '#4a6a3a', acc: '#8a6a3a', skin: '#6a9a4a', hairStyle: 5, dress: 'frog', glow: 0xffd030, bodyS: { build: 0.8, shoulder: 0.5, head: 0.5, leg: -0.6 } },
  sporeking: { body: 'm', style: 'peasant', weapon: 'staff', look: 2, hat: 0, top: '#5a3a5a', legs: '#3a2a3a', feet: '#2a1e2a', acc: '#c0a040', skin: '#c8b8a8', hairStyle: 5, dress: 'mushroom', glow: 0xd0ff40, tint: 0x8a3a8a, bodyS: { build: 0.6, shoulder: 0.6 }, attack: 'cast', heavy: 'cast2' },
  mushbrute: { body: 'm', style: 'peasant', weapon: 'fist', hat: 0, top: '#e0d4bc', legs: '#c8b89c', feet: '#8a7a60', acc: '#b89a7a', skin: '#e8dcc4', hairStyle: 5, dress: 'mushroom', glow: 0xff6a30, tint: 0xb83a2a, bodyS: { build: 2.2, shoulder: 2, head: -0.8, leg: -0.8 }, attack: 'attack2', heavy: 'slam' },
}

// 몬스터 키 (사람 비율로 만든 괴물)
const MON_H: Partial<Record<EnemyKind, number>> = { skeleton: 1.85, skknight: 2.0, skrogue: 1.82, skmage: 1.9, golem: 3.2, phantom: 2.0, wraith: 2.15, skullghost: 2.0, orcbrute: 2.35, fiend: 2.3, snowyeti: 2.6, mutant: 2.1, yeti: 2.8, toadman: 2.0, sporeking: 2.5, mushbrute: 2.3, frostgiant: 7.2 }

/** 사람 비율로 바꾼 적 (보스는 키를 덜 키워요) */
export const HUMAN_HEIGHT: Partial<Record<EnemyKind, number>> = { banditchief: 2.25, captain: 2.3, morg: 2.35, greatknight: 2.0, berserker: 1.98, ...MON_H }
export const isHuman = (k: EnemyKind) => !!S[k]

export function buildHuman(kind: EnemyKind, height: number) {
  const s = S[kind]!
  const look: Look = {
    model: 0, body: s.body, style: s.style, hairStyle: s.hairStyle ?? (s.body === 'f' ? 1 : 3), beard: !!s.beard,
    hair: s.hair ?? '#2a221d', skin: s.skin ?? '#f2d2bc', outfit: s.top, height: height / 1.78 / (s.body === 'f' ? 0.95 : 1),
    acc: { hat: s.hat, deco: s.deco ?? 0, pauldron: !!s.pauldron, belt: true, bracer: s.style === 'ranger' },
    colors: { top: s.top, arms: s.top, legs: s.legs, feet: s.feet, acc: s.acc },
    bodyS: s.bodyS,
  }
  const av = new Avatar(look, s.race ?? 'human')
  const w: WeaponDef = { name: '', kind: s.weapon, range: 2, speed: 1, power: 1 }
  av.setWeapon(w, s.look ?? 0)
  const map: Record<EAnim, Anim> = { idle: 'combat', walk: 'walk', run: 'run', attack: s.attack ?? 'attack1', heavy: s.heavy ?? 'heavy', hit: 'hit', dead: 'dead', roar: 'cheer' }
  const { mixer: mx, actions } = av.rig(map)
  if (s.dress) dressMonster(av, s)
  if (s.weapon === 'fist' && s.dress) av.hideWeapon()
  // 뼈 크기 조절·꼬리·날개도 움직이도록 아바타 갱신을 섞개 갱신에 끼워요
  const mixer = Object.create(mx) as THREE.AnimationMixer
  mixer.update = (dt: number) => { av.update(dt); return mx }
  const mats: THREE.MeshStandardMaterial[] = []
  av.root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true; m.frustumCulled = false
    const cl = (mt: THREE.Material) => { if (mt.userData.shared) return mt; const c = (mt as THREE.MeshStandardMaterial).clone(); if (c.isMeshStandardMaterial) mats.push(c); return c }
    m.material = Array.isArray(m.material) ? m.material.map(cl) : cl(m.material)
  })
  const g = new THREE.Group()
  g.add(av.root)
  return { g, mats, mixer, actions: actions as Map<EAnim, THREE.AnimationAction> }
}

// ───── 괴물 꾸미기 ─────
const V = () => new THREE.Vector3()
function wpos(o: THREE.Object3D) { return o.getWorldPosition(V()) }
/** 두 점 사이를 잇는 막대 (세계 좌표로 만들어 뼈에 붙여요) */
function rod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material, seg = 7) {
  const len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(r1, r0, len, seg)
  g.translate(0, len / 2, 0)
  const m = new THREE.Mesh(g, mat)
  m.position.copy(a)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return m
}
let stuck: THREE.Object3D[] = []
function stick(bone: THREE.Object3D | null, o: THREE.Object3D) { if (!bone) return; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; (c as THREE.Mesh).frustumCulled = false } }); bone.attach(o); stuck.push(o) }
/** 같은 뼈·같은 재질의 조각을 하나로 합쳐 그리기 횟수를 줄여요 */
function mergeStuck() {
  const groups = new Map<string, THREE.Mesh[]>()
  for (const o of stuck) {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.parent || m.children.length) continue
    const key = m.parent.uuid + '|' + (m.material as THREE.Material).uuid
    ;(groups.get(key) ?? groups.set(key, []).get(key)!).push(m)
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const geos = list.map((m) => { m.updateMatrix(); const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); g.applyMatrix4(m.matrix); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); return g })
    const merged = mergeGeometries(geos)
    if (!merged) continue
    const one = new THREE.Mesh(merged, list[0].material); one.castShadow = true; one.frustumCulled = false
    list[0].parent!.add(one)
    for (const m of list) { m.removeFromParent(); m.geometry.dispose() }
    for (const g of geos) g.dispose()
  }
  stuck = []
}

function dressMonster(av: Avatar, s: HumanSpec) {
  stuck = []
  try { dressParts(av, s) } finally { mergeStuck() }
}
function dressParts(av: Avatar, s: HumanSpec) {
  const root = av.root
  root.updateMatrixWorld(true)
  const B = (n: string) => av.bone(n)
  const P = (n: string) => { const b = B(n); return b ? wpos(b) : V() }
  const k = av.height / 1.78 // 키 비율
  const skinned: THREE.Mesh[] = []
  root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.Mesh) })
  const glowMat = new THREE.MeshStandardMaterial({ color: s.glow ?? 0xffffff, emissive: s.glow ?? 0xffffff, emissiveIntensity: 3 })
  glowMat.userData.shared = true
  // 빛나는 두 눈
  const eyes = (r: number, up: number, fwd: number, gap: number) => {
    const h = P('Head')
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * k, 8, 6), glowMat); e.position.set(h.x + sx * gap * k, h.y + up * k, h.z + fwd * k); stick(B('Head'), e) }
  }
  const limbs: [string, string][] = [['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r']]

  if (s.dress === 'skeleton') {
    for (const m of skinned) m.visible = false
    const bone = new THREE.MeshStandardMaterial({ color: s.tint ?? 0xe6dcc4, roughness: 0.75 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 })
    // 팔다리뼈: 가는 막대와 관절 혹
    for (const [a, b] of limbs) {
      const pa = P(a), pb = P(b)
      stick(B(a), rod(pa, pb, 0.032 * k, 0.026 * k, bone))
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.045 * k, 8, 6), bone); kn.position.copy(pa); stick(B(a), kn)
    }
    // 손발
    for (const sd of ['l', 'r']) {
      const h = P('hand_' + sd), f = P('foot_' + sd), bl = P('ball_' + sd)
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.07 * k, 0.03 * k, 0.09 * k), bone); hand.position.copy(h); stick(B('hand_' + sd), hand)
      stick(B('foot_' + sd), rod(f, bl.clone().add(new THREE.Vector3(0, 0, 0.04 * k)), 0.035 * k, 0.03 * k, bone, 6))
    }
    // 등뼈 마디
    const sp = [P('pelvis'), P('spine_01'), P('spine_02'), P('spine_03'), P('neck_01'), P('Head')]
    const sbn = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01']
    for (let i = 0; i < sp.length - 1; i++) {
      for (let j = 0; j < 3; j++) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.03 * k, 8), bone); v.position.lerpVectors(sp[i], sp[i + 1], j / 3); v.position.z -= 0.03 * k; stick(B(sbn[i]), v) }
    }
    // 골반
    const pel = new THREE.Mesh(new THREE.TorusGeometry(0.1 * k, 0.03 * k, 6, 12, Math.PI * 1.4), bone)
    pel.rotation.set(Math.PI / 2, 0, Math.PI * 0.8); pel.position.copy(sp[0]).add(new THREE.Vector3(0, -0.02 * k, 0)); stick(B('pelvis'), pel)
    // 갈비뼈: 가슴 앞을 감싸는 활 모양
    for (let i = 0; i < 5; i++) {
      const y = sp[2].y + (sp[3].y - sp[2].y) * 1.3 * (i / 4) - 0.04 * k, w = (0.13 - Math.abs(i - 2) * 0.012) * k
      const rib = new THREE.Mesh(new THREE.TorusGeometry(w, 0.013 * k, 5, 16, Math.PI * 1.5), bone)
      rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.25 - Math.PI / 2); rib.scale.set(1, 0.8, 1)
      rib.position.set(sp[2].x, y, sp[2].z + 0.01 * k); stick(B(i < 3 ? 'spine_02' : 'spine_03'), rib)
    }
    // 빗장뼈
    for (const sd of ['l', 'r']) stick(B('spine_03'), rod(P('neck_01').add(new THREE.Vector3(0, -0.03 * k, 0.04 * k)), P('upperarm_' + sd), 0.018 * k, 0.018 * k, bone, 5))
    // 해골: 둥근 머리, 광대, 턱, 눈구멍
    const h = P('Head')
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1 * k, 14, 12), bone); skull.scale.set(0.92, 1, 1.08); skull.position.set(h.x, h.y + 0.1 * k, h.z + 0.01 * k); stick(B('Head'), skull)
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.11 * k, 0.04 * k, 0.07 * k), bone); jaw.position.set(h.x, h.y + 0.02 * k, h.z + 0.05 * k); stick(B('Head'), jaw)
    for (const sx of [-1, 1]) { const so = new THREE.Mesh(new THREE.SphereGeometry(0.026 * k, 8, 6), dark); so.scale.set(1, 0.85, 0.5); so.position.set(h.x + sx * 0.035 * k, h.y + 0.1 * k, h.z + 0.088 * k); stick(B('Head'), so) }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012 * k, 0.025 * k, 3), dark); nose.rotation.x = Math.PI; nose.position.set(h.x, h.y + 0.065 * k, h.z + 0.1 * k); stick(B('Head'), nose)
    eyes(0.011, 0.1, 0.095, 0.035)
    // 해진 천 조각 (허리)
    const rag = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.top), roughness: 1, side: THREE.DoubleSide })
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * k, 0.2 * k, 0.32 * k, 10, 1, true), rag); sk.position.copy(sp[0]).add(new THREE.Vector3(0, -0.12 * k, 0)); stick(B('pelvis'), sk)
    if (s.weapon === 'shield' || s.weapon === 'staff') {
      // 해골 기사·주술사: 녹슨 투구 또는 두건
      if (s.weapon === 'shield') {
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.115 * k, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x5a5650, metalness: 0.5, roughness: 0.6 }))
        helm.position.set(h.x, h.y + 0.12 * k, h.z); stick(B('Head'), helm)
        for (const sx of [-1, 1]) { const hn = new THREE.Mesh(new THREE.ConeGeometry(0.025 * k, 0.12 * k, 6), bone); hn.position.set(h.x + sx * 0.11 * k, h.y + 0.2 * k, h.z); hn.rotation.z = -sx * 0.6; stick(B('Head'), hn) }
      } else {
        const hood = new THREE.Mesh(new THREE.SphereGeometry(0.135 * k, 14, 10, Math.PI / 2 + 0.8, Math.PI * 2 - 1.6, 0, Math.PI * 0.75), new THREE.MeshStandardMaterial({ color: new THREE.Color(s.acc), roughness: 1, side: THREE.DoubleSide }))
        hood.position.set(h.x, h.y + 0.1 * k, h.z - 0.01 * k); stick(B('Head'), hood)
      }
    }
  } else if (s.dress === 'golem') {
    for (const m of skinned) m.visible = false
    const stone = new THREE.MeshStandardMaterial({ color: s.tint ?? 0x6e665c, roughness: 1, flatShading: true })
    const moss = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 1, flatShading: true })
    const core = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: s.glow ?? 0xff8a2a, emissiveIntensity: 2.5 })
    const rock = (r: number, at: THREE.Vector3, bn: string, sq = [1, 1, 1], mat: THREE.Material = stone) => {
      const g = new THREE.IcosahedronGeometry(r, 0)
      const pa = g.attributes.position
      for (let i = 0; i < pa.count; i++) pa.setXYZ(i, pa.getX(i) * (0.85 + Math.random() * 0.3), pa.getY(i) * (0.85 + Math.random() * 0.3), pa.getZ(i) * (0.85 + Math.random() * 0.3))
      g.computeVertexNormals()
      const m = new THREE.Mesh(g, mat); m.scale.set(sq[0], sq[1], sq[2]); m.position.copy(at); m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); stick(B(bn), m); return m
    }
    // 몸통: 큰 바위 둘, 가슴 틈으로 빛나는 핵
    const c2 = P('spine_02'), c3 = P('spine_03'), pe = P('pelvis')
    rock(0.3 * k, c3.clone().add(new THREE.Vector3(0, 0.02 * k, -0.02 * k)), 'spine_03', [1.25, 0.9, 0.95])
    rock(0.24 * k, c2.clone().add(new THREE.Vector3(0, -0.04 * k, 0)), 'spine_02', [1.1, 0.9, 0.9])
    rock(0.2 * k, pe.clone(), 'pelvis', [1.2, 0.7, 0.9])
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.09 * k, 0), core); cr.position.copy(c3).add(new THREE.Vector3(0, -0.06 * k, 0.24 * k)); stick(B('spine_03'), cr)
    // 어깨 바위와 이끼
    for (const sd of ['l', 'r']) {
      const sh = P('upperarm_' + sd)
      rock(0.2 * k, sh.clone().add(new THREE.Vector3(0, 0.08 * k, 0)), 'clavicle_' + sd, [1, 0.8, 1])
      rock(0.12 * k, sh.clone().add(new THREE.Vector3(0, 0.2 * k, -0.02 * k)), 'clavicle_' + sd, [1, 0.35, 1], moss)
    }
    // 팔다리: 마디마다 길쭉한 바위, 큰 주먹
    for (const [a, b] of limbs) {
      const pa = P(a), pb = P(b), mid = pa.clone().lerp(pb, 0.5), len = pa.distanceTo(pb)
      const r = (a.startsWith('thigh') || a.startsWith('calf') ? 0.13 : 0.12) * k
      const m = rock(r, mid, a, [1, 1, 1])
      m.rotation.set(0, 0, 0); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pb.clone().sub(pa).normalize()); m.scale.set(1, (len / (r * 2)) * 1.15, 1)
      B(a)?.attach(m)
    }
    for (const sd of ['l', 'r']) { rock(0.17 * k, P('hand_' + sd), 'hand_' + sd, [1, 1.1, 1.1]); rock(0.12 * k, P('foot_' + sd).add(new THREE.Vector3(0, -0.03 * k, 0.05 * k)), 'foot_' + sd, [1, 0.6, 1.5]) }
    // 머리: 작은 바위와 빛나는 눈, 이끼 정수리
    const h = P('Head')
    rock(0.12 * k, h.clone().add(new THREE.Vector3(0, 0.08 * k, 0.02 * k)), 'Head', [1, 0.9, 1])
    rock(0.08 * k, h.clone().add(new THREE.Vector3(0, 0.17 * k, -0.02 * k)), 'Head', [1.2, 0.4, 1.2], moss)
    eyes(0.02, 0.09, 0.12, 0.045)
  } else if (s.dress === 'ghost') {
    // 반투명하게 빛나는 몸, 다리는 흐릿하게 사라지고 둥실 떠 있어요
    const gm = new THREE.MeshStandardMaterial({ color: s.tint ?? 0x9ab8e8, emissive: s.tint ?? 0x9ab8e8, emissiveIntensity: 0.5, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.4 })
    gm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGy;').replace('#include <project_vertex>', '#include <project_vertex>\nvGy = (modelMatrix * vec4(transformed, 1.0)).y;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGy;').replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.0);
        gl_FragColor.a *= 0.35 + rim * 0.9;
        gl_FragColor.rgb += rim * 0.35;`)
    }
    gm.customProgramCacheKey = () => 'ghost'
    for (const m of skinned) { m.material = gm; m.castShadow = false }
    gm.userData.shared = true
    // 다리 대신 늘어진 넝마 자락
    const robe = new THREE.MeshStandardMaterial({ color: new THREE.Color(s.acc), emissive: s.tint ?? 0x9ab8e8, emissiveIntensity: 0.25, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
    const g = new THREE.CylinderGeometry(0.16 * k, 0.34 * k, 0.95 * k, 14, 4, true)
    const pa = g.attributes.position
    for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y < -0.3 * k) pa.setY(i, y - Math.random() * 0.25 * k) }
    g.computeVertexNormals()
    const r = new THREE.Mesh(g, robe); r.position.copy(P('pelvis')).add(new THREE.Vector3(0, -0.4 * k, 0)); stick(B('pelvis'), r)
    av.root.children[0].position.y += 0.35 * k
    if (s.weapon === 'fist' && s.hat === 0) {
      // 해골령: 반투명한 몸에 해골 머리
      const h = P('Head')
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1 * k, 14, 12), new THREE.MeshStandardMaterial({ color: 0xdcd4c0, roughness: 0.8 })); skull.scale.set(0.92, 1, 1.08); skull.position.set(h.x, h.y + 0.1 * k, h.z + 0.01 * k); stick(B('Head'), skull)
    }
    eyes(0.016, 0.1, 0.1, 0.035)
  } else if (s.dress === 'fur') {
    // 설인: 몸을 덮는 흰 털 뭉치, 굵은 팔, 등과 어깨의 얼음 가시, 휜 뿔
    for (const m of skinned) m.visible = false
    const fur = new THREE.MeshStandardMaterial({ color: 0xeef2f8, roughness: 1 })
    const furD = new THREE.MeshStandardMaterial({ color: 0xc8d4e2, roughness: 1 })
    const skinM = new THREE.MeshStandardMaterial({ color: 0x7a8aa0, roughness: 0.8 })
    const ice = new THREE.MeshStandardMaterial({ color: s.tint ?? 0xa8e4ff, emissive: 0x2a8ad0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true })
    const tuft = (r: number, at: THREE.Vector3, bn: string, sq = [1, 1, 1], mat: THREE.Material = fur) => {
      const g = new THREE.IcosahedronGeometry(r, 1)
      const pa = g.attributes.position
      for (let i = 0; i < pa.count; i++) { const j = 0.88 + Math.random() * 0.24; pa.setXYZ(i, pa.getX(i) * j, pa.getY(i) * j, pa.getZ(i) * j) }
      g.computeVertexNormals()
      const m = new THREE.Mesh(g, mat); m.scale.set(sq[0], sq[1], sq[2]); m.position.copy(at); stick(B(bn), m); return m
    }
    const c2 = P('spine_02'), c3 = P('spine_03'), pe = P('pelvis')
    tuft(0.3 * k, c3.clone().add(new THREE.Vector3(0, 0.04 * k, -0.04 * k)), 'spine_03', [1.3, 1, 1])
    tuft(0.27 * k, c2.clone(), 'spine_02', [1.15, 1, 1])
    tuft(0.24 * k, pe.clone().add(new THREE.Vector3(0, -0.02 * k, 0)), 'pelvis', [1.2, 0.9, 1])
    for (let i = 0; i < 6; i++) tuft(0.1 * k, c3.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4 * k, 0.15 * k + Math.random() * 0.1 * k, -0.1 * k)), 'spine_03', [1, 1, 1], i % 2 ? furD : fur)
    for (const [a, b] of limbs) {
      const pa = P(a), pb = P(b), arm = a.includes('arm')
      for (let t = 0.15; t < 1; t += 0.3) tuft((arm ? 0.13 : 0.14) * k * (a.startsWith('upper') || a.startsWith('thigh') ? 1.1 : 0.95), pa.clone().lerp(pb, t), a)
    }
    for (const sd of ['l', 'r']) {
      const hd = P('hand_' + sd)
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09 * k, 10, 8), skinM); hand.scale.set(1, 0.8, 1.2); hand.position.copy(hd).add(new THREE.Vector3(0, -0.04 * k, 0.02 * k)); stick(B('hand_' + sd), hand)
      for (let c = -1; c <= 1; c++) { const cl = new THREE.Mesh(new THREE.ConeGeometry(0.015 * k, 0.07 * k, 5), ice); cl.position.copy(hd).add(new THREE.Vector3(c * 0.035 * k, -0.1 * k, 0.06 * k)); cl.rotation.x = Math.PI * 0.85; stick(B('hand_' + sd), cl) }
      tuft(0.11 * k, P('foot_' + sd).add(new THREE.Vector3(0, 0, 0.04 * k)), 'foot_' + sd, [1, 0.7, 1.4])
    }
    const h = P('Head')
    tuft(0.15 * k, h.clone().add(new THREE.Vector3(0, 0.1 * k, -0.01 * k)), 'Head', [1, 1.05, 1])
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.09 * k, 12, 10), skinM); face.scale.set(1, 0.95, 0.6); face.position.set(h.x, h.y + 0.08 * k, h.z + 0.1 * k); stick(B('Head'), face)
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.08 * k, 0.025 * k, 0.02 * k), new THREE.MeshStandardMaterial({ color: 0x1a0a10 })); mouth.position.set(h.x, h.y + 0.04 * k, h.z + 0.15 * k); stick(B('Head'), mouth)
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.01 * k, 0.04 * k, 5), new THREE.MeshStandardMaterial({ color: 0xf4f0e4 })); fang.position.set(h.x + sx * 0.03 * k, h.y + 0.055 * k, h.z + 0.155 * k); fang.rotation.x = Math.PI; stick(B('Head'), fang)
      const horn = new THREE.Group()
      for (let i = 0; i < 5; i++) { const t = i / 5; const sg = new THREE.Mesh(new THREE.CylinderGeometry((0.028 - i * 0.005) * k, (0.032 - i * 0.005) * k, 0.06 * k, 7), new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.7 })); sg.position.set(sx * t * 0.1 * k, t * 0.12 * k - t * t * 0.08 * k, -t * 0.04 * k); sg.rotation.z = -sx * (1.2 - t * 1.4); horn.add(sg) }
      horn.position.set(h.x + sx * 0.1 * k, h.y + 0.16 * k, h.z); stick(B('Head'), horn)
    }
    for (let i = 0; i < 6; i++) { const L = (0.18 + Math.random() * 0.16) * k; const c = new THREE.Mesh(new THREE.ConeGeometry(L * 0.22, L, 5), ice); c.geometry.translate(0, L / 2, 0); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.7, -1).normalize()); c.position.copy(c3).add(new THREE.Vector3((Math.random() - 0.5) * 0.3 * k, 0.1 * k, -0.22 * k)); stick(B('spine_03'), c) }
    eyes(0.016, 0.1, 0.155, 0.035)
  } else if (s.dress === 'frog') {
    // 개구리 전사: 넓적한 개구리 머리, 툭 튀어나온 눈, 넓은 입, 등의 얼룩, 물갈퀴 발
    const h = P('Head')
    const skinC = new THREE.Color(s.skin ?? '#6a9a4a')
    const fskin = new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.45 })
    const belly = new THREE.MeshStandardMaterial({ color: 0xd8d0a0, roughness: 0.6 })
    const spot = new THREE.MeshStandardMaterial({ color: skinC.clone().multiplyScalar(0.45), roughness: 0.5 })
    // 사람 머리를 감싸는 넓적한 머리
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.17 * k, 16, 12), fskin); hd.scale.set(1.4, 0.85, 1.25); hd.position.set(h.x, h.y + 0.08 * k, h.z + 0.03 * k); stick(B('Head'), hd)
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.14 * k, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), belly); jaw.scale.set(1.35, 0.6, 1.2); jaw.position.set(h.x, h.y + 0.05 * k, h.z + 0.04 * k); stick(B('Head'), jaw)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.15 * k, 0.008 * k, 4, 24, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a3a1a })); lip.rotation.set(Math.PI / 2, 0, 0); lip.scale.set(1.3, 1.15, 1); lip.position.set(h.x, h.y + 0.05 * k, h.z + 0.04 * k); stick(B('Head'), lip)
    const gold = new THREE.MeshStandardMaterial({ color: s.glow ?? 0xffd030, emissive: s.glow ?? 0xffd030, emissiveIntensity: 1.6, roughness: 0.2 })
    const pupil = new THREE.MeshStandardMaterial({ color: 0x050505 })
    for (const sx of [-1, 1]) {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k, 12, 10), fskin); bump.position.set(h.x + sx * 0.12 * k, h.y + 0.17 * k, h.z + 0.07 * k); stick(B('Head'), bump)
      const eb = new THREE.Mesh(new THREE.SphereGeometry(0.042 * k, 12, 10), gold); eb.position.set(h.x + sx * 0.125 * k, h.y + 0.18 * k, h.z + 0.1 * k); stick(B('Head'), eb)
      const pu = new THREE.Mesh(new THREE.BoxGeometry(0.05 * k, 0.012 * k, 0.01 * k), pupil); pu.position.set(h.x + sx * 0.125 * k, h.y + 0.18 * k, h.z + 0.14 * k); stick(B('Head'), pu)
    }
    // 등과 어깨의 얼룩, 손발 물갈퀴
    for (let i = 0; i < 7; i++) { const bn = i < 4 ? 'spine_03' : 'spine_02'; const p = P(bn); const d = new THREE.Mesh(new THREE.SphereGeometry((0.04 + Math.random() * 0.03) * k, 8, 6), spot); d.scale.set(1, 1, 0.4); d.position.set(p.x + (Math.random() - 0.5) * 0.28 * k, p.y + (Math.random() - 0.3) * 0.15 * k, p.z - 0.14 * k); stick(B(bn), d) }
    for (const sd of ['l', 'r']) {
      const f = P('foot_' + sd)
      const web = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * k, 0.05 * k, 0.02 * k, 3), fskin); web.rotation.y = Math.PI; web.position.set(f.x, f.y - 0.05 * k, f.z + 0.1 * k); stick(B('foot_' + sd), web)
      const hd2 = P('hand_' + sd); const wh = new THREE.Mesh(new THREE.SphereGeometry(0.05 * k, 8, 6), fskin); wh.scale.set(1.3, 0.5, 1.2); wh.position.copy(hd2); stick(B('hand_' + sd), wh)
    }
    // 허리에 두른 갈대 치마와 조개 목걸이
    const reed = new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 1, side: THREE.DoubleSide })
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * k, 0.24 * k, 0.28 * k, 12, 1, true), reed); sk.position.copy(P('pelvis')).add(new THREE.Vector3(0, -0.1 * k, 0)); stick(B('pelvis'), sk)
    const shellM = new THREE.MeshStandardMaterial({ color: 0xf0e0c8, roughness: 0.4 })
    const nk = P('neck_01')
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + i * 0.15); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.02 * k, 0.035 * k, 5), shellM); sh.position.set(nk.x + Math.cos(a) * 0.12 * k, nk.y - 0.06 * k - Math.sin(a) * 0.03 * k, nk.z + Math.sin(a) * 0.1 * k); sh.rotation.x = Math.PI; stick(B('spine_03'), sh) }
  } else if (s.dress === 'mushroom') {
    // 버섯 괴물: 머리 대신 커다란 갓, 갓 아래 주름, 몸 곳곳에 돋은 작은 버섯, 둥실 떠도는 포자
    const h = P('Head')
    const king = s.weapon === 'staff'
    const capC = new THREE.Color(s.tint ?? 0x8a3a8a)
    const cap = new THREE.MeshStandardMaterial({ color: capC, roughness: 0.55 })
    const gill = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9, side: THREE.DoubleSide })
    const dotM = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: s.glow ?? 0xd0ff40, emissiveIntensity: king ? 0.9 : 0.2, roughness: 0.6 })
    const R = (king ? 0.42 : 0.4) * k
    const capG = new THREE.SphereGeometry(R, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42)
    const c = new THREE.Mesh(capG, cap); c.scale.set(1, king ? 0.75 : 0.6, 1); c.position.set(h.x, h.y + (king ? 0.02 : 0.0) * k, h.z); stick(B('Head'), c)
    const under = new THREE.Mesh(new THREE.RingGeometry(0.06 * k, R * 0.97, 32, 1), gill); under.rotation.x = -Math.PI / 2; under.position.set(h.x, h.y + R * 0.26 * (king ? 0.75 : 0.6) / 0.6 * 0.6 + 0.0 * k, h.z); stick(B('Head'), under)
    // 갓의 점박이 무늬
    for (let i = 0; i < (king ? 11 : 8); i++) {
      const a = Math.random() * Math.PI * 2, t = 0.25 + Math.random() * 0.6
      const d = new THREE.Mesh(new THREE.SphereGeometry((0.025 + Math.random() * 0.03) * k, 8, 6), dotM)
      const ny = Math.cos(t * Math.PI * 0.42), nr = Math.sin(t * Math.PI * 0.42)
      d.position.set(h.x + Math.cos(a) * nr * R, h.y + ny * R * (king ? 0.75 : 0.6), h.z + Math.sin(a) * nr * R); d.scale.set(1, 0.4, 1); stick(B('Head'), d)
    }
    // 갓 아래 그늘진 얼굴에 빛나는 눈
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.125 * k, 12, 10), new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 1 })); shade.scale.set(1, 1.05, 0.95); shade.position.set(h.x, h.y + 0.06 * k, h.z + 0.02 * k); stick(B('Head'), shade)
    eyes(0.018, 0.07, 0.13, 0.042)
    // 몸에 돋은 작은 버섯들
    const small = (bn: string, off: THREE.Vector3, r: number) => {
      const p = P(bn).add(off)
      const st = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.25, r * 0.3, r * 0.9, 6), gill); st.position.copy(p).add(new THREE.Vector3(0, r * 0.4, 0)); stick(B(bn), st)
      const cp = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap); cp.scale.set(1, 0.6, 1); cp.position.copy(p).add(new THREE.Vector3(0, r * 0.85, 0)); stick(B(bn), cp)
    }
    small('clavicle_l', new THREE.Vector3(0.02 * k, 0.05 * k, -0.04 * k), 0.07 * k)
    small('clavicle_r', new THREE.Vector3(-0.03 * k, 0.04 * k, -0.06 * k), 0.05 * k)
    small('spine_02', new THREE.Vector3(0.08 * k, 0.02 * k, -0.15 * k), 0.06 * k)
    small('upperarm_l', new THREE.Vector3(0, 0.05 * k, -0.04 * k), 0.045 * k)
    small('thigh_r', new THREE.Vector3(0.05 * k, -0.1 * k, 0.06 * k), 0.04 * k)
    if (king) {
      // 버섯 왕: 갓 위 금관, 어깨에 이끼 망토, 지팡이 끝에 빛나는 포자 구슬
      const goldM = new THREE.MeshStandardMaterial({ color: 0xd8b040, metalness: 0.6, roughness: 0.35 })
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * k, 0.12 * k, 0.07 * k, 8, 1, true), goldM); crown.position.set(h.x, h.y + R * 0.75 + 0.01 * k, h.z); stick(B('Head'), crown)
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018 * k, 0.06 * k, 4), goldM); tip.position.set(h.x + Math.cos(a) * 0.11 * k, h.y + R * 0.75 + 0.07 * k, h.z + Math.sin(a) * 0.11 * k); stick(B('Head'), tip) }
      const mossM = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 1, side: THREE.DoubleSide })
      const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * k, 0.36 * k, 0.9 * k, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8), mossM); cape.position.copy(P('spine_02')).add(new THREE.Vector3(0, -0.2 * k, -0.02 * k)); cape.rotation.y = Math.PI; stick(B('spine_03'), cape)
    }
    // 둥실 떠도는 포자 (몸 둘레)
    const spore = new THREE.MeshStandardMaterial({ color: s.glow ?? 0xd0ff40, emissive: s.glow ?? 0xd0ff40, emissiveIntensity: 2.5, transparent: true, opacity: 0.8 })
    const sp3 = P('spine_03')
    for (let i = 0; i < (king ? 10 : 5); i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.012 * k, 6, 4), spore); d.position.set(sp3.x + (Math.random() - 0.5) * 0.7 * k, sp3.y + (Math.random() - 0.2) * 0.6 * k, sp3.z + (Math.random() - 0.5) * 0.6 * k); stick(B('spine_03'), d) }
    // 큰 버섯 괴물은 머리 대신 갓만 보이게 (사람 머리카락·얼굴 숨기기는 갓이 덮어요)
  } else if (s.dress === 'spikes' || s.dress === 'orc') {
    const cm = new THREE.MeshStandardMaterial({ color: s.tint ?? 0xc58cff, emissive: s.glow ?? 0x7a2fd0, emissiveIntensity: 1.2, roughness: 0.25, flatShading: true })
    if (s.dress === 'spikes') {
      // 등과 어깨, 팔뚝을 뚫고 결정 가시가 돋아요
      const spike = (bn: string, n: number, len: number, dir: THREE.Vector3) => {
        const at = P(bn)
        for (let i = 0; i < n; i++) {
          const L = len * k * (0.7 + Math.random() * 0.6)
          const c = new THREE.Mesh(new THREE.ConeGeometry(L * 0.22, L, 5), cm); c.geometry.translate(0, L / 2, 0)
          const d = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.5)).normalize()
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
          c.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.12 * k, (i / n) * 0.15 * k, -0.08 * k))
          stick(B(bn), c)
        }
      }
      spike('spine_03', 5, 0.34, new THREE.Vector3(0, 0.5, -1))
      spike('spine_02', 3, 0.26, new THREE.Vector3(0, 0.2, -1))
      for (const sd of ['l', 'r']) { spike('upperarm_' + sd, 2, 0.26, new THREE.Vector3(sd === 'l' ? 0.6 : -0.6, 1, -0.3)); spike('lowerarm_' + sd, 2, 0.18, new THREE.Vector3(0, 0.3, -1)) }
    } else {
      // 오크: 아래턱에서 솟은 엄니
      const h = P('Head')
      const tusk = new THREE.MeshStandardMaterial({ color: 0xf0e6c8, roughness: 0.5 })
      for (const sx of [-1, 1]) { const t = new THREE.Mesh(new THREE.ConeGeometry(0.012 * k, 0.06 * k, 6), tusk); t.position.set(h.x + sx * 0.03 * k, h.y + 0.04 * k, h.z + 0.09 * k); t.rotation.z = sx * 0.25; stick(B('Head'), t) }
      // 어깨 가죽 덧댐과 뼈 장식
      const hide = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1, flatShading: true })
      for (const sd of ['l', 'r']) { const pad = new THREE.Mesh(new THREE.SphereGeometry(0.13 * k, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hide); pad.position.copy(P('upperarm_' + sd)).add(new THREE.Vector3(0, 0.04 * k, 0)); stick(B('clavicle_' + sd), pad) }
    }
    eyes(0.012, 0.085, 0.095, 0.033)
  }
}
