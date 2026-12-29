// 무기 모양: 에셋 무기와 직접 만든 동양 무기(검, 도, 부채, 부적, 불진, 권갑, 곤)
// 모든 무기는 "손잡이 = 원점, 날 = +Y" 로 만든 뒤 손 받침에 붙인다
import * as THREE from 'three'
import { getSync } from '../engine/assets'
import type { WeaponKind } from '../data'

type Proc = (o: ProcOpts) => THREE.Object3D
interface ProcOpts { blade?: number; trim?: number; accent?: number; dark?: number }
export interface Held {
  model?: string // weapons.glb 안 이름
  proc?: keyof typeof PROCS
  opts?: ProcOpts
  s?: number // 크기
  grip?: number // 모델 단위로 손잡이 위치 (y)
  rot?: [number, number, number]
}
export interface WeaponLook { name: string; right?: Held; left?: Held; back?: Held; hands?: Held }

const M = (color: number, rough = 0.5, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
const steel = (c = 0xd8dee6) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.45, emissive: c, emissiveIntensity: 0.08 })

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  return m
}

// 납작한 날: 2D 모양을 얇게 돌출하고 가운데 능선을 살짝 세운다
function bladeGeo(shape: THREE.Shape, thick: number) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.6, bevelSize: thick * 0.9, bevelSegments: 1, steps: 1, curveSegments: 10 })
  g.translate(0, 0, -thick / 2)
  g.computeVertexNormals()
  return g
}

// 감은 손잡이 (줄무늬)
// 같은 색 조합은 그림 하나를 같이 써요 (마을 사람마다 새로 만들면 메모리에 쌓여요)
const WRAPS = new Map<string, THREE.CanvasTexture>()
function wrapTex(a: string, b: string) {
  const hit = WRAPS.get(a + b)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = 8; c.height = 64
  const x = c.getContext('2d')!
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(0, i * 8, 8, 8) }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  WRAPS.set(a + b, t)
  return t
}
function handle(len: number, r: number, a = '#3a2418', b = '#6a4030') {
  return mesh(new THREE.CylinderGeometry(r, r * 1.08, len, 10), new THREE.MeshStandardMaterial({ map: wrapTex(a, b), roughness: 0.8 }), 0, -len / 2, 0)
}
function tassel(color: number) {
  const g = new THREE.Group()
  const mat = M(color, 0.9)
  g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4), mat, 0, -0.06, 0))
  g.add(mesh(new THREE.ConeGeometry(0.022, 0.12, 8, 1, true), mat, 0, -0.17, 0))
  g.add(mesh(new THREE.SphereGeometry(0.014, 8, 6), M(0xd8b860, 0.3, 0.6), 0, -0.115, 0))
  return g
}

export const PROCS = {
  // 곧은 양날검 (장검)
  jian: (o: ProcOpts) => {
    const g = new THREE.Group()
    const s = new THREE.Shape()
    const L = 0.78, w = 0.022
    s.moveTo(-w, 0); s.lineTo(-w * 0.85, L * 0.9); s.lineTo(0, L); s.lineTo(w * 0.85, L * 0.9); s.lineTo(w, 0); s.closePath()
    g.add(mesh(bladeGeo(s, 0.004), steel(o.blade ?? 0xdfe6ee), 0, 0.02, 0))
    const trim = M(o.trim ?? 0xc9a34a, 0.35, 0.5)
    const guard = mesh(new THREE.BoxGeometry(0.13, 0.025, 0.035), trim, 0, 0.012, 0)
    g.add(guard)
    g.add(handle(0.19, 0.014, '#20160f', o.accent === undefined ? '#5a2a20' : '#' + new THREE.Color(o.accent).getHexString()))
    g.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), trim, 0, -0.2, 0))
    const t = tassel(o.accent ?? 0xb02a2a); t.position.y = -0.21; g.add(t)
    return g
  },
  // 휘어진 외날도 (쌍검)
  dao: (o: ProcOpts) => {
    const g = new THREE.Group()
    const s = new THREE.Shape()
    const L = 0.62
    s.moveTo(-0.018, 0)
    s.quadraticCurveTo(-0.02, L * 0.55, 0.01, L)
    s.quadraticCurveTo(0.06, L * 0.75, 0.052, L * 0.5)
    s.quadraticCurveTo(0.05, L * 0.2, 0.024, 0)
    s.closePath()
    g.add(mesh(bladeGeo(s, 0.004), steel(o.blade ?? 0xe4e8ee), 0, 0.02, 0))
    const trim = M(o.trim ?? 0xb8902e, 0.35, 0.5)
    const ring = mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 16), trim, 0, 0.012, 0)
    ring.rotation.x = Math.PI / 2
    g.add(ring)
    g.add(handle(0.15, 0.013, '#1a120c', '#3c2a20'))
    g.add(mesh(new THREE.SphereGeometry(0.017, 8, 6), trim, 0, -0.155, 0))
    if (o.accent) { const t = tassel(o.accent); t.position.y = -0.16; g.add(t) }
    return g
  },
  // 부채 (펼친 모양): 손잡이가 원점, 부채살이 위로 퍼진다
  fan: (o: ProcOpts) => {
    const g = new THREE.Group()
    const R = 0.44, spread = 2.1
    const c = document.createElement('canvas')
    c.width = 256; c.height = 256
    const x = c.getContext('2d')!
    const paper = '#' + new THREE.Color(o.blade ?? 0xf1e8d4).getHexString()
    x.fillStyle = paper; x.fillRect(0, 0, 256, 256)
    x.fillStyle = 'rgba(30,30,40,.55)'
    // 먹 산수
    for (let k = 0; k < 3; k++) {
      x.beginPath(); x.moveTo(0, 256)
      for (let i = 0; i <= 16; i++) x.lineTo(i * 16, 150 + k * 28 - Math.sin(i * 0.8 + k * 2) * 30 - (i % 4) * 6)
      x.lineTo(256, 256); x.closePath(); x.globalAlpha = 0.35 + k * 0.2; x.fill()
    }
    x.globalAlpha = 1
    x.fillStyle = '#' + new THREE.Color(o.accent ?? 0xb3261e).getHexString()
    x.beginPath(); x.arc(190, 70, 16, 0, Math.PI * 2); x.fill()
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    const geo = new THREE.RingGeometry(R * 0.32, R, 24, 1, Math.PI / 2 - spread / 2, spread)
    // 링 UV 를 원형 그림에 맞춘다
    const pos = geo.attributes.position, uv = geo.attributes.uv
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * R) + 0.5, pos.getY(i) / R)
    const paperMesh = mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 }))
    g.add(paperMesh)
    const rib = M(o.trim ?? 0x2a1a12, 0.6)
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI / 2 - spread / 2 + (spread * i) / 10
      const r = mesh(new THREE.BoxGeometry(0.008, R, 0.006), rib)
      r.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0.003)
      r.rotation.z = a - Math.PI / 2
      g.add(r)
    }
    g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), M(0xc9a34a, 0.3, 0.7), 0, 0, 0))
    const f = new THREE.Group(); f.add(g); g.rotation.y = Math.PI / 2
    return f
  },
  // 부적 다발
  talisman: (o: ProcOpts) => {
    const g = new THREE.Group()
    const c = document.createElement('canvas')
    c.width = 64; c.height = 192
    const x = c.getContext('2d')!
    x.fillStyle = '#e8c85a'; x.fillRect(0, 0, 64, 192)
    x.strokeStyle = '#a3180f'; x.lineWidth = 3
    x.strokeRect(5, 5, 54, 182)
    x.fillStyle = '#a3180f'; x.font = 'bold 34px serif'; x.textAlign = 'center'
    ;['勅', '令', '火'].forEach((ch, i) => x.fillText(ch, 32, 52 + i * 50))
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9, emissive: o.accent ?? 0x000000, emissiveIntensity: 0.25 })
    for (let i = 0; i < 3; i++) {
      const p = mesh(new THREE.PlaneGeometry(0.075, 0.22), mat)
      p.position.set((i - 1) * 0.02, 0.08, -0.01 + i * 0.006)
      p.rotation.z = (i - 1) * 0.18
      g.add(p)
    }
    g.rotation.y = Math.PI / 2
    const f = new THREE.Group(); f.add(g)
    return f
  },
  // 불진: 손잡이 끝에서 흰 털이 늘어진다
  whisk: (o: ProcOpts) => {
    const g = new THREE.Group()
    const wood = M(o.trim ?? 0x5a3420, 0.5)
    g.add(mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 10), wood, 0, 0.12, 0))
    const cap = M(0xc9a34a, 0.35, 0.5)
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.04, 10), cap, 0, 0.34, 0))
    g.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), cap, 0, -0.1, 0))
    const hairMat = M(o.blade ?? 0xf4f2ea, 0.95)
    const hair = new THREE.Group()
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = 0.008 + (i % 3) * 0.006
      const len = 0.38 + (i % 5) * 0.03
      const h = mesh(new THREE.CylinderGeometry(0.004, 0.0015, len, 3), hairMat)
      h.position.set(Math.cos(a) * r, 0.36 + len / 2, Math.sin(a) * r)
      h.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12)
      hair.add(h)
    }
    g.add(hair)
    return g
  },
  // 권갑: 손등과 손가락 마디를 감싸는 금속 (손 받침 기준으로 직접 붙인다)
  gauntlet: (o: ProcOpts) => {
    const g = new THREE.Group()
    const metal = steel(o.blade ?? 0x9aa4ae)
    const leather = M(o.dark ?? 0x3a2a20, 0.8)
    // 손 받침 기준: 손가락 방향 = -X(오른손) — 붙일 때 좌우를 뒤집는다
    g.add(mesh(new THREE.BoxGeometry(0.15, 0.1, 0.13), metal, -0.06, 0.01, 0))
    for (let i = 0; i < 4; i++) {
      const k = mesh(new THREE.ConeGeometry(0.016, 0.045, 6), M(o.trim ?? 0xc9a34a, 0.3, 0.6), -0.14, 0.035, -0.045 + i * 0.03)
      k.rotation.z = Math.PI / 2
      g.add(k)
    }
    const bracer = mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.2, 12), leather, 0.1, 0, 0)
    bracer.rotation.z = Math.PI / 2
    g.add(bracer)
    const band = mesh(new THREE.TorusGeometry(0.062, 0.009, 6, 16), M(o.trim ?? 0xc9a34a, 0.3, 0.6), 0.03, 0, 0)
    band.rotation.y = Math.PI / 2
    g.add(band)
    return g
  },
  // 곤: 긴 막대, 양 끝에 쇠테
  pole: (o: ProcOpts) => {
    const g = new THREE.Group()
    const L = 1.75, bottom = -0.7
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, L, 10), M(o.blade ?? 0x8a2a1e, 0.45, 0.1), 0, bottom + L / 2, 0))
    const band = M(o.trim ?? 0xc9a34a, 0.35, 0.5)
    for (const y of [bottom + 0.06, bottom + L - 0.06, bottom + 0.2, bottom + L - 0.2]) g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, y === bottom + 0.06 || y === bottom + L - 0.06 ? 0.12 : 0.03, 10), band, 0, y, 0))
    return g
  },
  // 수정 지팡이
  crystalStaff: (o: ProcOpts) => {
    const g = new THREE.Group()
    const wood = M(o.trim ?? 0x4a3020, 0.6)
    g.add(mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.6, 8), wood, 0, 0.35, 0))
    const prong = M(0xc9a34a, 0.35, 0.5)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      const p = mesh(new THREE.ConeGeometry(0.012, 0.16, 6), prong, Math.cos(a) * 0.04, 1.2, Math.sin(a) * 0.04)
      p.rotation.set(Math.sin(a) * -0.4, 0, Math.cos(a) * 0.4)
      g.add(p)
    }
    const glow = new THREE.MeshStandardMaterial({ color: o.accent ?? 0x9be0ff, emissive: o.accent ?? 0x58c0ff, emissiveIntensity: 1.6, roughness: 0.1 })
    g.add(mesh(new THREE.OctahedronGeometry(0.06, 0), glow, 0, 1.24, 0))
    return g
  },
  // 수정봉 (짧은 마법봉)
  crystalWand: (o: ProcOpts) => {
    const g = new THREE.Group()
    g.add(mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.34, 8), M(o.trim ?? 0x2a1a14, 0.5), 0, 0.08, 0))
    const glow = new THREE.MeshStandardMaterial({ color: o.accent ?? 0xffc8f0, emissive: o.accent ?? 0xff7ad8, emissiveIntensity: 1.4, roughness: 0.1 })
    g.add(mesh(new THREE.OctahedronGeometry(0.03, 0), glow, 0, 0.27, 0))
    return g
  },
} satisfies Record<string, Proc>

const STEEL = 0xdfe6ee, DARK = 0x4a4f58, JADE = 0xcfe8d8, GOLD = 0xd8b860
export const WEAPON_LOOKS: Record<WeaponKind, WeaponLook[]> = {
  heavy: [
    { name: '강철 대검', right: { model: 'sword_2handed', s: 0.62 } },
    { name: '문장 대검', right: { model: 'sword_2handed_color', s: 0.62 } },
    { name: '클레이모어', right: { model: 'Claymore', s: 0.21 } },
    { name: '양손 도끼', right: { model: 'axe_2handed', s: 0.66 } },
    { name: '양날 도끼', right: { model: 'Axe_Double', s: 0.21, grip: -2.3 } },
    { name: '전쟁 망치', right: { model: 'Hammer_Double', s: 0.24, grip: -1.2 } },
  ],
  shield: [
    { name: '한손검과 원형 방패', right: { model: 'sword_1handed', s: 0.52 }, left: { model: 'shield_round', s: 0.68 } },
    { name: '한손검과 문장 방패', right: { model: 'sword_1handed', s: 0.52 }, left: { model: 'shield_badge_color', s: 0.66 } },
    { name: '기사검과 연 방패', right: { model: 'sword_1handed', s: 0.52 }, left: { model: 'Shield_Heater', s: 0.25 } },
    { name: '도끼와 가시 방패', right: { model: 'axe_1handed', s: 0.6 }, left: { model: 'shield_spikes', s: 0.62 } },
    { name: '한손검과 사각 방패', right: { model: 'sword_1handed', s: 0.52 }, left: { model: 'shield_square', s: 0.6 } },
    { name: '황금 방패', right: { model: 'sword_1handed', s: 0.52 }, left: { model: 'Shield_Celtic_Golden', s: 0.17 } },
  ],
  staff: [
    { name: '마도사의 지팡이', right: { model: 'staff', s: 0.8, grip: -0.2 } },
    { name: '수정 지팡이', right: { proc: 'crystalStaff', opts: {} } },
    { name: '자수정 지팡이', right: { proc: 'crystalStaff', opts: { accent: 0xc08aff, trim: 0x2a2030 } } },
    { name: '대낫', right: { model: 'Scythe', s: 0.24, grip: -1.2 } },
  ],
  book: [
    { name: '마법봉과 마도서', right: { model: 'wand', s: 0.47 }, left: { model: 'spellbook_open', s: 0.42, rot: [-Math.PI / 2, 0, 0] } },
    { name: '수정봉과 마도서', right: { proc: 'crystalWand', opts: {} }, left: { model: 'spellbook_open', s: 0.42, rot: [-Math.PI / 2, 0, 0] } },
    { name: '닫힌 마도서', right: { model: 'wand', s: 0.47 }, left: { model: 'spellbook_closed', s: 0.5 } },
  ],
  bow: [
    { name: '나무 활', left: { model: 'Bow_Wooden', s: 0.26, rot: [0, Math.PI, 0] }, back: { model: 'quiver', s: 0.7 } },
    { name: '사냥꾼의 활', left: { model: 'Bow_Wooden2', s: 0.26, rot: [0, Math.PI, 0] }, back: { model: 'quiver', s: 0.7 } },
    { name: '황금 활', left: { model: 'Bow_Golden', s: 0.26, rot: [0, Math.PI, 0] }, back: { model: 'quiver', s: 0.7 } },
    { name: '어둠의 활', left: { model: 'Bow_Evil', s: 0.25, rot: [0, Math.PI, 0] }, back: { model: 'quiver', s: 0.7 } },
  ],
  crossbow: [
    { name: '한손 석궁', right: { model: 'crossbow_1handed', s: 0.62 }, back: { model: 'quiver', s: 0.7 } },
    { name: '중석궁', right: { model: 'crossbow_2handed', s: 0.56 }, back: { model: 'quiver', s: 0.7 } },
  ],
  light: [
    { name: '청강검', right: { proc: 'jian', opts: { blade: STEEL, trim: GOLD, accent: 0xb02a2a } } },
    { name: '흑철검', right: { proc: 'jian', opts: { blade: DARK, trim: 0xc9a34a, accent: 0x2a4a9a } } },
    { name: '백옥검', right: { proc: 'jian', opts: { blade: JADE, trim: 0xe8e2d6, accent: 0x3a8a5a } } },
    { name: '서역 장검', right: { model: 'sword_1handed', s: 0.55 } },
  ],
  dual: [
    { name: '유엽쌍도', right: { proc: 'dao', opts: { blade: STEEL } }, left: { proc: 'dao', opts: { blade: STEEL } } },
    { name: '흑월쌍도', right: { proc: 'dao', opts: { blade: DARK, trim: 0x9a2a2a, accent: 0x9a2a2a } }, left: { proc: 'dao', opts: { blade: DARK, trim: 0x9a2a2a, accent: 0x9a2a2a } } },
    { name: '쌍단검', right: { model: 'dagger', s: 0.6 }, left: { model: 'dagger', s: 0.6 } },
    { name: '서역 쌍검', right: { model: 'Dagger_2', s: 0.24 }, left: { model: 'Dagger_2', s: 0.24 } },
  ],
  talisman: [
    { name: '산수 부채', right: { proc: 'fan', opts: {} }, left: { proc: 'talisman', opts: {} } },
    { name: '붉은 학 부채', right: { proc: 'fan', opts: { blade: 0xf6efe0, accent: 0xd02a2a, trim: 0x8a1a14 } }, left: { proc: 'talisman', opts: {} } },
    { name: '흑선', right: { proc: 'fan', opts: { blade: 0x2a2a30, accent: 0xd8b860, trim: 0x111111 } }, left: { proc: 'talisman', opts: { accent: 0x402000 } } },
  ],
  whisk: [
    { name: '백운 불진', right: { proc: 'whisk', opts: {} } },
    { name: '흑운 불진', right: { proc: 'whisk', opts: { blade: 0x24242a, trim: 0x2a1a12 } } },
    { name: '금사 불진', right: { proc: 'whisk', opts: { blade: 0xf2e2a8, trim: 0xb8902e } } },
  ],
  fist: [
    { name: '강철 권갑', hands: { proc: 'gauntlet', opts: {} } },
    { name: '청동 권갑', hands: { proc: 'gauntlet', opts: { blade: 0xb08850, trim: 0x7a5a2a, dark: 0x5a2a1a } } },
    { name: '흑철 권갑', hands: { proc: 'gauntlet', opts: { blade: 0x3a3e46, trim: 0xb02a2a, dark: 0x1a1a1e } } },
  ],
  pole: [
    { name: '주칠 곤', right: { proc: 'pole', opts: {} } },
    { name: '참나무 곤', right: { proc: 'pole', opts: { blade: 0x8a6440, trim: 0x5a5a5a } } },
    { name: '철곤', right: { proc: 'pole', opts: { blade: 0x3a3e46, trim: 0xc9a34a } } },
  ],
}

export function buildHeld(h: Held): THREE.Object3D | null {
  let o: THREE.Object3D | null = null
  if (h.model) {
    const src = getSync('weapons.glb').scene.children.find(c => c.name === h.model)
    if (!src) return null
    o = src.clone(true)
  } else if (h.proc) o = PROCS[h.proc](h.opts ?? {})
  if (!o) return null
  o.traverse(n => { if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).castShadow = true })
  const s = h.s ?? 1
  o.scale.setScalar(s)
  o.position.y = -(h.grip ?? 0) * s
  const g = new THREE.Group()
  if (h.rot) { const r = new THREE.Group(); r.rotation.set(...h.rot); r.add(o); g.add(r) } else g.add(o)
  return g
}
