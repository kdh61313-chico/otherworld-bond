// 대륙의 도시와 마을 짓기: 나라마다 모양이 달라요
//  서쪽 왕국 · 호수 공국 · 변경백령 · 개척령 · 자유시 · 설원 → 모듈식 집 (색과 지붕이 동네마다 달라요)
//  동쪽 제국 → 붉은 기둥과 휜 기와지붕, 사막 → 흙벽돌 평지붕과 둥근 지붕, 늪 → 기둥 위 집, 군도 → 흰 벽 집과 등대
import * as THREE from 'three'
import { heightAt, coastZ } from './terrain'
import { CTOWNS, ROADS, lakeAt, type CTown, type Landmark, levelAt } from './continent'
import { Batcher, Scatter, buildHouse, buildTower, INTERIORS, WINDOW_PANES, type Box } from './kit'
import { Merger, roofGeo, M as MM, BOX, CYL } from './east'
import { signBoard } from './city'
import { makeTent, makeCampfire } from './props'
import { interiors, windowPanes, LAMP_MAT, LAMPS } from '../engine/atmos'
import { rng } from './noise'
import type { TownBuilt, FolkSpec } from './stream'
import type { EnemyKind } from '../data'

type Collider = { x: number; z: number; r: number }
export interface TownCtx {
  tileMat(name: string, tint: number, repeat: number): THREE.MeshStandardMaterial
  quality: 'low' | 'high'
  /** 이 도시에 사는 스승들 (전직 시험) */
  masters(townId: string): { name: string; title: string; outfit: string; body: 'm' | 'f'; style?: 'peasant' | 'ranger' }[]
  spawn(kind: EnemyKind, x: number, z: number, level: number): unknown
  unspawn(s: unknown): void
}

const UP = new THREE.Vector3(0, 1, 0)
const std = (c: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o })
// 재질은 도시끼리 같이 써요 (치울 때 버리지 않아요)
const MAT = {
  wood: std(0x5a3a22), darkwood: std(0x3a2618), red: std(0x9a2a22, { roughness: 0.7 }), cream: std(0xe6d8bc, { roughness: 0.9 }),
  roofE: std(0x2c363a, { roughness: 0.75, side: THREE.DoubleSide }), gold: std(0xd8a840, { roughness: 0.4, metalness: 0.5 }),
  adobe: std(0xd8b888, { roughness: 0.95 }), adobe2: std(0xc8a070, { roughness: 0.95 }), adobe3: std(0xe8d0a8, { roughness: 0.95 }),
  domeW: std(0xf4f0e8, { roughness: 0.6 }), domeB: std(0x3a6ab0, { roughness: 0.5 }), domeG: std(0xd8a840, { roughness: 0.35, metalness: 0.5 }),
  dark: std(0x2a2018), cloth: [std(0xb83a2a, { side: THREE.DoubleSide }), std(0x2a6ab0, { side: THREE.DoubleSide }), std(0xd8a030, { side: THREE.DoubleSide }), std(0x3a8a5a, { side: THREE.DoubleSide }), std(0x8a3a8a, { side: THREE.DoubleSide })],
  log: std(0x6a4a30, { roughness: 0.95 }), snowRoof: std(0xf0f4f8, { roughness: 0.9 }), white: std(0xf8f6f0), redband: std(0xc03a2a),
  water: new THREE.MeshStandardMaterial({ color: 0x6ab0d8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }),
  rune: new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x4ab8ff, emissiveIntensity: 1.6, roughness: 0.3 }),
  bone: std(0xe8e0c8, { roughness: 0.8 }), crystal: std(0x9a5ad8, { emissive: 0x6a2ab0, emissiveIntensity: 1.1, roughness: 0.3, flatShading: true }),
  moss: std(0x6a7a5a, { roughness: 1 }), egg: std(0xd8d0b0, { roughness: 0.5 }), hay: std(0xc8a858), soil: std(0x5a3e28, { roughness: 1 }),
}

/** 동네 색 */
const PALETTE: Record<string, { plaster?: number[]; roof?: number[]; trim?: number[] }> = {
  west: { plaster: [0xffffff, 0xfff1d6, 0xffe2c4, 0xf4e0e0], roof: [0xc0503a, 0xa8402e, 0xb06a3a, 0x8a5a3a] },
  lake: { plaster: [0xffffff, 0xeef4fa, 0xe4eef6], roof: [0x3c5e9a, 0x4a6fae, 0x2f4e86, 0x5a7ab0], trim: [0xffffff, 0xc8d4e0] },
  march: { plaster: [0xb8b0a0, 0x9a9286, 0xa8a090], roof: [0x3a3a40, 0x4a4048, 0x2a2e34], trim: [0x5a4a3a, 0x3a2e24] },
  frontier: { plaster: [0xe8d4b0, 0xd8c098, 0xe0c8a0], roof: [0x5a7a3a, 0x6a5a3a, 0x4e6a34], trim: [0x7a5a3a, 0x6a4a2a] },
  mountain: { plaster: [0xc8c0b0, 0xb8b0a4], roof: [0x5a5a66, 0x4a4a55, 0x6a6470], trim: [0x6a6a6a, 0x5a5048] },
  snow: { plaster: [0xd8ccb8, 0xc8b8a0, 0xbca88c], roof: [0xf2f6fa, 0xe8eef4], trim: [0x5a4030, 0x4a3020] },
  isle: { plaster: [0xffffff, 0xf4f0e0, 0xe8f4f0], roof: [0x2a9a9a, 0xd8803a, 0x3a8ac0, 0x2a8a7a], trim: [0xffffff] },
  swamp: { plaster: [0x8a9a6a, 0x9a8a6a, 0x7a8a62], roof: [0x4a5a3a, 0x5a4a3a, 0x3e4a30], trim: [0x4a3a2a] },
  waste: { plaster: [0x9a9290, 0x8a8280], roof: [0x3a3438, 0x4a3a48], trim: [0x3a3030] },
}
const STONE_TINT: Record<string, number> = { west: 0xc8c0b0, lake: 0xe8ecf0, march: 0x8a867c, frontier: 0x9a8a78, mountain: 0x8a8680, snow: 0xb8c0c8, desert: 0xd8b888, east: 0x8a8480, isle: 0xe8e4d8, swamp: 0x6a705a, waste: 0x6a6268 }
const VENDOR_ROLE: Record<string, string[]> = {
  west: ['shop_bread', 'shop_herb', 'shop_bread'], lake: ['shop_fish', 'shop_bread', 'shop_herb'], march: ['shop_beast', 'shop_herb'], frontier: ['shop_bread', 'shop_beast'],
  mountain: ['shop_dwarf', 'shop_bread'], snow: ['shop_beast', 'shop_bread'], desert: ['shop_herb', 'shop_bread'], east: ['shop_east', 'shop_herb', 'shop_east'],
  isle: ['shop_fish', 'shop_mer'], swamp: ['shop_herb', 'shop_fish'], waste: ['shop_dwarf', 'shop_herb'],
}
const NAMES: Record<string, { m: string[]; f: string[] }> = {
  west: { m: ['알릭', '세드릭', '가레스', '에드윈', '로완', '퍼시', '헨리', '오스윈', '바일', '트리스탄'], f: ['엘레나', '로웨나', '아이린', '메이벨', '클로에', '이솔데', '그웬', '릴리안'] },
  east: { m: ['장위', '왕호', '이청', '조운', '마량', '한석', '두강', '육평', '진무', '백우'], f: ['소련', '하연', '유화', '진아', '설향', '매화', '연희', '옥란'] },
  desert: { m: ['카심', '자이드', '라시드', '타릭', '오마르', '하킴', '사미르'], f: ['라일라', '야스민', '사미라', '나디아', '자라', '아미나'] },
  snow: { m: ['비요른', '울프릭', '하랄', '토르빈', '스벤', '에길', '라그나'], f: ['시그리드', '잉그리드', '아스트리드', '프레야', '헬가', '솔베이'] },
  swamp: { m: ['모스', '크로크', '바렌', '네트', '포그', '룩'], f: ['미라', '윌로', '페른', '리디', '세지'] },
  isle: { m: ['마루', '카이', '노아', '파도', '토마', '산호'], f: ['마리나', '코랄', '하나', '루아', '미오', '나미'] },
}
const ROLE_LABEL: Record<string, string> = { shop_bread: '식료품 상인', shop_herb: '약초상', shop_fish: '생선 장수', shop_beast: '모피 상인', shop_dwarf: '광석 상인', shop_east: '비단 상인', shop_mer: '산호 상인' }

function roadDirs(t: CTown) {
  const dirs: number[] = []
  for (const r of ROADS) for (let i = 0; i < r.length; i++) {
    if (Math.abs(r[i][0] - t.x) > 1 || Math.abs(r[i][1] - t.z) > 1) continue
    for (const j of [i - 1, i + 1]) if (j >= 0 && j < r.length) dirs.push(Math.atan2(r[j][1] - t.z, r[j][0] - t.x))
  }
  // 길이 하나도 안 닿으면 남북으로
  if (!dirs.length) dirs.push(Math.PI / 2, -Math.PI / 2)
  return dirs
}

export function* buildTown(t: CTown, ctx: TownCtx): Generator<void, TownBuilt> {
  const g = new THREE.Group()
  const b = new Batcher(), mg = new Merger(), trees = new Scatter('nature.glb', 512)
  const cols: Collider[] = [], boxes: Box[] = []
  const lamps: THREE.Vector3[] = []
  const folk: FolkSpec[] = []
  const r = rng(t.x * 31 + t.z * 17 + 5)
  const hi = ctx.quality === 'high'
  const st = t.style
  const stone = ctx.tileMat('Floor_UnevenBrick', STONE_TINT[st] ?? 0xb8b0a0, 0.25)
  const pave = ctx.tileMat('Floor_UnevenBrick', STONE_TINT[st] ?? 0xb8b0a0, 2.2)
  const Y = (x: number, z: number) => heightAt(x, z)
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material, ry = 0) => mg.add(BOX, m, MM(x, y + sy / 2, z, ry, sx, sy, sz))
  const cyl = (x: number, y: number, z: number, rr: number, hh: number, m: THREE.Material) => mg.add(CYL, m, MM(x, y + hh / 2, z, 0, rr * 2, hh, rr * 2))
  const dirs = roadDirs(t)
  const names = NAMES[st] ?? NAMES[st === 'east' ? 'east' : 'west'] ?? NAMES.west
  const nm = (body: 'm' | 'f') => { const l = body === 'm' ? names.m : names.f; return l[(r() * l.length) | 0] }
  const plazaR = t.kind === 'capital' ? 24 : t.kind === 'town' || t.kind === 'port' ? 15 : 10
  const placed: { x: number; z: number; r: number }[] = []
  const free = (x: number, z: number, rr: number) => placed.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + rr)
  const streetHalf = t.kind === 'capital' ? 5 : 3.5
  const onStreet = (x: number, z: number, pad: number) => dirs.some((a) => {
    const dx = Math.cos(a), dz = Math.sin(a)
    const px = x - t.x, pz = z - t.z
    const along = px * dx + pz * dz
    return along > 0 && Math.abs(-px * dz + pz * dx) < streetHalf + pad
  })
  const dry = (x: number, z: number) => Y(x, z) > (st === 'swamp' ? 0.4 : 0.7) && !lakeAt(x, z, 1.08)
  placed.push({ x: t.x, z: t.z, r: plazaR })

  // ───── 집 한 채 ─────
  const house = (x: number, z: number, ry: number, big: boolean) => {
    const seed = Math.floor(r() * 99999) + 1
    if (st === 'east') return eastHouse(x, z, ry, big)
    if (st === 'desert') return desertHouse(x, z, ry, big)
    const w = (big ? 8 : r() < 0.5 ? 6 : 4) as 4 | 6 | 8
    const ls = w === 4 ? [4, 6, 8] : w === 6 ? [6, 8, 10] : [8, 10, 12]
    const l = ls[(r() * ls.length) | 0]
    const floors = (big ? 2 + (r() < 0.4 ? 1 : 0) : r() < 0.35 ? 2 : 1) as 1 | 2 | 3
    const stilt = st === 'swamp' ? 1.7 : 0
    const gy = Y(x, z)
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, gy + stilt, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1, 1, 1))
    const bx = buildHouse(b, base, { w, l, floors, brick: st === 'mountain' || st === 'march' || r() < 0.3, seed, chimney: st === 'snow' || r() < 0.4, palette: PALETTE[st] })
    // 받침: 늪은 기둥, 나머지는 돌 받침
    if (stilt) {
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) { const [px, pz] = rot(x, z, ry, sx * (w / 2 - 0.3), sz * (l / 2 - 0.3)); cyl(px, Y(px, pz) - 1, pz, 0.16, stilt + 1, MAT.darkwood) }
      box(x, gy + stilt - 0.15, z, w + 0.4, 0.3, l + 0.4, MAT.wood, ry)
      const [sx2, sz2] = rot(x, z, ry, 0, l / 2 + 1.6); box(sx2, Y(sx2, sz2), sz2, 1.4, 0.2, 3, MAT.wood, ry)
    } else box(x, gy - 0.6, z, w + 0.5, 0.75, l + 0.5, stone, ry)
    if (st === 'snow') box(x, gy - 0.05, z, w + 1.2, 0.12, l + 1.2, MAT.snowRoof, ry)
    boxes.push({ x, z, hw: bx.hw, hd: bx.hd, rot: ry })
    return Math.max(w, l)
  }
  const rot = (cx: number, cz: number, ry: number, dx: number, dz: number) => [cx + dx * Math.cos(ry) + dz * Math.sin(ry), cz - dx * Math.sin(ry) + dz * Math.cos(ry)] as const
  const roofs = new Map<string, THREE.BufferGeometry>()
  const eroof = (x: number, y: number, z: number, ry: number, w: number, d: number, hh: number) => {
    const k = `${w.toFixed(1)}|${d.toFixed(1)}|${hh.toFixed(1)}`
    let geo = roofs.get(k)
    if (!geo) roofs.set(k, (geo = roofGeo(w, d, hh)))
    mg.add(geo, MAT.roofE, MM(x, y, z, ry))
    box(x, y + hh - 0.05, z, Math.max(0.3, Math.abs(w - d) + 0.4), 0.22, 0.3, MAT.gold, ry + (w > d ? 0 : Math.PI / 2))
  }
  const lantern = (x: number, y: number, z: number) => { mg.add(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10), LAMP_MAT, MM(x, y, z)); box(x, y + 0.23, z, 0.3, 0.04, 0.3, MAT.darkwood); box(x, y - 0.25, z, 0.3, 0.04, 0.3, MAT.darkwood) }
  // 동쪽 기와집 (층마다 줄어요)
  const pav = (cx: number, cz: number, ry: number, w: number, d: number, floors = 1, open = false) => {
    const gy = Y(cx, cz)
    box(cx, gy - 0.4, cz, w + 1.2, 1.0, d + 1.2, stone, ry)
    let y = gy + 0.6
    for (let f = 0; f < floors; f++) {
      const k = 1 - f * 0.18, fw = w * k, fd = d * k, fh = f === 0 ? 3.4 : 2.6
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * fw / 2, sz * fd / 2); cyl(px, y, pz, 0.24, fh, MAT.red) }
      for (let i = 1; i < Math.round(fw / 3); i++) for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, -fw / 2 + (i * fw) / Math.round(fw / 3), sz * fd / 2); cyl(px, y, pz, 0.2, fh, MAT.red) }
      if (!open) {
        box(cx, y, cz, fw - 0.3, fh - 0.5, fd - 0.3, MAT.cream, ry)
        for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, 0, sz * (fd / 2 - 0.12)); box(px, y + fh * 0.35, pz, fw * 0.8, fh * 0.35, 0.08, MAT.darkwood, ry) }
      }
      box(cx, y + fh - 0.3, cz, fw + 0.3, 0.35, fd + 0.3, MAT.red, ry)
      eroof(cx, y + fh, cz, ry, fw + 2.4, fd + 2.4, f === floors - 1 ? 2.2 : 1.1)
      if (f === 0) for (const sx of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * (fw / 2 - 0.3), fd / 2 + 0.9); lantern(px, y + fh - 0.9, pz) }
      y += fh + (f === floors - 1 ? 0 : 0.9)
    }
    boxes.push({ x: cx, z: cz, hw: (w + 1.2) / 2, hd: (d + 1.2) / 2, rot: ry })
  }
  const eastHouse = (x: number, z: number, ry: number, big: boolean) => { const w = big ? 9 : 6 + r() * 2, d = big ? 6.5 : 4.5 + r() * 1.5; pav(x, z, ry, w, d, big && r() < 0.6 ? 2 : 1); return w + 1.2 }
  // 사막 흙벽돌 집
  const desertHouse = (x: number, z: number, ry: number, big: boolean) => {
    const w = big ? 9 + r() * 3 : 5 + r() * 3, d = big ? 8 + r() * 2 : 5 + r() * 2.5, h = big ? 6.5 : r() < 0.4 ? 6 : 3.6
    const gy = Y(x, z), m = [MAT.adobe, MAT.adobe2, MAT.adobe3][(r() * 3) | 0]
    box(x, gy - 0.3, z, w, h + 0.3, d, m, ry)
    // 지붕 난간과 처마 기둥
    for (const [ox, oz, sx, sz] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d], [-w / 2 + 0.15, 0, 0.3, d]] as const) { const [px, pz] = rot(x, z, ry, ox, oz); box(px, gy + h, pz, sx, 0.55, sz, m, ry) }
    for (let i = 0; i < 4; i++) { const [px, pz] = rot(x, z, ry, -w / 2 + 0.9 + i * (w - 1.8) / 3, d / 2 + 0.05); cyl(px, gy + h - 0.5, pz, 0.08, 0.25, MAT.darkwood) }
    // 문과 창
    { const [px, pz] = rot(x, z, ry, 0, d / 2 + 0.02); box(px, gy, pz, 1.3, 2.3, 0.1, MAT.dark, ry) }
    for (const sx of [-1, 1]) for (let fl = 0; fl < (h > 5 ? 2 : 1); fl++) { const [px, pz] = rot(x, z, ry, sx * w * 0.3, d / 2 + 0.02); box(px, gy + 1.3 + fl * 2.6, pz, 0.7, 0.9, 0.1, MAT.dark, ry) }
    // 차양
    if (r() < 0.6) { const [px, pz] = rot(x, z, ry, 0, d / 2 + 0.8); mg.add(BOX, MAT.cloth[(r() * 5) | 0], new THREE.Matrix4().compose(new THREE.Vector3(px, gy + 2.6, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, ry, 0, 'YXZ')), new THREE.Vector3(2.4, 0.05, 1.7))) }
    if (big || r() < 0.25) { const dm = [MAT.domeW, MAT.domeB, MAT.domeG][(r() * 3) | 0]; const dr = Math.min(w, d) * 0.32; mg.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dm, MM(x, gy + h, z, 0, dr, dr * 1.15, dr)) }
    boxes.push({ x, z, hw: w / 2 + 0.2, hd: d / 2 + 0.2, rot: ry })
    return Math.max(w, d)
  }
  const stall = (x: number, z: number, ry: number) => {
    const gy = Y(x, z), cl = MAT.cloth[(r() * 5) | 0]
    const [ax, az] = rot(x, z, ry, 0, 0)
    box(ax, gy, az, 2.8, 0.95, 1.2, MAT.wood, ry)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * 1.35, sz * 0.75); cyl(px, gy, pz, 0.05, 2.4, MAT.darkwood) }
    mg.add(BOX, cl, new THREE.Matrix4().compose(new THREE.Vector3(x, gy + 2.45, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, ry, 0, 'YXZ')), new THREE.Vector3(3.1, 0.06, 1.9)))
    for (let i = 0; i < 4; i++) { const [px, pz] = rot(x, z, ry, -1 + i * 0.66, 0); mg.add(new THREE.SphereGeometry(0.18, 8, 6), MAT.cloth[(i + 2) % 5], MM(px, gy + 1.08, pz)) }
    cols.push({ x, z, r: 1.6 })
  }
  const lamp = (x: number, z: number) => {
    const gy = Y(x, z)
    if (st === 'east') { cyl(x, gy, z, 0.08, 3, MAT.darkwood); lantern(x, gy + 3.1, z) } else {
      cyl(x, gy, z, 0.07, 3.4, MAT.dark)
      mg.add(BOX, LAMP_MAT, MM(x, gy + 3.55, z, 0, 0.34, 0.44, 0.34))
      mg.add(new THREE.ConeGeometry(0.32, 0.3, 4), MAT.dark, MM(x, gy + 3.92, z, Math.PI / 4))
    }
    const p = new THREE.Vector3(x, gy + 3.3, z); lamps.push(p); LAMPS.push(p)
    cols.push({ x, z, r: 0.3 })
  }
  const well = (x: number, z: number) => {
    const gy = Y(x, z)
    mg.add(new THREE.CylinderGeometry(1.2, 1.3, 0.9, 16, 1, true), stone, MM(x, gy + 0.45, z))
    mg.add(new THREE.CircleGeometry(1.15, 16).rotateX(-Math.PI / 2), MAT.water, MM(x, gy + 0.6, z))
    for (const s of [-1, 1]) cyl(x + s * 1.1, gy, z, 0.08, 2.4, MAT.wood)
    mg.add(new THREE.ConeGeometry(1.8, 1, 4), st === 'snow' ? MAT.snowRoof : MAT.darkwood, MM(x, gy + 2.9, z, Math.PI / 4))
    cols.push({ x, z, r: 1.5 })
  }
  const fountain = (x: number, z: number, rr: number) => {
    const gy = Y(x, z)
    mg.add(new THREE.CylinderGeometry(rr, rr + 0.3, 0.8, 28, 1, true), stone, MM(x, gy + 0.4, z))
    mg.add(new THREE.CylinderGeometry(rr + 0.3, rr + 0.3, 0.15, 28), stone, MM(x, gy + 0.05, z))
    mg.add(new THREE.CircleGeometry(rr - 0.05, 28).rotateX(-Math.PI / 2), MAT.water, MM(x, gy + 0.62, z))
    cyl(x, gy, z, 0.5, 2.6, stone); mg.add(new THREE.CylinderGeometry(1.4, 0.4, 0.4, 16), stone, MM(x, gy + 2.6, z))
    // 가운데 석상 (칼을 든 기사 / 동쪽은 용 기둥 / 사막은 금빛 구슬)
    if (st === 'desert') mg.add(new THREE.SphereGeometry(0.7, 14, 10), MAT.domeG, MM(x, gy + 3.5, z))
    else { cyl(x, gy + 2.8, z, 0.35, 1.6, stone); mg.add(new THREE.SphereGeometry(0.3, 10, 8), stone, MM(x, gy + 4.7, z)); box(x + 0.45, gy + 3.4, z, 0.08, 1.8, 0.08, MAT.gold) }
    cols.push({ x, z, r: rr + 0.3 })
  }
  // 이동 석판: 가 본 마을끼리 금화를 내고 순간이동해요
  const waystone = (x: number, z: number) => {
    const gy = Y(x, z)
    box(x, gy - 0.2, z, 3, 0.5, 3, stone)
    mg.add(new THREE.CylinderGeometry(0.35, 0.65, 3.6, 4), ctx.tileMat('Floor_UnevenBrick', 0x5a5a66, 0.2), MM(x, gy + 2.1, z, Math.PI / 4))
    for (let i = 0; i < 4; i++) mg.add(new THREE.BoxGeometry(0.06, 0.5, 0.55), MAT.rune, MM(x + Math.cos(i * Math.PI / 2 + Math.PI / 4) * 0.42, gy + 2.2 + (i % 2) * 0.5, z + Math.sin(i * Math.PI / 2 + Math.PI / 4) * 0.42, -i * Math.PI / 2 - Math.PI / 4))
    mg.add(new THREE.OctahedronGeometry(0.32, 0), MAT.rune, MM(x, gy + 4.3, z))
    cols.push({ x, z, r: 1 })
    return new THREE.Vector3(x, gy, z)
  }

  // ───── 성벽 (왕도) ─────
  const wall = (R: number, hh: number) => {
    const gates = dirs.map((a) => a)
    const N = Math.round((2 * Math.PI * R) / 9)
    const wm = st === 'east' ? ctx.tileMat('Floor_UnevenBrick', 0x7a7470, 0.4) : st === 'desert' ? ctx.tileMat('Floor_UnevenBrick', 0xd8b080, 0.4) : ctx.tileMat('Floor_UnevenBrick', STONE_TINT[st] ?? 0xa8a094, 0.4)
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2
      if (gates.some((ga) => Math.abs(Math.atan2(Math.sin(am - ga), Math.cos(am - ga))) < 8 / R)) continue
      const x = t.x + Math.cos(am) * R, z = t.z + Math.sin(am) * R
      const len = 2 * R * Math.sin((a1 - a0) / 2) + 0.4
      const ry = -am + Math.PI / 2
      const gy = Math.min(Y(x, z), t.y + 2)
      if (Y(x, z) < 0.5) continue
      box(x, gy - 2, z, len, hh + 2, 3, wm, ry)
      for (let k = -1; k <= 1; k++) { const [px, pz] = rot(x, z, ry, k * len / 3, 1.3); box(px, gy + hh, pz, 1.1, 1, 0.5, wm, ry) }
      boxes.push({ x, z, hw: len / 2, hd: 1.6, rot: ry })
      if (i % 6 === 0) {
        if (st === 'east') { pav(x, z, ry, 6, 5, 2) } else {
          cyl(x, gy - 2, z, 3.2, hh + 6, wm)
          mg.add(new THREE.ConeGeometry(4, 5, 12), st === 'desert' ? MAT.domeG : st === 'lake' ? MAT.domeB : MAT.roofE, MM(x, gy + hh + 4, z))
          cols.push({ x, z, r: 3.4 })
        }
      }
    }
    // 성문: 탑 둘과 위를 잇는 다리
    for (const ga of gates) {
      const x = t.x + Math.cos(ga) * R, z = t.z + Math.sin(ga) * R
      const gy = Y(x, z), ry = -ga + Math.PI / 2
      if (st === 'east') { const [px, pz] = rot(x, z, ry, 0, 0); pav(px, pz, ry + Math.PI / 2, 14, 6, 2, true); boxes.pop(); for (const s of [-1, 1]) { const [qx, qz] = rot(x, z, ry, s * 6.5, 0); boxes.push({ x: qx, z: qz, hw: 1.2, hd: 3.6, rot: ry }) }; continue }
      for (const s of [-1, 1]) {
        const [px, pz] = rot(x, z, ry, s * 7, 0)
        box(px, gy - 1, pz, 5, hh + 6, 5, wm, ry)
        for (let k = -1; k <= 1; k++) { const [qx, qz] = rot(px, pz, ry, k * 1.6, 2.2); box(qx, gy + hh + 5, qz, 1, 1.1, 0.6, wm, ry) }
        boxes.push({ x: px, z: pz, hw: 2.6, hd: 2.6, rot: ry })
      }
      box(x, gy + hh + 0.5, z, 9.5, 2.5, 4.5, wm, ry)
      // 깃발
      for (const s of [-1, 1]) { const [px, pz] = rot(x, z, ry, s * 3, 2.4); mg.add(BOX, MAT.cloth[st === 'desert' ? 2 : st === 'lake' ? 1 : st === 'march' ? 3 : 0], MM(px, gy + hh - 2.5, pz, ry, 1.4, 3.4, 0.05)) }
      lamp(t.x + Math.cos(ga) * (R - 6) + Math.cos(ga + Math.PI / 2) * 5, t.z + Math.sin(ga) * (R - 6) + Math.sin(ga + Math.PI / 2) * 5)
      folk.push({ name: `성문 경비병 ${nm('m')}`, role: 'guard', body: 'm', x: t.x + Math.cos(ga) * (R - 4) + Math.cos(ga + Math.PI / 2) * 3.5, z: t.z + Math.sin(ga) * (R - 4) + Math.sin(ga + Math.PI / 2) * 3.5, yaw: ga - Math.PI / 2 + Math.PI, outfit: '#3a4a8a', style: 'ranger' })
    }
  }
  // 울타리 (개척령·변경백령 마을은 통나무 울짱)
  const palisade = (R: number) => {
    const N = Math.round((2 * Math.PI * R) / 1.1)
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2
      if (dirs.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 6 / R)) continue
      const x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R
      if (Y(x, z) < 0.6) continue
      const hh = 3 + (i % 3) * 0.3
      cyl(x, Y(x, z) - 0.3, z, 0.26, hh, MAT.log)
      mg.add(new THREE.ConeGeometry(0.26, 0.5, 6), MAT.log, MM(x, Y(x, z) + hh - 0.05, z))
      if (i % 2 === 0) cols.push({ x, z, r: 0.6 })
    }
  }

  // ───── 거리와 집 ─────
  const want = t.kind === 'capital' ? (hi ? 95 : 60) : t.kind === 'town' || t.kind === 'port' ? (hi ? 22 : 15) : t.kind === 'village' ? (hi ? 9 : 6) : t.kind === 'sect' ? 7 : t.kind === 'fort' ? 5 : t.kind === 'inn' ? 2 : t.kind === 'hut' ? 1 : 0
  let built = 0
  // 1) 길을 따라 양옆에 집
  for (const a of dirs) {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx
    for (let d = plazaR + 6; d < t.r - 8 && built < want; d += 10 + r() * 3) for (const side of [-1, 1]) {
      if (built >= want) break
      const depth = 4 + r() * 2
      const x = t.x + dx * d + px * side * (streetHalf + depth + 1.5), z = t.z + dz * d + pz * side * (streetHalf + depth + 1.5)
      if (!free(x, z, 5.5) || !dry(x, z) || Math.hypot(x - t.x, z - t.z) > t.r - 6) continue
      const ry = Math.atan2(-side * px, -side * pz)
      const sz = house(x, z, ry, t.kind === 'capital' && r() < 0.35)
      placed.push({ x, z, r: sz * 0.62 })
      built++
      if (built % 3 === 0) yield
    }
  }
  // 2) 남은 집은 빈터에 (가장 가까운 길이나 광장을 바라봐요)
  for (let k = 0; k < 900 && built < want; k++) {
    const a = r() * Math.PI * 2, d = plazaR + 8 + Math.sqrt(r()) * (t.r - plazaR - 14)
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    if (!free(x, z, 6) || !dry(x, z) || onStreet(x, z, 4)) continue
    let ry = Math.atan2(t.x - x, t.z - z)
    let best = Infinity
    for (const ga of dirs) {
      const dx = Math.cos(ga), dz = Math.sin(ga), along = (x - t.x) * dx + (z - t.z) * dz
      if (along < 0) continue
      const off = -(x - t.x) * dz + (z - t.z) * dx
      if (Math.abs(off) < best) { best = Math.abs(off); ry = Math.atan2(off > 0 ? dz : -dz, off > 0 ? -dx : dx) }
    }
    if (best > 30) ry = Math.atan2(t.x - x, t.z - z)
    const sz = house(x, z, ry, t.kind === 'capital' && r() < 0.25)
    placed.push({ x, z, r: sz * 0.62 })
    built++
    if (built % 3 === 0) yield
  }
  // ───── 구역: 공원, 훈련장, 마구간, 창고 마당, 텃밭 (빈터를 쓸모 있게) ─────
  const hedge = st === 'desert' ? null : st === 'snow' || st === 'mountain' ? 'Bush_Large' : 'Bush_Long_1'
  const bench = (x: number, z: number, ry: number) => {
    const gy = Y(x, z)
    box(x, gy + 0.42, z, 1.7, 0.08, 0.5, MAT.wood, ry)
    const [bx2, bz2] = rot(x, z, ry, 0, -0.24); box(bx2, gy + 0.5, bz2, 1.7, 0.5, 0.07, MAT.wood, ry)
    for (const s of [-1, 1]) { const [lx, lz] = rot(x, z, ry, s * 0.7, 0); box(lx, gy, lz, 0.1, 0.42, 0.45, MAT.dark, ry) }
    cols.push({ x, z, r: 0.7 })
  }
  const bed = (x: number, z: number, ry: number, w: number, d: number) => {
    const gy = Y(x, z)
    box(x, gy - 0.1, z, w + 0.3, 0.35, d + 0.3, stone, ry)
    box(x, gy + 0.12, z, w, 0.12, d, MAT.dark, ry)
    for (let i = 0; i < Math.round(w / 1.2); i++) { const [fx, fz] = rot(x, z, ry, -w / 2 + 0.6 + i * 1.2, 0); trees.add(st === 'desert' ? 'Bush_Common' : 'Bush_Common_Flowers', MM(fx, gy + 0.15, fz, r() * 6, 0.7, 0.7, 0.7)) }
  }
  const dummy = (x: number, z: number, ry: number) => {
    const gy = Y(x, z)
    cyl(x, gy, z, 0.09, 1.9, MAT.darkwood)
    box(x, gy + 1.45, z, 1.3, 0.12, 0.12, MAT.darkwood, ry)
    mg.add(new THREE.CylinderGeometry(0.32, 0.36, 0.8, 10), MAT.hay, MM(x, gy + 1.25, z))
    mg.add(new THREE.SphereGeometry(0.24, 10, 8), MAT.hay, MM(x, gy + 1.9, z))
    cols.push({ x, z, r: 0.45 })
  }
  const fence = (x: number, z: number, ry: number, w: number, d: number, gap: boolean) => {
    const gy = Y(x, z)
    const side = (ax: number, az: number, bx3: number, bz3: number, open: boolean) => {
      const len = Math.hypot(bx3 - ax, bz3 - az), n = Math.max(1, Math.round(len / 2.2))
      for (let i = 0; i < n; i++) {
        if (open && (i === (n >> 1) || i === (n >> 1) - 1)) continue
        const t0 = (i + 0.5) / n, lx = ax + (bx3 - ax) * t0, lz = az + (bz3 - az) * t0
        const [px, pz] = rot(x, z, ry, lx, lz)
        const a = Math.atan2(-(bz3 - az), bx3 - ax) + ry
        box(px, Y(px, pz) + 0.75, pz, len / n, 0.08, 0.08, MAT.wood, a)
        box(px, Y(px, pz) + 0.35, pz, len / n, 0.08, 0.08, MAT.wood, a)
        const [qx, qz] = rot(x, z, ry, ax + (bx3 - ax) * (i / n), az + (bz3 - az) * (i / n)); cyl(qx, Y(qx, qz), qz, 0.07, 1, MAT.darkwood)
      }
    }
    side(-w / 2, -d / 2, w / 2, -d / 2, false); side(w / 2, -d / 2, w / 2, d / 2, false); side(w / 2, d / 2, -w / 2, d / 2, gap); side(-w / 2, d / 2, -w / 2, -d / 2, false)
    void gy
  }
  const district = (kind: string, x: number, z: number, ry: number) => {
    const gy = Y(x, z)
    if (kind === 'park') {
      // 산책로가 십자로 지나는 정원, 가운데 작은 분수나 석상, 모퉁이 벤치와 꽃밭, 둘레 생울타리
      box(x, gy - 0.12, z, 2.2, 0.2, 15, pave, ry); box(x, gy - 0.12, z, 15, 0.2, 2.2, pave, ry)
      if (r() < 0.5) { mg.add(new THREE.CylinderGeometry(1.4, 1.6, 0.6, 20, 1, true), stone, MM(x, gy + 0.3, z)); mg.add(new THREE.CircleGeometry(1.35, 20).rotateX(-Math.PI / 2), MAT.water, MM(x, gy + 0.45, z)); cyl(x, gy, z, 0.18, 1.4, stone); cols.push({ x, z, r: 1.7 }) }
      else { box(x, gy, z, 1.2, 0.9, 1.2, stone, ry); cyl(x, gy + 0.9, z, 0.28, 1.6, stone); mg.add(new THREE.SphereGeometry(0.3, 10, 8), stone, MM(x, gy + 2.8, z)); cols.push({ x, z, r: 1 }) }
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [bx4, bz4] = rot(x, z, ry, sx * 4.2, sz * 4.2); bed(bx4, bz4, ry, 3.6, 1.4)
        const [cx2, cz2] = rot(x, z, ry, sx * 2.2, sz * 3.6); bench(cx2, cz2, ry + (sz > 0 ? Math.PI : 0))
        const [tx, tz] = rot(x, z, ry, sx * 6.3, sz * 6.3); trees.add(st === 'snow' || st === 'mountain' ? 'Pine_2' : st === 'east' ? `Birch_${1 + ((r() * 3) | 0)}` : `CommonTree_${1 + ((r() * 5) | 0)}`, MM(tx, Y(tx, tz) - 0.2, tz, r() * 6, 1, 1, 1)); cols.push({ x: tx, z: tz, r: 0.6 })
      }
      if (hedge) for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) {
        if (Math.abs(i) < 1) continue
        const [hx, hz] = rot(x, z, ry, i * 2.1, s * 7.6), [vx, vz] = rot(x, z, ry, s * 7.6, i * 2.1)
        trees.add(hedge, MM(hx, Y(hx, hz), hz, ry, 0.9, 0.9, 0.9)); trees.add(hedge, MM(vx, Y(vx, vz), vz, ry + Math.PI / 2, 0.9, 0.9, 0.9))
      }
      lamp(...rot(x, z, ry, 1.6, -7.2)); lamp(...rot(x, z, ry, -1.6, 7.2))
      if (r() < 0.7) folk.push({ name: `산책하는 ${nm('f')}`, role: 'walker', body: 'f', x: x + 2, z: z + 1, wander: true })
      if (r() < 0.5) folk.push({ name: nm('m'), role: 'kid', body: 'm', kid: true, x: x - 2, z: z - 1, wander: true })
      if (r() < 0.4) folk.push({ name: `음유시인 ${nm('m')}`, role: 'bard', body: 'm', x: x + 1, z: z - 2.6, yaw: ry })
    } else if (kind === 'train') {
      // 경비대 훈련장: 모래 바닥, 허수아비 과녁, 무기 걸이, 교관과 훈련병
      box(x, gy - 0.1, z, 14, 0.16, 11, ctx.tileMat('Floor_UnevenBrick', 0xc8b088, 0.8), ry)
      fence(x, z, ry, 14.4, 11.4, true)
      for (let i = 0; i < 4; i++) { const [dx2, dz2] = rot(x, z, ry, -4.5 + i * 3, -3); dummy(dx2, dz2, ry) }
      const [rx2, rz2] = rot(x, z, ry, 6, 1)
      box(rx2, Y(rx2, rz2), rz2, 0.3, 1.6, 2.4, MAT.darkwood, ry)
      for (let i = 0; i < 4; i++) { const [wx, wz] = rot(x, z, ry, 5.75, 0 + i * 0.6); box(wx, Y(wx, wz) + 0.3, wz, 0.05, 1.5, 0.05, i % 2 ? MAT.dark : MAT.wood, ry) }
      cols.push({ x: rx2, z: rz2, r: 1.3 })
      const [ax, az] = rot(x, z, ry, -5.5, 3.5); b.add('village.glb', 'Prop_Crate', MM(ax, Y(ax, az), az, ry)); cols.push({ x: ax, z: az, r: 0.8 })
      folk.push({ name: st === 'east' ? `무관 교두 ${nm('m')}` : `훈련 교관 ${nm('m')}`, role: 'guard', body: 'm', x: x, z: z + 2, yaw: ry + Math.PI, outfit: st === 'east' ? '#7a2a2a' : '#4a4a5a', style: 'ranger' })
      for (let i = 0; i < 2; i++) { const [fx, fz] = rot(x, z, ry, -3 + i * 4, -1); folk.push({ name: `훈련병 ${nm(i ? 'f' : 'm')}`, role: 'guard', body: i ? 'f' : 'm', x: fx, z: fz, yaw: ry, anim: 'interact', style: 'ranger', outfit: '#5a5a6a' }) }
    } else if (kind === 'stable') {
      // 마구간: 지붕 덮인 마방, 울타리 친 마당, 건초 더미, 여물통, 마구간지기
      const [sx, sz] = rot(x, z, ry, 0, -4)
      for (const ox of [-5, -1.7, 1.7, 5]) for (const oz of [-1.8, 1.8]) { const [px, pz] = rot(sx, sz, ry, ox, oz); cyl(px, Y(px, pz), pz, 0.12, 3, MAT.darkwood) }
      { const rm = st === 'snow' ? MAT.snowRoof : st === 'east' ? MAT.roofE : MAT.red
        for (const sgn of [-1, 1]) { const [px, pz] = rot(sx, sz, ry, 0, sgn * 1.25); mg.add(BOX, rm, new THREE.Matrix4().compose(new THREE.Vector3(px, Y(sx, sz) + 3.45, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(sgn * 0.42, ry, 0, 'YXZ')), new THREE.Vector3(11.6, 0.14, 2.9))) }
        box(sx, Y(sx, sz) + 2.95, sz, 11, 0.16, 4.2, MAT.darkwood, ry)
        for (const sgn of [-1, 1]) { const [px, pz] = rot(sx, sz, ry, sgn * 5.45, 0); mg.add(new THREE.CylinderGeometry(0.01, 2.4, 1.05, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), MAT.wood, new THREE.Matrix4().compose(new THREE.Vector3(px, Y(sx, sz) + 3.5, pz), new THREE.Quaternion().setFromAxisAngle(UP, ry + Math.PI / 2), new THREE.Vector3(1, 0.1, 1))) } }
      { const [bx5, bz5] = rot(sx, sz, ry, 0, -2); box(bx5, Y(bx5, bz5), bz5, 10.4, 2.9, 0.12, MAT.wood, ry) }
      for (const ox of [-3.4, 0, 3.4]) { const [px, pz] = rot(sx, sz, ry, ox, 0); box(px, Y(px, pz), pz, 0.1, 1.3, 3.6, MAT.wood, ry) }
      boxes.push({ x: sx, z: sz, hw: 5.5, hd: 2.3, rot: ry })
      fence(x, z, ry, 13, 13, true)
      for (const [hx, hz] of [[-4.5, 2.5], [-3.4, 3.2], [4.2, 3.4]]) { const [px, pz] = rot(x, z, ry, hx, hz); mg.add(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 14).rotateZ(Math.PI / 2), MAT.hay, MM(px, Y(px, pz) + 0.6, pz, ry + r())); cols.push({ x: px, z: pz, r: 0.7 }) }
      { const [px, pz] = rot(x, z, ry, 1.5, 1); box(px, Y(px, pz), pz, 2.4, 0.45, 0.7, MAT.wood, ry); box(px, Y(px, pz) + 0.4, pz, 2.2, 0.06, 0.5, MAT.water, ry); cols.push({ x: px, z: pz, r: 1.2 }) }
      folk.push({ name: `마구간지기 ${nm('m')}`, role: 'stable', body: 'm', x: x + 0.5, z: z + 3, yaw: ry, anim: 'interact', outfit: '#6a4a2a', hat: 2 })
    } else if (kind === 'yard') {
      // 창고 마당: 큰 창고 한 동, 쌓인 상자와 통, 수레, 일꾼
      const [wx, wz] = rot(x, z, ry, 0, -5.5)
      house(wx, wz, ry, true)
      for (let i = 0; i < 6; i++) { const [cx3, cz3] = rot(x, z, ry, -4 + (i % 3) * 1.1, 2.4 + ((i / 3) | 0) * 1.1); b.add('village.glb', 'Prop_Crate', MM(cx3, Y(cx3, cz3) + (i === 4 ? 1 : 0), cz3, ry + r() * 0.2)) }
      cols.push({ x: rot(x, z, ry, -2.9, 3)[0], z: rot(x, z, ry, -2.9, 3)[1], r: 1.8 })
      for (let i = 0; i < 4; i++) { const [px, pz] = rot(x, z, ry, 3 + (i % 2) * 0.9, 2.2 + ((i / 2) | 0) * 0.9); b.add('harbor.glb', 'Prop_Barrel', MM(px, Y(px, pz), pz, r() * 6, 1.2, 1.2, 1.2)) }
      cols.push({ x: rot(x, z, ry, 3.4, 2.6)[0], z: rot(x, z, ry, 3.4, 2.6)[1], r: 1.2 })
      { const [px, pz] = rot(x, z, ry, 0.5, 5); b.add('village.glb', 'Prop_Wagon', MM(px, Y(px, pz), pz, ry + Math.PI / 2)); cols.push({ x: px, z: pz, r: 1.8 }) }
      folk.push({ name: `짐꾼 ${nm('m')}`, role: 'worker', body: 'm', x: x - 1, z: z + 3.5, wander: true })
      folk.push({ name: `창고지기 ${nm('f')}`, role: 'worker', body: 'f', x: x + 1.5, z: z + 1, yaw: ry, anim: 'interact' })
    } else {
      // 텃밭: 이랑과 허수아비, 물통, 농부
      for (let i = -3; i <= 3; i++) { const [px, pz] = rot(x, z, ry, i * 1.7, 0); box(px, Y(px, pz) - 0.05, pz, 0.9, 0.3, 10, MAT.soil, ry); for (let j = -4; j <= 4; j += 2) { const [qx, qz] = rot(x, z, ry, i * 1.7, j); trees.add((i + j + 9) % 5 ? 'Bush_Common' : 'Bush_Common_Flowers', MM(qx, Y(qx, qz) + 0.1, qz, r() * 6, 0.45, 0.35, 0.45)) } }
      fence(x, z, ry, 13, 11.4, true)
      { const [px, pz] = rot(x, z, ry, 0, 0.8); dummy(px, pz, ry) }
      { const [px, pz] = rot(x, z, ry, 5.6, 4.6); b.add('harbor.glb', 'Prop_Bucket', MM(px, Y(px, pz), pz, 0)) }
      folk.push({ name: `농부 ${nm(r() < 0.5 ? 'm' : 'f')}`, role: 'walker', body: 'm', x: x + 2, z: z + 1, yaw: ry, anim: 'interact', hat: 2 })
    }
  }
  {
    const nD = t.kind === 'capital' ? (hi ? 12 : 8) : t.kind === 'town' || t.kind === 'port' ? 4 : t.kind === 'village' ? 2 : t.kind === 'sect' ? 2 : t.kind === 'fort' ? 1 : 0
    const order = t.kind === 'fort' ? ['train'] : t.kind === 'sect' ? ['train', 'park'] : t.kind === 'village' ? ['farm', st === 'desert' ? 'yard' : 'stable'] : ['park', 'stable', 'yard', 'train', 'park', 'farm', 'yard', 'park', 'train', 'stable', 'park', 'yard']
    for (let k = 0, n = 0; k < 700 && n < nD; k++) {
      const a = r() * Math.PI * 2, d = plazaR + 12 + Math.sqrt(r()) * (t.r - plazaR - 22)
      if (d < plazaR + 10) continue
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
      if (!free(x, z, 8.5) || !dry(x, z) || !dry(x + 7, z) || !dry(x - 7, z) || !dry(x, z + 7) || !dry(x, z - 7) || onStreet(x, z, 8)) continue
      let hmin = Infinity, hmax = -Infinity
      for (const [ox, oz] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) { const h = Y(x + ox, z + oz); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h) }
      if (hmax - hmin > 2.2) continue
      const ry = Math.atan2(t.x - x, t.z - z)
      district(order[n % order.length], x, z, ry)
      ;((globalThis as { __districts?: unknown[] }).__districts ??= []).push([t.id, order[n % order.length], Math.round(x), Math.round(z)])
      placed.push({ x, z, r: 8.5 }); n++
      if (n % 2 === 0) yield
    }
  }
  // 집 사이 빈터: 나무, 덤불, 상자, 통, 수레 (사막은 야자, 설원은 소나무)
  const fillN = t.kind === 'capital' ? (hi ? 150 : 90) : t.kind === 'town' || t.kind === 'port' ? 40 : t.kind === 'village' ? 18 : 5
  for (let k = 0, n = 0; k < fillN * 12 && n < fillN; k++) {
    const a = r() * Math.PI * 2, d = plazaR + 4 + Math.sqrt(r()) * (t.r - plazaR - 8)
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    if (!free(x, z, 1.5) || !dry(x, z) || onStreet(x, z, 1)) continue
    const p = r(), gy = Y(x, z)
    if (st === 'desert') { if (p < 0.5) { cyl(x, gy, z, 0.18, 5, MAT.log); for (let i = 0; i < 6; i++) mg.add(BOX, MAT.cloth[3], new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(i) * 1.1, gy + 4.9, z + Math.sin(i) * 1.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, -i, 0, 'YXZ')), new THREE.Vector3(0.5, 0.05, 2.4))); cols.push({ x, z, r: 0.4 }) } else b.add('harbor.glb', 'Prop_Barrel', MM(x, gy, z, r() * 6, 1.2, 1.2, 1.2)) }
    else if (p < 0.45) { const kind = st === 'snow' || st === 'mountain' ? `Pine_${1 + ((r() * 5) | 0)}` : st === 'east' && r() < 0.5 ? `Birch_${1 + ((r() * 3) | 0)}` : `CommonTree_${1 + ((r() * 5) | 0)}`; trees.add(kind, MM(x, gy - 0.2, z, r() * 6, 1.1, 1.1, 1.1)); cols.push({ x, z, r: 0.6 }) }
    else if (p < 0.7) trees.add(r() < 0.5 ? 'Bush_Common_Flowers' : 'Bush_Common', MM(x, gy, z, r() * 6, 1.1, 1.1, 1.1))
    else if (p < 0.85) { for (let i = 0; i < 3; i++) b.add('village.glb', 'Prop_Crate', MM(x + (i % 2) * 1.05, gy + (i === 2 ? 1 : 0), z, r() * 0.3)); cols.push({ x: x + 0.5, z, r: 1.1 }) }
    else if (p < 0.93) { b.add('harbor.glb', 'Prop_Barrel', MM(x, gy, z, r() * 6, 1.2, 1.2, 1.2)); b.add('harbor.glb', 'Prop_Barrel', MM(x + 0.9, gy, z + 0.3, r() * 6, 1.2, 1.2, 1.2)); cols.push({ x, z, r: 1 }) }
    else { b.add('village.glb', 'Prop_Wagon', MM(x, gy, z, r() * 6)); cols.push({ x, z, r: 1.8 }) }
    placed.push({ x, z, r: 1.2 }); n++
  }
  yield

  // ───── 광장: 분수(도시) 또는 우물(마을), 노점, 가로등 ─────
  if (t.kind === 'capital' || t.kind === 'town' || t.kind === 'port') fountain(t.x, t.z, t.kind === 'capital' ? 4.2 : 3)
  else if (t.kind !== 'hut') well(t.x + 2, t.z - 2)
  // 광장 돌바닥
  { const disc = new THREE.Mesh(new THREE.CircleGeometry(plazaR, 36).rotateX(-Math.PI / 2), pave); const pp = disc.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < pp.count; i++) pp.setY(i, Y(t.x + pp.getX(i), t.z + pp.getZ(i)) + 0.06); const uv = disc.geometry.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) / 4, pp.getZ(i) / 4); disc.position.set(t.x, 0, t.z); disc.receiveShadow = true; if (t.kind !== 'camp' && t.kind !== 'hut' && st !== 'swamp') g.add(disc) }
  const nStall = t.kind === 'capital' ? 8 : t.kind === 'town' || t.kind === 'port' ? 4 : t.kind === 'village' ? 1 : 0
  const vroles = VENDOR_ROLE[st] ?? VENDOR_ROLE.west
  for (let i = 0; i < nStall; i++) {
    const a = (i / nStall) * Math.PI * 2 + 0.4, d = plazaR - 3.5
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    if (onStreet(x, z, 1.5)) continue
    const ry = Math.atan2(t.x - x, t.z - z)
    stall(x, z, ry)
    const role = vroles[i % vroles.length], body = r() < 0.5 ? 'm' : 'f'
    folk.push({ name: `${ROLE_LABEL[role] ?? '상인'} ${nm(body)}`, role, body, x: x - Math.sin(ry) * 1.4, z: z - Math.cos(ry) * 1.4, yaw: ry, anim: 'counter' })
  }
  for (const a of dirs) for (let d = plazaR + 4; d < t.r - 4; d += 18) lamp(t.x + Math.cos(a) * d + Math.cos(a + Math.PI / 2) * (streetHalf + 0.8), t.z + Math.sin(a) * d + Math.sin(a + Math.PI / 2) * (streetHalf + 0.8))
  const wsA = dirs[0] + 0.7
  const ws = waystone(t.x + Math.cos(wsA) * (plazaR - 6), t.z + Math.sin(wsA) * (plazaR - 6))
  yield

  // ───── 도시마다 큰 건물 ─────
  let board: THREE.Vector3 | undefined
  const north = dirs.reduce((best, a) => best, -Math.PI / 2)
  let kx = t.x + Math.cos(north) * (plazaR + 26), kz = t.z + Math.sin(north) * (plazaR + 26)
  if (onStreet(kx, kz, 8)) { kx += 22; }
  if (t.kind === 'capital') {
    wall(t.r - 4, st === 'snow' || st === 'swamp' ? 5 : 9)
    yield
    if (st === 'east') {
      // 궁궐: 높은 기단 위 삼층 전각과 양옆 누각
      box(kx, Y(kx, kz) - 0.5, kz, 40, 2.4, 28, stone)
      pav(kx, kz, 0, 22, 12, 3)
      for (const s of [-1, 1]) pav(kx + s * 17, kz + 6, 0, 8, 6, 2)
      for (let i = -2; i <= 2; i++) box(kx + i * 3, Y(kx, kz + 16), kz + 15, 2.4, 0.4, 4, stone)
    } else if (st === 'desert') {
      // 술탄의 궁: 큰 흙궁과 금빛 둥근 지붕, 첨탑 넷
      const gy = Y(kx, kz)
      box(kx, gy - 0.3, kz, 30, 10, 24, MAT.adobe3)
      mg.add(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT.domeG, MM(kx, gy + 9.6, kz, 0, 8, 9, 8))
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { cyl(kx + sx * 16, gy, kz + sz * 13, 1.4, 22, MAT.adobe); mg.add(new THREE.SphereGeometry(1.8, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.domeB, MM(kx + sx * 16, gy + 22, kz + sz * 13)); cols.push({ x: kx + sx * 16, z: kz + sz * 13, r: 1.6 }) }
      box(kx, gy, kz + 12.05, 4, 6, 0.2, MAT.dark)
      boxes.push({ x: kx, z: kz, hw: 15.3, hd: 12.3, rot: 0 })
    } else if (st === 'snow') {
      // 부족 대회당: 긴 통나무 집과 가파른 지붕
      const gy = Y(kx, kz)
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) cyl(kx + s * 7, gy, kz - 16 + i * 4, 0.45, 6, MAT.log)
      box(kx, gy, kz, 14.4, 6, 36, MAT.log)
      const roof = new THREE.CylinderGeometry(1, 1, 1, 3, 1); roof.rotateZ(Math.PI / 2); roof.rotateY(Math.PI / 2)
      mg.add(roof, MAT.snowRoof, MM(kx, gy + 9, kz, Math.PI / 2, 38, 6.5, 12))
      box(kx, gy, kz + 18.05, 3, 4, 0.3, MAT.darkwood)
      for (const s of [-1, 1]) mg.add(new THREE.ConeGeometry(0.6, 3, 5), MAT.darkwood, new THREE.Matrix4().compose(new THREE.Vector3(kx, gy + 12, kz + s * 19), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * 1.0, 0, 0)), new THREE.Vector3(1, 1, 1)))
      boxes.push({ x: kx, z: kz, hw: 7.6, hd: 18.4, rot: 0 })
    } else if (st === 'swamp') {
      const gy = Y(kx, kz)
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) cyl(kx - 10 + i * 4, gy - 1, kz - 6 + j * 4, 0.3, 4, MAT.darkwood)
      box(kx, gy + 2.6, kz, 24, 0.4, 16, MAT.wood)
      const base = new THREE.Matrix4().compose(new THREE.Vector3(kx, gy + 3, kz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))
      boxes.push({ ...buildHouse(b, base, { w: 8, l: 14, floors: 2, seed: 77, palette: PALETTE.swamp, chimney: true }), x: kx, z: kz })
      cols.push({ x: kx, z: kz, r: 10 })
    } else {
      // 성: 높은 본성과 네 귀퉁이 탑, 대전
      const gy = Y(kx, kz)
      const tint: Record<string, number> | undefined = st === 'lake' ? { MI_RoundTiles: 0x3c5e9a, MI_UnevenBrick: 0xf4f4f4 } : st === 'march' ? { MI_RoundTiles: 0x2a2e34, MI_UnevenBrick: 0x8a8680 } : st === 'mountain' ? { MI_RoundTiles: 0x4a4a55 } as Record<string, number> : undefined
      buildTower(b, new THREE.Matrix4().compose(new THREE.Vector3(kx, gy, kz - 6), new THREE.Quaternion(), new THREE.Vector3(2.4, 2.1, 2.4)), 5, tint)
      boxes.push({ x: kx, z: kz - 6, hw: 5.4, hd: 5.4, rot: 0 })
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        buildTower(b, new THREE.Matrix4().compose(new THREE.Vector3(kx + sx * 13, gy, kz - 6 + sz * 11), new THREE.Quaternion(), new THREE.Vector3(1.3, 1.2, 1.3)), 4, tint)
        boxes.push({ x: kx + sx * 13, z: kz - 6 + sz * 11, hw: 3, hd: 3, rot: 0 })
      }
      boxes.push({ ...buildHouse(b, new THREE.Matrix4().compose(new THREE.Vector3(kx, gy, kz + 8), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)), { w: 8, l: 14, floors: 3, brick: true, seed: 991, palette: PALETTE[st] ?? PALETTE.west }), x: kx, z: kz + 8 })
      // 성 둘레 낮은 담
      for (const [x0, z0, w, d] of [[kx, kz - 19, 30, 1.2], [kx - 15, kz - 6, 1.2, 26], [kx + 15, kz - 6, 1.2, 26]] as const) { box(x0, gy - 0.5, z0, w, 3.2, d, stone); boxes.push({ x: x0, z: z0, hw: w / 2, hd: d / 2, rot: 0 }) }
      for (const s of [-1, 1]) mg.add(BOX, MAT.cloth[st === 'lake' ? 1 : st === 'march' ? 3 : 0], MM(kx + s * 3.5, gy + 14, kz - 0.4, 0, 1.6, 5, 0.06))
    }
    folk.push({ name: st === 'east' ? `금군 위사 ${nm('m')}` : `근위병 ${nm('m')}`, role: 'guard', body: 'm', x: kx - 4, z: kz + 16, yaw: 0, outfit: st === 'east' ? '#7a2a2a' : '#3a4a8a', style: 'ranger' })
    folk.push({ name: st === 'east' ? `금군 위사 ${nm('m')}` : `근위병 ${nm('f')}`, role: 'guard', body: 'f', x: kx + 4, z: kz + 16, yaw: 0, outfit: st === 'east' ? '#7a2a2a' : '#3a4a8a', style: 'ranger' })
  } else if (t.kind === 'fort') {
    // 요새: 네모난 돌담과 망루, 막사 천막
    const R = t.r - 6, wm = ctx.tileMat('Floor_UnevenBrick', STONE_TINT[st] ?? 0x8a8680, 0.4)
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { buildTower(b, MM(t.x + sx * R, Y(t.x + sx * R, t.z + sz * R), t.z + sz * R), 3); boxes.push({ x: t.x + sx * R, z: t.z + sz * R, hw: 2.4, hd: 2.4, rot: 0 }) }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2
      const x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R, ry = -a + Math.PI / 2
      if (dirs.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 0.5)) {
        for (const s of [-1, 1]) { const [px, pz] = rot(x, z, ry, s * (R / 2 + 3), 0); box(px, Y(px, pz) - 1, pz, R - 6, 6, 2, wm, ry); boxes.push({ x: px, z: pz, hw: (R - 6) / 2, hd: 1, rot: ry }) }
      } else { box(x, Y(x, z) - 1, z, 2 * R - 4, 6, 2, wm, ry); boxes.push({ x, z, hw: R - 2, hd: 1, rot: ry }) }
    }
    for (let i = 0; i < 3; i++) { const tn = makeTent({ color: st === 'waste' ? 0x5a4a5a : 0x7a6a4a, w: 3.4, l: 4.6 }); const x = t.x - 8 + i * 8, z = t.z + 6; tn.position.set(x, Y(x, z), z); g.add(tn); cols.push({ x, z, r: 2.4 }) }
    const fire = makeCampfire(1.3); fire.position.set(t.x, Y(t.x, t.z - 6), t.z - 6); g.add(fire); cols.push({ x: t.x, z: t.z - 6, r: 0.9 })
    for (let i = 0; i < 2; i++) folk.push({ name: `파수병 ${nm('m')}`, role: 'guard', body: i ? 'f' : 'm', x: t.x + 5 - i * 10, z: t.z - 3, yaw: i * 3, outfit: '#5a5a6a', style: 'ranger' })
  } else if (t.kind === 'camp') {
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.3, x = t.x + Math.cos(a) * 9, z = t.z + Math.sin(a) * 9; const tn = makeTent({ color: st === 'snow' ? 0x8a7a6a : 0x6a5a3a, w: 3, l: 4 }); tn.position.set(x, Y(x, z), z); tn.rotation.y = -a + Math.PI / 2; g.add(tn); cols.push({ x, z, r: 2.2 }) }
    const fire = makeCampfire(1.2); fire.position.set(t.x, Y(t.x, t.z), t.z); g.add(fire); cols.push({ x: t.x, z: t.z, r: 0.9 })
    for (let i = 0; i < 6; i++) b.add('village.glb', 'Prop_Crate', MM(t.x + 12 + (i % 3) * 1.1, Y(t.x + 12, t.z + 3) , t.z + 3 + ((i / 3) | 0) * 1.1, r()))
  } else if (t.kind === 'sect') {
    // 문파: 계단식 마당과 큰 문, 수련장
    for (let i = 0; i < 3; i++) pav(t.x - 14 + i * 14, t.z - 22, 0, 10, 7, i === 1 ? 3 : 2)
    pav(t.x, t.z + t.r - 10, 0, 14, 5, 2, true); boxes.pop()
    for (let i = 0; i < 8; i++) { const x = t.x - 14 + (i % 4) * 9, z = t.z + 2 + ((i / 4) | 0) * 8; cyl(x, Y(x, z), z, 0.22, 1.8, MAT.wood); box(x, Y(x, z) + 1.2, z, 1.2, 0.18, 0.18, MAT.wood); cols.push({ x, z, r: 0.4 }) }
  } else if (t.kind === 'inn' || t.kind === 'hut') {
    const sx2 = t.x + 6, sz2 = t.z - 4
    board = undefined
    if (t.kind === 'inn') { const s = signBoard(t.name, '쉬어 가세요'); s.position.set(t.x + 4, Y(t.x + 4, t.z + 8) + 3, t.z + 8); g.add(s); cyl(t.x + 2.4, Y(t.x + 2.4, t.z + 8), t.z + 8, 0.1, 4, MAT.wood); cyl(t.x + 5.6, Y(t.x + 5.6, t.z + 8), t.z + 8, 0.1, 4, MAT.wood) }
    else { const pot = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), std(0x2a2a2a, { metalness: 0.6, roughness: 0.4 })); pot.position.set(sx2, Y(sx2, sz2) + 0.7, sz2); g.add(pot); const fire = makeCampfire(0.9); fire.position.set(sx2, Y(sx2, sz2), sz2); g.add(fire); cols.push({ x: sx2, z: sz2, r: 1 }) }
  }
  // 대장간과 게시판 (도시)
  if (t.kind === 'capital' || t.kind === 'town' || t.kind === 'port') {
    const a = (dirs[1] ?? dirs[0] + Math.PI) + 0.55, d = plazaR + 3
    const bx2 = t.x + Math.cos(a) * d, bz2 = t.z + Math.sin(a) * d, gy = Y(bx2, bz2)
    cyl(bx2 - 1.2, gy, bz2, 0.1, 2.6, MAT.wood); cyl(bx2 + 1.2, gy, bz2, 0.1, 2.6, MAT.wood)
    box(bx2, gy + 1.1, bz2, 2.8, 1.5, 0.12, MAT.wood, Math.atan2(t.x - bx2, t.z - bz2))
    mg.add(new THREE.ConeGeometry(2.1, 0.6, 4), MAT.darkwood, MM(bx2, gy + 2.9, bz2, Math.PI / 4))
    for (let i = 0; i < 5; i++) box(bx2 - 1 + i * 0.5, gy + 1.3 + (i % 2) * 0.4, bz2 + Math.cos(Math.atan2(t.x - bx2, t.z - bz2)) * 0.08, 0.36, 0.45, 0.02, MAT.cream, Math.atan2(t.x - bx2, t.z - bz2))
    cols.push({ x: bx2, z: bz2, r: 1.4 })
    board = new THREE.Vector3(bx2, gy, bz2)
    const sm = rot(t.x, t.z, 0, plazaR + 2, plazaR - 4)
    folk.push({ name: `대장장이 ${nm('m')}`, role: 'smith', body: 'm', x: sm[0], z: sm[1], yaw: Math.atan2(t.x - sm[0], t.z - sm[1]), anim: 'interact', outfit: '#5a4030' })
    folk.push({ name: `여관 주인 ${nm('f')}`, role: 'inn', body: 'f', x: t.x - plazaR + 2, z: t.z + 3, yaw: Math.PI / 2, anim: 'idle', outfit: '#6a4a8a' })
  }
  yield

  // ───── 항구: 잔교와 배, 뱃사공 ─────
  let ferry: THREE.Vector3 | undefined
  let deck: { x0: number; x1: number; z0: number; z1: number; y: number } | undefined
  if (t.port) {
    const toSea = t.isle ? -1 : 1 // 섬은 북쪽 바다로, 뭍은 남쪽 바다로
    let sx = t.x, sz = t.isle ? t.z - t.r * 0.5 : coastZ(t.x) - 6
    if (t.isle) { for (let k = 0; k < 60; k++) { if (Y(sx, sz) < 0.2) break; sz -= 4 } }
    const len = 34
    const gy = 1.25
    for (let i = 0; i < len; i += 2) { box(sx, gy, sz + toSea * i, 4.2, 0.22, 2.05, MAT.wood); if (i % 6 === 0) for (const s of [-1, 1]) cyl(sx + s * 2, -3, sz + toSea * i, 0.2, gy + 3.6, MAT.darkwood) }
    for (let i = 0; i < 4; i++) b.add('harbor.glb', 'Prop_Barrel', MM(sx + 1.4, gy + 0.1, sz + toSea * (4 + i * 1.1), r() * 6, 1.2, 1.2, 1.2))
    const boat = new THREE.Group(); b.add('harbor.glb', 'Ship_Small', MM(sx + 7, WATER(), sz + toSea * (len - 6), toSea > 0 ? 0 : Math.PI, 1.6, 1.6, 1.6))
    void boat
    ferry = new THREE.Vector3(sx, gy + 0.11, sz + toSea * (len - 3))
    folk.push({ name: `뱃사공 ${nm('m')}`, role: 'ferry', body: 'm', x: sx - 1.2, z: sz + toSea * (len - 4), yaw: toSea > 0 ? Math.PI : 0, outfit: '#2a3a5a', hat: 7 })
    deck = { x0: sx - 2.1, x1: sx + 2.1, z0: Math.min(sz, sz + toSea * len), z1: Math.max(sz, sz + toSea * len), y: gy + 0.11 }
  }
  // ───── 주민 ─────
  const nw = t.kind === 'capital' ? (hi ? 16 : 9) : t.kind === 'town' || t.kind === 'port' ? (hi ? 8 : 5) : t.kind === 'village' ? 4 : t.kind === 'sect' ? 5 : t.kind === 'fort' || t.kind === 'camp' ? 2 : 1
  for (let i = 0; i < nw; i++) {
    const body = r() < 0.5 ? 'm' : 'f'
    const a = r() * Math.PI * 2, d = r() * plazaR
    const job = st === 'east' ? ['상인', '서생', '무인', '농부', '나그네'][i % 5] : st === 'desert' ? ['대상', '물장수', '향신료 장수', '낙타몰이', '순례자'][i % 5] : st === 'snow' ? ['사냥꾼', '전사', '나무꾼', '어부'][i % 4] : st === 'isle' ? ['해녀', '어부', '선원', '조개 줍는'][i % 4] : t.kind === 'sect' ? ['제자', '사형', '사매'][i % 3] : ['주민', '농부', '상인', '나그네', '짐꾼'][i % 5]
    folk.push({ name: `${job} ${nm(body)}`, role: '', body, x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d, wander: true, kid: i % 7 === 5, outfit: undefined })
  }
  // 스승들 (전직 시험을 내 줘요): 광장 가장자리에 서 있어요
  const ms = ctx.masters(t.id)
  ms.forEach((m, i) => {
    const a = dirs[0] + Math.PI + 0.5 + i * 0.6, d = plazaR - 2
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    folk.push({ name: m.name, role: 'master', body: m.body, x, z, yaw: Math.atan2(t.x - x, t.z - z), anim: 'fold', outfit: m.outfit, style: m.style ?? 'ranger' })
  })

  // ───── 마무리: 합치기 ─────
  const houses = b.build()
  g.add(houses)
  const extra = mg.build()
  g.add(extra)
  const treeG = trees.build([])
  g.add(treeG)
  if (WINDOW_PANES.length) { g.add(windowPanes(WINDOW_PANES)); WINDOW_PANES.length = 0 }
  if (INTERIORS.length) { g.add(interiors(INTERIORS)); INTERIORS.length = 0 }
  // 이름 간판 (마을 어귀)
  for (const a of dirs.slice(0, 2)) {
    const x = t.x + Math.cos(a) * (t.r + 4) + Math.cos(a + Math.PI / 2) * 5, z = t.z + Math.sin(a) * (t.r + 4) + Math.sin(a + Math.PI / 2) * 5
    if (Y(x, z) < 0.8) continue
    const s = signBoard(t.name, t.kind === 'capital' ? '왕도' : undefined, 2.4)
    s.position.set(x, Y(x, z) + 2.2, z); s.rotation.y = -a - Math.PI / 2 + Math.PI
    const post = new THREE.Mesh(CYL, MAT.wood); post.scale.set(0.16, 2.2, 0.16); post.position.set(x, Y(x, z) + 1.1, z)
    g.add(s, post)
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).castShadow = true; (o as THREE.Mesh).receiveShadow = true } })
  const spots = { waystone: ws, ferry, board, folk, deck }
  return {
    group: g, cols, boxes, spots,
    dispose() {
      houses.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() })
      extra.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() })
      treeG.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose() })
      for (const l of lamps) { const i = LAMPS.indexOf(l); if (i >= 0) LAMPS.splice(i, 1) }
    },
  }
}
const WATER = () => -0.6

// ───── 이름난 곳 ─────
export function* buildLandmark(l: Landmark, ctx: TownCtx): Generator<void, TownBuilt> {
  const g = new THREE.Group()
  const mg = new Merger(), b = new Batcher(), nat = new Scatter('nature.glb', 512)
  const cols: Collider[] = [], boxes: Box[] = []
  const r = rng(l.x * 13 + l.z * 7)
  const Y = (x: number, z: number) => heightAt(x, z)
  const gy = Y(l.x, l.z)
  const stone = ctx.tileMat('Floor_UnevenBrick', 0x9a958a, 0.3)
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material, ry = 0) => mg.add(BOX, m, MM(x, y + sy / 2, z, ry, sx, sy, sz))
  const cyl = (x: number, y: number, z: number, rr: number, hh: number, m: THREE.Material, tilt = 0) => mg.add(CYL, m, new THREE.Matrix4().compose(new THREE.Vector3(x, y + hh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, tilt * 0.6)), new THREE.Vector3(rr * 2, hh, rr * 2)))
  const { x, z } = l
  switch (l.kind) {
    case 'giant': {
      // 갈비뼈 아치와 거대한 해골
      for (let i = 0; i < 8; i++) { const zz = z - 14 + i * 4; mg.add(new THREE.TorusGeometry(7 - Math.abs(i - 3.5) * 0.6, 0.45, 8, 20, Math.PI), MAT.bone, new THREE.Matrix4().compose(new THREE.Vector3(x, gy - 1.5, zz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.12 * (i % 2 ? 1 : -1))), new THREE.Vector3(1, 1.3, 1))); for (const s of [-1, 1]) cols.push({ x: x + s * (6.5 - Math.abs(i - 3.5) * 0.6), z: zz, r: 0.7 }) }
      cyl(x, gy - 0.5, z - 14, 0.9, 2, MAT.bone, Math.PI / 2)
      mg.add(new THREE.SphereGeometry(5, 16, 12), MAT.bone, MM(x + 2, gy + 2.5, z + 22, 0.5, 1, 0.85, 1.2)); cols.push({ x: x + 2, z: z + 22, r: 5 })
      for (const s of [-1, 1]) mg.add(new THREE.SphereGeometry(1.3, 10, 8), MAT.dark, MM(x + 2 + s * 1.8, gy + 3.6, z + 26.5))
      break
    }
    case 'tower': {
      for (let i = 0; i < 6; i++) cyl(x, gy - 0.5 + i * 4.5, z, 5.5 - i * 0.35, 4.6, stone)
      mg.add(new THREE.CylinderGeometry(4, 4.6, 3, 10, 1, true), stone, MM(x, gy + 28.5, z, 0.3))
      for (let i = 0; i < 9; i++) { const a = r() * 6.3, d = 7 + r() * 6; box(x + Math.cos(a) * d, Y(x + Math.cos(a) * d, z + Math.sin(a) * d) - 0.3, z + Math.sin(a) * d, 1.4 + r(), 0.9 + r(), 1.2 + r(), stone, r() * 3) }
      for (let i = 0; i < 6; i++) mg.add(new THREE.BoxGeometry(0.1, 1.2, 0.7), MAT.rune, MM(x + Math.cos(i) * 5.6, gy + 3 + i * 4, z + Math.sin(i) * 5.6, -i))
      cols.push({ x, z, r: 5.8 })
      break
    }
    case 'shrine': case 'statues': {
      const n = l.kind === 'shrine' ? 9 : 7
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * 12, pz = z + Math.sin(a) * 12, py = Y(px, pz)
        if (l.kind === 'shrine') { cyl(px, py - 0.3, pz, 0.8, i % 3 === 2 ? 3 : 6.5, stone); if (i % 3 !== 2) box(px, py + 6.2, pz, 2.2, 0.6, 2.2, stone) }
        else { box(px, py - 0.3, pz, 2.2, 1.6, 2.2, stone); cyl(px, py + 1.3, pz, 0.6, 2.6, MAT.moss); mg.add(new THREE.SphereGeometry(0.5, 10, 8), MAT.moss, MM(px, py + 4.4, pz)); box(px + 0.7, py + 1.5, pz, 0.12, 3.2, 0.12, MAT.moss, a) }
        cols.push({ x: px, z: pz, r: 1.2 })
      }
      box(x, gy - 0.2, z, 4, 1.2, 2.4, stone)
      if (l.kind === 'shrine') { mg.add(new THREE.OctahedronGeometry(0.8, 0), MAT.rune, MM(x, gy + 2.4, z)); mg.add(new THREE.TorusGeometry(10, 0.12, 6, 48).rotateX(Math.PI / 2), MAT.rune, MM(x, gy + 0.08, z)) }
      cols.push({ x, z, r: 2.4 })
      break
    }
    case 'nest': {
      for (let i = 0; i < 70; i++) { const a = r() * 6.3, d = 7 + r() * 3; mg.add(CYL, MAT.darkwood, new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(a) * d, gy + 0.5 + r() * 2.5, z + Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + (r() - 0.5), a + 1.4, 0)), new THREE.Vector3(0.3, 7 + r() * 4, 0.3))) }
      for (let i = 0; i < 3; i++) mg.add(new THREE.SphereGeometry(1, 12, 10), MAT.egg, MM(x - 1.5 + i * 1.5, gy + 1.2, z + (i % 2), 0, 1, 1.35, 1))
      for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.3; cols.push({ x: x + Math.cos(a) * 9, z: z + Math.sin(a) * 9, r: 1.6 }) }
      break
    }
    case 'crystal': {
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.3, d = r() * 20, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, hh = 4 + r() * (i < 2 ? 26 : 10)
        mg.add(new THREE.OctahedronGeometry(1, 0), MAT.crystal, new THREE.Matrix4().compose(new THREE.Vector3(px, Y(px, pz) + hh * 0.4, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.6, r() * 3, (r() - 0.5) * 0.6)), new THREE.Vector3(1 + hh * 0.08, hh * 0.55, 1 + hh * 0.08)))
        cols.push({ x: px, z: pz, r: 1 + hh * 0.06 })
      }
      for (let i = 0; i < 6; i++) { const a = r() * 6.3, d = 10 + r() * 12; box(x + Math.cos(a) * d, gy - 0.5, z + Math.sin(a) * d, 6 + r() * 4, 2 + r() * 4, 0.8, stone, r() * 3) }
      break
    }
    case 'pyramid': {
      for (let i = 0; i < 9; i++) { const s = 42 - i * 4.6; box(x, gy - 1 + i * 3, z, s, 3, s, MAT.adobe2) }
      box(x, gy, z + 21.2, 3, 4, 0.3, MAT.dark)
      boxes.push({ x, z, hw: 21, hd: 21, rot: 0 })
      break
    }
    case 'cave': {
      for (let i = 0; i < 18; i++) { const a = Math.PI * 0.15 + (i / 17) * Math.PI * 0.7, px = x + Math.cos(a) * 9, pz = z - Math.sin(a) * 6; nat.add(`Rock_Big_${1 + (i % 2)}`, MM(px, Y(px, pz) - 0.5 + Math.sin((i / 17) * Math.PI) * 7, pz, i, 2.2, 2.2, 2.2)); cols.push({ x: px, z: pz, r: 2.4 }) }
      mg.add(new THREE.CircleGeometry(5, 20), MAT.dark, MM(x, gy + 4, z - 5.5))
      for (let i = 0; i < 12; i++) mg.add(new THREE.ConeGeometry(0.25, 1.6 + r() * 1.5, 6).rotateX(Math.PI), std(0xd8eef8, { roughness: 0.2 }), MM(x - 6 + i, gy + 8.2 - r() * 1.2, z - 4))
      break
    }
    case 'wreck': {
      b.add('harbor.glb', 'Ship_Large', new THREE.Matrix4().compose(new THREE.Vector3(x, gy - 0.6, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.8, 0.35)), new THREE.Vector3(1.4, 1.4, 1.4)))
      for (let i = 0; i < 5; i++) b.add('harbor.glb', i % 2 ? 'Prop_Barrel' : 'Prop_Cannon', MM(x - 8 + i * 3.5, Y(x - 8 + i * 3.5, z - 6) + 0.1, z - 6, r() * 6, 1.2, 1.2, 1.2))
      cols.push({ x, z, r: 7 })
      break
    }
    case 'wall': {
      for (let i = 0; i < 9; i++) { const px = x - 36 + i * 9, pz = z + Math.sin(i) * 2, broken = i % 4 === 3; box(px, Y(px, pz) - 1, pz, 9.2, broken ? 3 : 9, 3.4, stone, 0.1); boxes.push({ x: px, z: pz, hw: 4.6, hd: 1.7, rot: 0.1 }) }
      cyl(x + 42, Y(x + 42, z) - 1, z, 4, 14, stone); cols.push({ x: x + 42, z, r: 4.2 })
      break
    }
    case 'temple': {
      box(x, gy - 1.5, z, 26, 1.8, 18, stone)
      for (let i = 0; i < 12; i++) { const px = x - 11 + (i % 6) * 4.4, pz = z + (i < 6 ? -7 : 7); const hh = i % 5 === 2 ? 2.5 : 7.5; cyl(px, gy, pz, 0.7, hh, MAT.moss); cols.push({ x: px, z: pz, r: 0.8 }) }
      box(x, gy + 7.5, z - 7, 26, 1, 2, MAT.moss)
      break
    }
    case 'elder': {
      nat.add('TallThick_1', MM(x, gy - 1, z, 0, 6.5, 6.5, 6.5))
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.3; mg.add(CYL, MAT.darkwood, new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(a) * 5, gy + 0.6, z + Math.sin(a) * 5), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.3, -a + Math.PI / 2, 0)), new THREE.Vector3(1.4, 9, 1.4))) }
      cols.push({ x, z, r: 4.5 })
      break
    }
  }
  // 보물 상자 (한 번만 열 수 있어요)
  const cx = x + 4, cz = z + 3
  b.add('harbor.glb', 'Prop_Chest_Closed', MM(cx, Y(cx, cz), cz, r() * 6, 1.4, 1.4, 1.4))
  cols.push({ x: cx, z: cz, r: 0.8 })
  yield
  const houses = b.build(); g.add(houses)
  const extra = mg.build(); g.add(extra)
  const natG = nat.build([]); g.add(natG)
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).castShadow = true; (o as THREE.Mesh).receiveShadow = true } })
  // 터줏대감 (센 몬스터)
  const lv = levelAt(x, z) + 4
  const boss: EnemyKind = l.kind === 'crystal' || l.kind === 'temple' ? 'colossus' : l.kind === 'nest' || l.kind === 'cave' ? 'yeti' : l.kind === 'pyramid' || l.kind === 'tower' ? 'skknight' : l.kind === 'wreck' ? 'corsair' : l.kind === 'giant' || l.kind === 'statues' ? 'guardian' : 'wraith'
  const sp = [ctx.spawn(boss, x - 6, z + 8, lv), ctx.spawn(boss === 'colossus' || boss === 'guardian' ? 'mutant' : boss, x + 8, z - 6, lv - 2)]
  return {
    group: g, cols, boxes, spots: { waystone: new THREE.Vector3(x, gy, z), folk: [], chest: new THREE.Vector3(cx, Y(cx, cz), cz) },
    dispose() { houses.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() }); extra.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() }); for (const s of sp) ctx.unspawn(s) },
  }
}
export { CTOWNS }
