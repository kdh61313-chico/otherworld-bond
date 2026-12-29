// 들어갈 수 있는 동굴: 산기슭 입구로 들어가면 지도 밖 먼 곳에 따로 지은 굴 안으로 옮겨져요
// 굴은 방 여러 개와 그 사이 통로로 되어 있고, 가장 안쪽 방에 굴의 주인과 보물 상자가 있어요
import * as THREE from 'three'
import { Batcher } from './kit'
import { heightAt } from './terrain'
import { nationAt, LANDMARKS } from './continent'
import type { EnemyKind } from '../data'

export type CaveTheme = 'ice' | 'crystal' | 'lava' | 'moss' | 'bat' | 'tomb' | 'shroom'
export interface CaveDef { id: string; name: string; desc: string; x: number; z: number; theme: CaveTheme; face?: number }

const ice = LANDMARKS.find((l) => l.id === 'icecave')!
const pyr = LANDMARKS.find((l) => l.id === 'pyramid')!
export const CAVES: CaveDef[] = [
  { id: 'icecave', name: '얼음 동굴', desc: '얼어붙은 폭포 뒤에 숨은 동굴', x: ice.x, z: ice.z - 4, theme: 'ice', face: 0 },
  { id: 'gemcave', name: '수정 광맥 굴', desc: '광부들이 버리고 떠난 보랏빛 광맥', x: 2410, z: -3250, theme: 'crystal' },
  { id: 'lavacave', name: '불의 목구멍', desc: '불을 뿜는 산 옆구리로 뚫린 뜨거운 굴', x: 5980, z: -3880, theme: 'lava' },
  { id: 'mosscave', name: '이끼 폭포 굴', desc: '정글 폭포 뒤로 이어진 축축한 굴', x: 8440, z: -2280, theme: 'moss' },
  { id: 'batcave', name: '박쥐 바위굴', desc: '바위 고원 밑으로 길게 뚫린 산적 은신처', x: -4540, z: -4000, theme: 'bat' },
  { id: 'tomb', name: '옛 왕의 지하 무덤', desc: '모래 피라미드 밑으로 내려가는 무덤 길', x: pyr.x, z: pyr.z + 16, theme: 'tomb', face: 0 },
  { id: 'shroomcave', name: '홀씨 굴', desc: '큰 버섯 뿌리가 천장을 뚫고 내려온 굴', x: -5970, z: -4050, theme: 'shroom' },
]

interface Look { floor: number; rock: number; glow: number; light: number; foes: EnemyKind[][]; boss: EnemyKind }
export const CAVE_LOOK: Record<CaveTheme, Look> = {
  ice: { floor: 0x9ab4c4, rock: 0xb8d4e8, glow: 0x9fe8ff, light: 0xb8e0ff, foes: [['wolf', 'wolf'], ['yeti']], boss: 'yeti' },
  crystal: { floor: 0x4e4854, rock: 0x7a6a8a, glow: 0xc08aff, light: 0xc8a8ff, foes: [['skeleton', 'skeleton'], ['skknight']], boss: 'guardian' },
  lava: { floor: 0x2e2420, rock: 0x4a3a32, glow: 0xff6a1a, light: 0xffa070, foes: [['mutant', 'mutant'], ['skknight', 'skeleton']], boss: 'colossus' },
  moss: { floor: 0x3e5a3a, rock: 0x5a7a56, glow: 0x7affb0, light: 0xa8ffc8, foes: [['assassin', 'assassin'], ['wraith'], ['spikeblob', 'spikeblob', 'bat']], boss: 'wraith' },
  bat: { floor: 0x6a5a48, rock: 0x857462, glow: 0xffc070, light: 0xffd8a0, foes: [['bandit', 'bandit'], ['bandit', 'assassin'], ['bat', 'bat', 'squid']], boss: 'banditchief' },
  tomb: { floor: 0xa48a62, rock: 0xb8a078, glow: 0xffd070, light: 0xffe0a0, foes: [['skeleton', 'skeleton'], ['wraith', 'skeleton'], ['squid', 'skmage']], boss: 'skknight' },
  shroom: { floor: 0x4a3a52, rock: 0x6a5a6a, glow: 0xb090ff, light: 0xd0b8ff, foes: [['wraith', 'cultist'], ['mutant'], ['spikeblob', 'mushbrute']], boss: 'cultist' },
}

// 굴 안쪽은 지도 밖 x = 40000 부근에 줄지어 있어요 (던전은 60000)
const BASE_X = 40000, GAP = 900
export const caveOrigin = (i: number) => ({ x: BASE_X + i * GAP, z: 0 })

interface Room { x: number; z: number; r: number }
interface Hall { ax: number; az: number; bx: number; bz: number; w: number }
export interface CaveLayout { def: CaveDef; i: number; ox: number; oz: number; rooms: Room[]; halls: Hall[]; exit: THREE.Vector3; spawn: THREE.Vector3; chest: THREE.Vector3; level: number }

function rng(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }

function layout(def: CaveDef, i: number, seed = 1009 + i * 7919, extra = 0): CaveLayout {
  const { x: ox, z: oz } = caveOrigin(i)
  const r = rng(seed)
  const rooms: Room[] = [{ x: ox, z: oz, r: 13 }]
  const halls: Hall[] = []
  let ang = -Math.PI / 2 // 들어가면 북쪽(-z)으로 깊어져요
  const n = 4 + (i % 2) + extra
  for (let k = 1; k <= n; k++) {
    const prev = rooms[k - 1]
    ang += (r() - 0.5) * 1.6
    const rr = k === n ? 22 : 12 + r() * 7
    const d = prev.r + rr + 14 + r() * 14
    const room = { x: prev.x + Math.cos(ang) * d, z: prev.z + Math.sin(ang) * d, r: rr }
    rooms.push(room)
    halls.push({ ax: prev.x, az: prev.z, bx: room.x, bz: room.z, w: 3.6 + r() * 1.4 })
  }
  // 곁가지 방 하나 (작은 보물 자리)
  const mid = rooms[2], sa = ang + (r() < 0.5 ? 1.6 : -1.6)
  const side = { x: mid.x + Math.cos(sa) * (mid.r + 20), z: mid.z + Math.sin(sa) * (mid.r + 20), r: 9 }
  rooms.push(side); halls.push({ ax: mid.x, az: mid.z, bx: side.x, bz: side.z, w: 3.2 })
  const last = rooms[n]
  const nat = nationAt(def.x, def.z)
  return {
    def, i, ox, oz, rooms, halls,
    exit: new THREE.Vector3(ox, 0, oz + 10),
    spawn: new THREE.Vector3(ox, 0, oz + 6),
    chest: new THREE.Vector3(last.x + Math.cos(ang) * (last.r - 5), 0, last.z + Math.sin(ang) * (last.r - 5)),
    level: Math.max(5, nat.lv[1] + 2),
  }
}
export const CAVE_LAYOUTS = CAVES.map((c, i) => layout(c, i))

// ───── 심연의 균열: 내려갈 때마다 새로 짓는 굴 (굴들 다음 칸을 써요) ─────
export const DEPTH_I = CAVES.length
const DEPTH_THEMES: CaveTheme[] = ['tomb', 'crystal', 'moss', 'ice', 'shroom', 'lava', 'bat']
let depthLayout: CaveLayout | null = null
export function makeDepthLayout(floor: number, seed: number) {
  const theme = DEPTH_THEMES[Math.floor((floor - 1) / 2) % DEPTH_THEMES.length]
  const def: CaveDef = { id: 'depth', name: `심연의 균열 ${floor}층`, desc: '내려갈수록 강해지는, 들어갈 때마다 모양이 바뀌는 균열', x: 0, z: 0, theme }
  depthLayout = layout(def, DEPTH_I, 1 + (seed % 2147483000), Math.min(3, Math.floor(floor / 4)))
  return depthLayout
}
export function caveAt(x: number): CaveLayout | null {
  if (x < BASE_X - GAP / 2 || x > BASE_X + GAP * (CAVES.length + 0.5)) return null
  const i = Math.round((x - BASE_X) / GAP)
  if (i === DEPTH_I) return depthLayout
  return CAVE_LAYOUTS[i] ?? null
}

function segInfo(x: number, z: number, h: Hall) {
  const dx = h.bx - h.ax, dz = h.bz - h.az, L2 = dx * dx + dz * dz
  const t = Math.max(0, Math.min(1, ((x - h.ax) * dx + (z - h.az) * dz) / L2))
  const px = h.ax + dx * t, pz = h.az + dz * t
  return { px, pz, d: Math.hypot(x - px, z - pz) }
}
/** 굴 안 걸을 수 있는 곳인지 (margin만큼 벽에서 떨어져서) */
export function caveInside(c: CaveLayout, x: number, z: number, margin = 0) {
  for (const r of c.rooms) if (Math.hypot(x - r.x, z - r.z) < r.r - margin) return true
  for (const h of c.halls) if (segInfo(x, z, h).d < h.w - margin) return true
  return false
}
/** 벽 밖으로 나가면 가장 가까운 안쪽으로 되돌려요 */
export function caveClamp(c: CaveLayout, p: { x: number; z: number }, margin = 0.5) {
  if (caveInside(c, p.x, p.z, margin)) return
  let bx = p.x, bz = p.z, bd = Infinity
  for (const r of c.rooms) {
    const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz) || 1e-4, lim = r.r - margin
    const gap = d - lim
    if (gap < bd) { bd = gap; bx = r.x + (dx / d) * lim; bz = r.z + (dz / d) * lim }
  }
  for (const h of c.halls) {
    const s = segInfo(p.x, p.z, h), lim = h.w - margin, d = s.d || 1e-4
    const gap = d - lim
    if (gap < bd) { bd = gap; bx = s.px + ((p.x - s.px) / d) * lim; bz = s.pz + ((p.z - s.pz) / d) * lim }
  }
  p.x = bx; p.z = bz
}

const UP = new THREE.Vector3(0, 1, 0)
const MM = (x: number, y: number, z: number, ry: number, sx: number, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(sx, sy, sz))

function floorTex(base: number) {
  const n = 256, cv = document.createElement('canvas'); cv.width = cv.height = n
  const c = cv.getContext('2d')!
  const col = new THREE.Color(base)
  c.fillStyle = '#' + col.getHexString(); c.fillRect(0, 0, n, n)
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let k = 0; k < 260; k++) {
    const d = r() * 0.14 - 0.07, cc = col.clone().offsetHSL(0, -0.05, d)
    c.fillStyle = `rgba(${(cc.r * 255) | 0},${(cc.g * 255) | 0},${(cc.b * 255) | 0},0.35)`
    c.beginPath(); c.ellipse(r() * n, r() * n, 4 + r() * 16, 3 + r() * 10, r() * 3, 0, 6.3); c.fill()
  }
  c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1
  for (let k = 0; k < 30; k++) { c.beginPath(); let x = r() * n, y = r() * n; c.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; c.lineTo(x, y) } c.stroke() }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 굴 안쪽을 모두 지어요 */
export function buildCaveInteriors(group: THREE.Group) {
  for (const c of CAVE_LAYOUTS) group.add(buildCaveInterior(c))
}
/** 굴 하나의 안쪽 (stairs: 보물 상자 대신 아래층으로 가는 문) */
export function buildCaveInterior(c: CaveLayout, stairs = false): THREE.Group {
  {
    const L = CAVE_LOOK[c.def.theme]
    const g = new THREE.Group()
    const tex = floorTex(L.floor)
    const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 })
    const r = rng(77 + c.i * 131)
    for (const room of c.rooms) {
      const geo = new THREE.CircleGeometry(room.r + 3, 36); geo.rotateX(-Math.PI / 2)
      const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (pos.getX(k) + room.x) / 9, (pos.getZ(k) + room.z) / 9)
      const m = new THREE.Mesh(geo, fm); m.position.set(room.x, 0.01, room.z); m.receiveShadow = true; g.add(m)
    }
    for (const h of c.halls) {
      const L2 = Math.hypot(h.bx - h.ax, h.bz - h.az)
      const geo = new THREE.PlaneGeometry(h.w * 2 + 2, L2); geo.rotateX(-Math.PI / 2)
      const m = new THREE.Mesh(geo, fm); m.position.set((h.ax + h.bx) / 2, 0.005, (h.az + h.bz) / 2); m.rotation.y = -Math.atan2(h.bz - h.az, h.bx - h.ax) + Math.PI / 2; m.receiveShadow = true; g.add(m)
    }
    // 벽: 방 둘레와 통로 양옆에 큰 바위
    const b = new Batcher()
    const wall = (x: number, z: number, k: number) => {
      if (caveInside(c, x, z, -0.5)) return
      const s = 1.5 + r() * 1.3
      b.add('nature.glb', `Rock_Big_${1 + (k % 2)}`, MM(x, -1 + r() * 1.2, z, r() * 6.3, s, s * (1.4 + r() * 0.8), s))
      if (k % 3 === 0) b.add('nature.glb', `Rock_Big_${1 + ((k + 1) % 2)}`, MM(x, 3.5 + r() * 2, z, r() * 6.3, s * 0.9, s * 1.2, s * 0.9))
    }
    let k = 0
    for (const room of c.rooms) {
      const n = Math.ceil((room.r * 2 * Math.PI) / 4.2)
      for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2; wall(room.x + Math.cos(a) * (room.r + 2.8), room.z + Math.sin(a) * (room.r + 2.8), k++) }
    }
    for (const h of c.halls) {
      const L2 = Math.hypot(h.bx - h.ax, h.bz - h.az), nx = -(h.bz - h.az) / L2, nz = (h.bx - h.ax) / L2
      for (let t = 0; t < L2; t += 4) for (const s of [-1, 1]) { const x = h.ax + (h.bx - h.ax) * (t / L2) + nx * s * (h.w + 2.6), z = h.az + (h.bz - h.az) * (t / L2) + nz * s * (h.w + 2.6); wall(x, z, k++) }
    }
    const rocks = b.build()
    rocks.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.color) { const mm = m.clone(); mm.color.multiply(new THREE.Color(L.rock)).multiplyScalar(0.9); (o as THREE.Mesh).material = mm } })
    g.add(rocks)
    // 종유석과 석순, 빛나는 결정
    const coneM = new THREE.MeshStandardMaterial({ color: L.rock, roughness: 0.9, flatShading: true })
    const glowM = new THREE.MeshStandardMaterial({ color: L.glow, emissive: L.glow, emissiveIntensity: 1.3, roughness: 0.3, flatShading: true })
    const cones: THREE.BufferGeometry[] = [], gems: THREE.BufferGeometry[] = []
    for (const room of c.rooms) {
      for (let j = 0; j < Math.round(room.r * 0.9); j++) {
        const a = r() * 6.3, d = room.r - 1.5 - r() * 3, x = room.x + Math.cos(a) * d, z = room.z + Math.sin(a) * d, h = 1 + r() * 2.6
        cones.push(new THREE.ConeGeometry(0.35 + r() * 0.4, h, 6).translate(x, h / 2, z))
        const hh = 1.5 + r() * 3; cones.push(new THREE.ConeGeometry(0.3 + r() * 0.35, hh, 6).rotateX(Math.PI).translate(room.x + Math.cos(a + 0.4) * (d - 2), 11 - hh / 2, room.z + Math.sin(a + 0.4) * (d - 2)))
      }
      for (let j = 0; j < 4 + Math.round(room.r / 4); j++) {
        const a = r() * 6.3, d = room.r - 0.8 - r() * 1.5, x = room.x + Math.cos(a) * d, z = room.z + Math.sin(a) * d
        for (let q = 0; q < 3; q++) { const o = new THREE.OctahedronGeometry(0.4 + r() * 0.35, 0); o.scale(1, 2 + r() * 1.5, 1); o.rotateZ((r() - 0.5) * 0.8); o.translate(x + (r() - 0.5) * 1.2, 0.6 + r() * 0.6, z + (r() - 0.5) * 1.2); gems.push(o) }
      }
    }
    const merge = (list: THREE.BufferGeometry[]) => { const out = list.map((q) => q.index ? q.toNonIndexed() : q); let cnt = 0; for (const q of out) cnt += q.attributes.position.count; const p = new Float32Array(cnt * 3), nn = new Float32Array(cnt * 3); let o = 0; for (const q of out) { p.set(q.attributes.position.array as Float32Array, o * 3); nn.set(q.attributes.normal.array as Float32Array, o * 3); o += q.attributes.position.count } const res = new THREE.BufferGeometry(); res.setAttribute('position', new THREE.BufferAttribute(p, 3)); res.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); res.computeVertexNormals(); return res }
    g.add(new THREE.Mesh(merge(cones), coneM), new THREE.Mesh(merge(gems), glowM))
    // 천장: 어두운 덮개
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
    for (const room of c.rooms) { minX = Math.min(minX, room.x - room.r); maxX = Math.max(maxX, room.x + room.r); minZ = Math.min(minZ, room.z - room.r); maxZ = Math.max(maxZ, room.z + room.r) }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(maxX - minX + 40, maxZ - minZ + 40), new THREE.MeshBasicMaterial({ color: 0x07060a, side: THREE.DoubleSide }))
    roof.rotation.x = Math.PI / 2; roof.position.set((minX + maxX) / 2, 14, (minZ + maxZ) / 2); g.add(roof)
    // 입구 쪽 빛 (밖으로 나가는 곳)
    const ex = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
    shaft.position.y = 7; ex.add(shaft)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.45 }))
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; ex.add(disc)
    ex.position.copy(c.exit); g.add(ex)
    if (stairs) {
      const gate = new THREE.Group(); gate.name = 'stairs'
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.28, 10, 40), new THREE.MeshStandardMaterial({ color: 0x2a1a3a, emissive: 0x8a4aff, emissiveIntensity: 1.6, roughness: 0.4 }))
      ring.position.y = 2.6; gate.add(ring)
      const core = new THREE.Mesh(new THREE.CircleGeometry(2, 32), new THREE.MeshBasicMaterial({ color: 0x6a2aff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
      core.position.y = 2.6; core.name = 'core'; gate.add(core)
      const pad = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ color: 0x9a6aff, transparent: true, opacity: 0.35, depthWrite: false }))
      pad.rotation.x = -Math.PI / 2; pad.position.y = 0.04; gate.add(pad)
      gate.position.copy(c.chest); gate.lookAt(c.rooms[c.rooms.length - 2].x, 0, c.rooms[c.rooms.length - 2].z)
      gate.visible = false
      g.add(gate)
      return g
    }
    // 보물 상자
    const chest = new THREE.Group()
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4424, roughness: 0.8 }), gold = new THREE.MeshStandardMaterial({ color: 0xe8c060, metalness: 0.7, roughness: 0.35, emissive: 0x3a2a08 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 1), wood); body.position.y = 0.45; chest.add(body)
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.6, 12, 1, false, 0, Math.PI), wood); lid.rotation.z = Math.PI / 2; lid.position.y = 0.9; chest.add(lid)
    for (const dx of [-0.6, 0, 0.6]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 1.04), gold); band.position.set(dx, 0.47, 0); chest.add(band) }
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.08), gold); lock.position.set(0, 0.7, 0.53); chest.add(lock)
    chest.position.copy(c.chest); chest.lookAt(c.rooms[c.rooms.length - 2].x, 0, c.rooms[c.rooms.length - 2].z)
    chest.traverse((o) => { o.castShadow = true })
    g.add(chest)
    return g
  }
}

/** 밖에서 보이는 굴 입구 (얼음 동굴과 무덤은 이미 바위와 피라미드가 있어서 횃불만) */
export function buildCaveEntrances(group: THREE.Group) {
  const torchM = new THREE.MeshStandardMaterial({ color: 0x5a3a22 }), fireM = new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xff7a1a, emissiveIntensity: 2.4 })
  const dark = new THREE.MeshBasicMaterial({ color: 0x050407 })
  for (const c of CAVES) {
    const g = new THREE.Group()
    const y = heightAt(c.x, c.z)
    // 산 위쪽을 등지고 내리막을 바라보게
    const e = 6, gx = heightAt(c.x + e, c.z) - heightAt(c.x - e, c.z), gz = heightAt(c.x, c.z + e) - heightAt(c.x, c.z - e)
    const face = c.face ?? Math.atan2(-gx, -gz)
    if (c.face === undefined) {
      const b = new Batcher()
      for (let i = 0; i < 14; i++) {
        const a = Math.PI * 0.1 + (i / 13) * Math.PI * 0.8, s = 1.8 + (i % 3) * 0.5
        b.add('nature.glb', `Rock_Big_${1 + (i % 2)}`, MM(Math.cos(a) * 6.5, -1 + Math.sin(a) * 6, -2.5 - (i % 2), i * 1.3, s, s, s))
      }
      for (let i = 0; i < 6; i++) b.add('nature.glb', `Rock_Big_${1 + (i % 2)}`, MM(-7 + i * 2.8, 7 + (i % 2), -4, i, 2.6, 1.8, 2.6))
      const rocks = b.build(); g.add(rocks)
      const hole = new THREE.Mesh(new THREE.CircleGeometry(4, 24, 0, Math.PI), dark); hole.position.set(0, 0, -2.2); g.add(hole)
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), dark); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.05, -4.5); g.add(floor)
    }
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.2, 6), torchM); post.position.set(s * 4.6, 1.1, 0.6); g.add(post)
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 7), fireM); fire.position.set(s * 4.6, 2.5, 0.6); g.add(fire)
    }
    g.position.set(c.x, y, c.z); g.rotation.y = face
    group.add(g)
  }
}
/** 입구 앞 (굴에서 나올 때 서는 곳) */
export function caveDoor(c: CaveDef) {
  const e = 6, gx = heightAt(c.x + e, c.z) - heightAt(c.x - e, c.z), gz = heightAt(c.x, c.z + e) - heightAt(c.x, c.z - e)
  const face = c.face ?? Math.atan2(-gx, -gz)
  const x = c.x + Math.sin(face) * 5, z = c.z + Math.cos(face) * 5
  return { x, z, face }
}
