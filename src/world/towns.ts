// 대륙의 도시와 마을 짓기: 나라마다 모양이 달라요
//  서쪽 왕국 · 호수 공국 · 변경백령 · 개척령 · 자유시 · 설원 → 모듈식 집 (색과 지붕이 동네마다 달라요)
//  동쪽 제국 → 붉은 기둥과 휜 기와지붕, 사막 → 흙벽돌 평지붕과 둥근 지붕, 늪 → 기둥 위 집, 군도 → 흰 벽 집과 등대
import * as THREE from 'three'
import { heightAt, coastZ } from './terrain'
import { CTOWNS, ROADS, lakeAt, type CTown, type Landmark, levelAt } from './continent'
import { Batcher, Scatter, buildHouse, buildTower, houseSizes, INTERIORS, WINDOW_PANES, type Box } from './kit'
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
  frond: std(0x4f8a3a, { roughness: 0.8, side: THREE.DoubleSide }), palmTrunk: std(0x8a6a48, { roughness: 1 }),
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
// 지붕 색 재질 (원뿔 탑 지붕 등): 색마다 하나씩 같이 써요
const roofMats = new Map<number, THREE.MeshStandardMaterial>()
const roofMat = (c: number) => { let m = roofMats.get(c); if (!m) roofMats.set(c, (m = std(c, { roughness: 0.7, flatShading: true }))); return m }
const CYL20 = new THREE.CylinderGeometry(0.5, 0.5, 1, 20)
const CONE20 = new THREE.ConeGeometry(0.5, 1, 20)
const PYR4 = new THREE.ConeGeometry(0.5 * Math.SQRT2, 1, 4).rotateY(Math.PI / 4)
const OCT8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8)
const ICE_CRYSTAL = new THREE.MeshStandardMaterial({ color: 0xa8e0ff, emissive: 0x3a8ad8, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true })
const CRACK_MAT = new THREE.MeshStandardMaterial({ color: 0xd090ff, emissive: 0xa040ff, emissiveIntensity: 2.2 })
const OCTCONE = new THREE.ConeGeometry(0.5, 1, 8)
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
  // 성 자리: 길과 가장 먼 쪽에 미리 비워 둬요 (집이 성 안에 박히지 않게)
  const castleS = t.kind === 'capital' && !['east', 'desert', 'snow', 'swamp'].includes(st) ? Math.min(1, (t.r - plazaR - 18) / 64)
    : t.kind === 'town' && ['west', 'lake', 'march', 'mountain', 'frontier'].includes(st) ? 0.42 : 0
  let kx = t.x, kz = t.z - (plazaR + 26), castleA = -Math.PI / 2
  if (castleS > 0) {
    let best = -1
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      const gap = Math.min(...dirs.map((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga)))))
      const d = plazaR + 26 * castleS + 12
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
      const wet = [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]].some(([ox, oz]) => !dry(x + ox * castleS, z + oz * castleS))
      const score = gap - (wet ? 9 : 0) + (a > Math.PI ? 0.25 : 0)
      if (score > best) { best = score; castleA = a; kx = x; kz = z }
    }
    placed.push({ x: kx, z: kz, r: 36 * castleS + 4 })
  }

  // ───── 집 한 채 ─────
  const house = (x: number, z: number, ry: number, big: boolean) => {
    const seed = Math.floor(r() * 99999) + 1
    if (st === 'snow' && r() < 0.6) return snowHouse(x, z, ry, big)
    if (st === 'swamp' && r() < 0.55) return swampHut(x, z, ry, big)
    if (st === 'east') return eastHouse(x, z, ry, big)
    if (st === 'desert') return desertHouse(x, z, ry, big)
    // 집 모양 여러 가지: 기본 / ㄱ자 (곁채) / 모퉁이 탑 / 현관 차양 / 가게 / 좁고 높은 도심 집
    const pal = PALETTE[st] ?? PALETTE.west
    const roofC = (pal.roof ?? [0xc0503a])[(r() * (pal.roof?.length ?? 1)) | 0]
    const v = r()
    const towerLike = st === 'march' || st === 'mountain' || st === 'lake' || st === 'west'
    const kindH = st === 'swamp' ? 'plain'
      : t.kind === 'capital' && !big && v < 0.16 ? 'tall'
      : v < 0.24 ? 'wing'
      : v < (towerLike ? 0.4 : 0.3) ? 'tower'
      : v < 0.55 ? 'porch'
      : v < (t.kind === 'village' ? 0.6 : 0.7) ? 'shop' : 'plain'
    const w = (kindH === 'tall' ? 4 : big ? 8 : r() < 0.5 ? 6 : 4) as 4 | 6 | 8
    const ls = w === 4 ? [4, 6, 8] : w === 6 ? [6, 8, 10] : [8, 10, 12]
    const l = kindH === 'tall' ? 6 : ls[(r() * ls.length) | 0]
    const floors = (kindH === 'tall' ? 3 : big ? 2 + (r() < 0.4 ? 1 : 0) : r() < 0.35 ? 2 : 1) as 1 | 2 | 3
    const stilt = st === 'swamp' ? 1.7 : 0
    const gy = Y(x, z)
    const q = new THREE.Quaternion().setFromAxisAngle(UP, ry)
    const base = new THREE.Matrix4().compose(new THREE.Vector3(x, gy + stilt, z), q, new THREE.Vector3(1, 1, 1))
    const at = (dx: number, dy: number, dz: number, dry = 0, sc = 1) => new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().compose(new THREE.Vector3(dx, dy, dz), new THREE.Quaternion().setFromAxisAngle(UP, dry), new THREE.Vector3(sc, sc, sc)))
    const brick = st === 'mountain' || st === 'march' || r() < 0.3
    const bx = buildHouse(b, base, { w, l, floors, brick, seed, chimney: st === 'snow' || r() < 0.4, palette: { ...pal, roof: [roofC] } })
    let ext = Math.max(w, l)
    const side = r() < 0.5 ? -1 : 1
    if (kindH === 'wing') {
      // 곁채: 옆으로 붙은 작은 집 (ㄱ자 모양)
      const w2 = (w === 4 ? 4 : r() < 0.5 ? 4 : 6) as 4 | 6
      const l2 = houseSizes(w2).filter((n) => n >= 6 && n <= 8)[0] ?? 6
      const fl2 = Math.max(1, floors - (r() < 0.6 ? 1 : 0)) as 1 | 2 | 3
      const ox = side * (w / 2 + l2 / 2 - 0.25), oz = -l / 2 + w2 / 2
      const wb = buildHouse(b, at(ox, 0, oz, side * Math.PI / 2), { w: w2, l: l2, floors: fl2, brick, seed: seed + 17, chimney: r() < 0.3, palette: { ...pal, roof: [roofC] } })
      const [px, pz] = rot(x, z, ry, ox, oz)
      if (!stilt) box(px, gy - 0.6, pz, l2 + 0.5, 0.75, w2 + 0.5, stone, ry)
      boxes.push({ x: px, z: pz, hw: wb.hd, hd: wb.hw, rot: ry })
      ext = Math.max(ext, w + l2 * 1.4)
    } else if (kindH === 'tower') {
      // 모퉁이 탑: 집 귀퉁이에 둥근 지붕 탑이 하나 더 솟아요
      const fl = floors + 1 + (r() < 0.4 ? 1 : 0)
      const cx2 = side * (w / 2 - 0.3), cz2 = -l / 2 + 0.3
      buildTower(b, at(cx2, 0, cz2, 0, 0.78), fl, { MI_RoundTiles: roofC })
      const [px, pz] = rot(x, z, ry, cx2, cz2)
      boxes.push({ x: px, z: pz, hw: 1.7, hd: 1.7, rot: ry })
      ext += 1.5
    } else if (kindH === 'porch' || kindH === 'shop') {
      // 현관 차양 (가게는 줄무늬 천막과 매대, 간판)
      const pd = 2.2, ph = 2.75, fz = l / 2
      const roofM = kindH === 'shop' ? MAT.cloth[(r() * MAT.cloth.length) | 0] : roofMat(roofC)
      const pw = Math.min(w - 0.6, kindH === 'shop' ? w - 0.6 : 4.2)
      for (const sx of [-1, 1]) {
        const [px, pz] = rot(x, z, ry, sx * (pw / 2 - 0.15), fz + pd)
        cyl(px, gy + stilt - 0.1, pz, 0.1, ph - 0.15 + 0.1, MAT.darkwood)
      }
      { const [px, pz] = rot(x, z, ry, 0, fz + pd); box(px, gy + stilt + ph - 0.2, pz, pw, 0.14, 0.16, MAT.darkwood, ry) }
      { const [px, pz] = rot(x, z, ry, 0, fz + pd / 2 + 0.05)
        mg.add(BOX, roofM, new THREE.Matrix4().compose(new THREE.Vector3(px, gy + stilt + ph + 0.18, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.26, ry, 0, 'YXZ')), new THREE.Vector3(pw + 0.3, 0.1, pd + 0.5))) }
      if (!stilt) { const [px, pz] = rot(x, z, ry, 0, fz + pd / 2); box(px, gy - 0.35, pz, pw, 0.45, pd + 0.2, MAT.wood, ry) }
      if (kindH === 'shop') {
        // 매대와 물건, 걸린 간판
        const [cx3, cz3] = rot(x, z, ry, -pw / 4, fz + pd - 0.5)
        box(cx3, gy + stilt, cz3, pw / 2 - 0.3, 0.9, 0.6, MAT.wood, ry)
        for (let i = 0; i < 3; i++) { const [px, pz] = rot(x, z, ry, -pw / 4 - 0.6 + i * 0.6, fz + pd - 0.5); mg.add(new THREE.SphereGeometry(0.17, 8, 6), MAT.cloth[(i + seed) % 5], MM(px, gy + stilt + 1.02, pz)) }
        const [sx3, sz3] = rot(x, z, ry, pw / 2 - 0.15, fz + pd + 0.02)
        box(sx3, gy + stilt + ph - 0.95, sz3, 0.04, 0.7, 0.04, MAT.dark, ry)
        box(sx3, gy + stilt + ph - 1.25, sz3, 0.9, 0.6, 0.06, MAT.cream, ry)
        const [bx4, bz4] = rot(x, z, ry, pw / 4 + 0.3, fz + 0.6)
        b.add('harbor.glb', 'Prop_Barrel', MM(bx4, gy + stilt, bz4, r() * 6, 1.1, 1.1, 1.1))
        cols.push({ x: cx3, z: cz3, r: 0.9 }, { x: bx4, z: bz4, r: 0.5 })
      } else {
        // 현관 앞 화분과 벤치
        const [px, pz] = rot(x, z, ry, pw / 2 - 0.5, fz + 0.5); trees.add('Bush_Common_Flowers', MM(px, gy + stilt, pz, r() * 6, 0.5, 0.5, 0.5))
        const [qx, qz] = rot(x, z, ry, -pw / 2 + 0.9, fz + 0.45); box(qx, gy + stilt + 0.4, qz, 1.3, 0.08, 0.4, MAT.wood, ry)
      }
      ext += pd * 0.8
    } else if (kindH === 'tall' || r() < 0.4) {
      // 창가 화단
      const [px, pz] = rot(x, z, ry, side * (w / 2 - 1.5), l / 2 + 0.22)
      box(px, gy + stilt + 0.8, pz, 1.2, 0.28, 0.3, MAT.darkwood, ry)
      trees.add('Bush_Common_Flowers', MM(px, gy + stilt + 1.0, pz, r() * 6, 0.32, 0.25, 0.32))
    }
    // 받침: 늪은 기둥, 나머지는 돌 받침
    if (stilt) {
      for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) { const [px, pz] = rot(x, z, ry, sx * (w / 2 - 0.3), sz * (l / 2 - 0.3)); cyl(px, Y(px, pz) - 1, pz, 0.16, stilt + 1, MAT.darkwood) }
      box(x, gy + stilt - 0.15, z, w + 0.4, 0.3, l + 0.4, MAT.wood, ry)
      const [sx2, sz2] = rot(x, z, ry, 0, l / 2 + 1.6); box(sx2, Y(sx2, sz2), sz2, 1.4, 0.2, 3, MAT.wood, ry)
    } else box(x, gy - 0.6, z, w + 0.5, 0.75, l + 0.5, stone, ry)
    if (st === 'snow') box(x, gy - 0.05, z, w + 1.2, 0.12, l + 1.2, MAT.snowRoof, ry)
    boxes.push({ x, z, hw: bx.hw, hd: bx.hd, rot: ry })
    return ext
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
  // 동쪽 집 모양 여러 가지: 기와집 / 안마당 집(ㄷ자+담장) / 찻집·주루(깃발·등롱) / 초가집 / 좁은 누각
  const ewall = (cx: number, cz: number, ry: number, dx0: number, dz0: number, dx1: number, dz1: number) => {
    const len = Math.hypot(dx1 - dx0, dz1 - dz0), a = Math.atan2(dx1 - dx0, dz1 - dz0)
    const [mx, mz] = rot(cx, cz, ry, (dx0 + dx1) / 2, (dz0 + dz1) / 2), gy = Y(mx, mz)
    box(mx, gy - 0.4, mz, 0.5, 2.2, len, MAT.cream, ry + a)
    box(mx, gy + 1.8, mz, 0.9, 0.25, len + 0.3, MAT.roofE, ry + a)
    boxes.push({ x: mx, z: mz, hw: 0.3, hd: len / 2, rot: ry + a })
  }
  const banner = (x: number, y: number, z: number, ry: number, m: THREE.Material) => { cyl(x, y, z, 0.05, 3.2, MAT.darkwood); const [bx2, bz2] = rot(x, z, ry, 0.42, 0); box(bx2, y + 0.9, bz2, 0.7, 2.1, 0.04, m, ry) }
  const thatch = (cx: number, cz: number, ry: number, w: number, d: number) => {
    const gy = Y(cx, cz)
    box(cx, gy - 0.4, cz, w + 0.6, 0.7, d + 0.6, stone, ry)
    box(cx, gy + 0.3, cz, w, 2.4, d, MAT.cream, ry)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * w / 2, sz * d / 2); cyl(px, gy + 0.3, pz, 0.14, 2.4, MAT.wood) }
    { const [px, pz] = rot(cx, cz, ry, 0, d / 2 + 0.03); box(px, gy + 0.3, pz, 1.1, 1.9, 0.08, MAT.darkwood, ry) }
    for (const sx of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * w * 0.3, d / 2 + 0.03); box(px, gy + 1.2, pz, 0.8, 0.7, 0.06, MAT.dark, ry) }
    // 둥근 볏짚 지붕과 새끼줄
    mg.add(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.hay, MM(cx, gy + 2.55, cz, ry, w / 2 + 0.9, 1.7, d / 2 + 0.9))
    for (let i = -1; i <= 1; i++) { const [px, pz] = rot(cx, cz, ry, i * w * 0.28, 0); box(px, gy + 3.6 - Math.abs(i) * 0.35, pz, 0.06, 0.06, d + 1.4, MAT.darkwood, ry) }
    // 장독대와 낮은 돌담
    const [jx, jz] = rot(cx, cz, ry, w / 2 + 1.2, d / 2 - 0.4)
    for (let i = 0; i < 3; i++) mg.add(new THREE.SphereGeometry(0.35 + i * 0.06, 10, 8), MAT.dark, MM(jx + (i - 1) * 0.75, Y(jx, jz) + 0.3, jz, 0, 1, 1.2, 1))
    boxes.push({ x: cx, z: cz, hw: w / 2 + 0.5, hd: d / 2 + 0.5, rot: ry })
  }
  const eastHouse = (x: number, z: number, ry: number, big: boolean) => {
    const v = r()
    const [ccx, ccz] = rot(x, z, ry, 0, -2)
    if (big && v < 0.45 && free(ccx, ccz, 8) && !onStreet(ccx, ccz, 9)) {
      // 안마당 집: 안채 + 양쪽 곁채 + 담장과 솟을대문 (대문이 길 쪽)
      { const [px, pz] = rot(x, z, ry, 0, -5.5); pav(px, pz, ry, 9, 5.5, 1) }
      for (const s2 of [-1, 1]) { const [px, pz] = rot(x, z, ry, s2 * 6.4, 0.5); pav(px, pz, ry + s2 * Math.PI / 2, 4.6, 3.4, 1) }
      ewall(x, z, ry, -9, -10, 9, -10); ewall(x, z, ry, -9, -10, -9, 5); ewall(x, z, ry, 9, -10, 9, 5)
      ewall(x, z, ry, -9, 5, -1.8, 5); ewall(x, z, ry, 1.8, 5, 9, 5)
      const [gx, gz] = rot(x, z, ry, 0, 5), gy = Y(gx, gz)
      for (const s2 of [-1, 1]) { const [px, pz] = rot(x, z, ry, s2 * 1.6, 5); cyl(px, gy - 0.2, pz, 0.22, 3.4, MAT.red) }
      eroof(gx, gy + 3.2, gz, ry, 4.6, 1.8, 1.0)
      const [tx, tz] = rot(x, z, ry, 4, 1.5); trees.add(`Birch_${1 + ((r() * 3) | 0)}`, MM(tx, Y(tx, tz) - 0.2, tz, r() * 6, 0.8, 0.8, 0.8)); cols.push({ x: tx, z: tz, r: 0.5 })
      placed.push({ x: ccx, z: ccz, r: 11 })
      return 12
    }
    if (v < 0.25) {
      // 찻집·주루: 앞이 트인 2층, 세로 깃발과 등롱, 탁자
      pav(x, z, ry, 8, 6, 2)
      const cm = MAT.cloth[(r() * 5) | 0]
      for (const s2 of [-1, 1]) { const [px, pz] = rot(x, z, ry, s2 * 5, 4.2); banner(px, Y(px, pz), pz, ry, cm) }
      for (let i = 0; i < 2; i++) { const [px, pz] = rot(x, z, ry, -1.6 + i * 3.2, 5.4), gy = Y(px, pz); cyl(px, gy, pz, 0.6, 0.75, MAT.wood); for (const k of [-1, 1]) { const [qx, qz] = rot(px, pz, ry, k * 0.95, 0); cyl(qx, gy, qz, 0.25, 0.45, MAT.darkwood) } }
      return 10
    }
    if (v < 0.5 && !big) { const w = 5 + r() * 1.5, d = 4 + r(); thatch(x, z, ry, w, d); return w + 2.4 }
    if (v < 0.62) {
      // 좁고 높은 누각
      pav(x, z, ry, 5, 5, 3)
      return 7
    }
    const w = big ? 9 : 6 + r() * 2, d = big ? 6.5 : 4.5 + r() * 1.5; pav(x, z, ry, w, d, big && r() < 0.6 ? 2 : 1); return w + 1.2
  }
  // 야자수 (줄기가 살짝 휘고 잎이 늘어져요)
  const palm = (x: number, z: number, hh = 6) => {
    const gy = Y(x, z), lean = (r() - 0.5) * 0.5, la = r() * 6.28
    let px = x, pz = z, py = gy
    for (let i = 0; i < 5; i++) { const seg = hh / 5, t2 = i / 5; mg.add(CYL, MAT.palmTrunk, new THREE.Matrix4().compose(new THREE.Vector3(px, py + seg / 2, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.cos(la) * lean * t2, 0, Math.sin(la) * lean * t2)), new THREE.Vector3(0.34 - t2 * 0.1, seg * 1.05, 0.34 - t2 * 0.1))); px += Math.sin(la) * lean * seg * t2 * -1; pz += Math.cos(la) * lean * seg * t2; py += seg }
    for (let k = 0; k < 8; k++) { const a2 = (k / 8) * Math.PI * 2 + r() * 0.3; mg.add(BOX, MAT.frond, new THREE.Matrix4().compose(new THREE.Vector3(px + Math.sin(a2) * 1.3, py - 0.35, pz + Math.cos(a2) * 1.3), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, a2, 0, 'YXZ')), new THREE.Vector3(0.7, 0.05, 2.8))) }
    cols.push({ x, z, r: 0.4 })
  }
  // 사막 집 모양 여러 가지: 흙벽돌 집 / 2단 계단 집 / 바람탑 집 / 안뜰 집 / 유목민 천막 / 아치 회랑 집
  // ───── 북방 설원 집: 통나무 긴집(뾰족 눈지붕, 박공 끝의 엇갈린 뿔 장식)과 둥근 흙지붕 움집 ─────
  const snowHouse = (x: number, z: number, ry: number, big: boolean) => {
    const gy = Y(x, z), v = r()
    if (v < 0.3 && !big) {
      // 움집: 낮은 돌벽 위에 풀과 눈 덮인 둥근 지붕, 짐승 가죽 문
      const R = 2.6 + r() * 0.8
      mg.add(CYL20, stone, MM(x, gy + 0.4, z, 0, R * 2, 1.6, R * 2))
      mg.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.moss, MM(x, gy + 1.15, z, ry, R + 0.3, 1.9, R + 0.3))
      mg.add(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 3), MAT.snowRoof, MM(x, gy + 1.5, z, ry, R + 0.05, 1.6, R + 0.05))
      { const [px, pz] = rot(x, z, ry, 0, R - 0.1); box(px, gy - 0.2, pz, 1.2, 1.9, 0.9, stone, ry); const [dx, dz] = rot(x, z, ry, 0, R + 0.38); box(dx, gy, dz, 0.9, 1.5, 0.06, MAT.log, ry) }
      { const [px, pz] = rot(x, z, ry, R * 0.4, -R * 0.2); cyl(px, gy + 2.2, pz, 0.22, 1.2, stone) }
      cols.push({ x, z, r: R + 0.2 })
      return R * 2 + 1
    }
    // 긴집
    const w = big ? 7 : 5.4, l = big ? 14 : 9 + r() * 3, wh = 2.6
    box(x, gy - 0.6, z, w + 0.8, 0.8, l + 0.8, stone, ry)
    box(x, gy, z, w, wh, l, MAT.log, ry)
    // 통나무 결: 가로줄과 모퉁이로 삐져나온 통나무 끝
    for (let i = 1; i < 5; i++) for (const sx of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * (w / 2 + 0.02), 0); box(px, gy + i * (wh / 5) - 0.04, pz, 0.08, 0.1, l + 0.1, MAT.darkwood, ry) }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) { const [px, pz] = rot(x, z, ry, sx * (w / 2 + 0.2), sz * (l / 2 + 0.2)); cyl(px, gy + i * (wh / 5), pz, 0.2, 0.42, MAT.log) }
    // 가파른 지붕 (눈이 두껍게 쌓인 삼각 지붕)
    const roofG = new THREE.CylinderGeometry(1, 1, 1, 3, 1); roofG.rotateZ(Math.PI / 2); roofG.rotateY(Math.PI / 2)
    const rh = w * 0.85
    mg.add(roofG, MAT.snowRoof, MM(x, gy + wh + rh * 0.42, z, ry + Math.PI / 2, l + 1.2, rh, w * 0.72))
    // 박공 끝 엇갈린 뿔 장식과 문
    for (const sz of [-1, 1]) {
      const [px, pz] = rot(x, z, ry, 0, sz * (l / 2 + 0.55))
      for (const sx of [-1, 1]) mg.add(new THREE.ConeGeometry(0.16, 1.6, 5), MAT.darkwood, new THREE.Matrix4().compose(new THREE.Vector3(px, gy + wh + rh * 0.9, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, sx * 0.6, 'YXZ')), new THREE.Vector3(1, 1, 1)))
      // 박공벽 (지붕 아래 삼각 면을 통나무로 막아요)
      { const tri = new THREE.CylinderGeometry(1, 1, 1, 3, 1); tri.rotateX(Math.PI / 2); mg.add(tri, MAT.log, MM(rot(x, z, ry, 0, sz * (l / 2 - 0.05))[0], gy + wh + rh * 0.25, rot(x, z, ry, 0, sz * (l / 2 - 0.05))[1], ry, w * 0.55, rh * 0.62, 0.2)) }
    }
    { const [px, pz] = rot(x, z, ry, 0, l / 2 + 0.05); box(px, gy, pz, 1.4, 2.1, 0.12, MAT.darkwood, ry); box(px, gy + 2.1, pz, 1.8, 0.2, 0.2, MAT.log, ry) }
    for (const sx of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * (w / 2 + 0.05), l * 0.15); mg.add(BOX, LAMP_MAT, MM(px, gy + 1.5, pz, ry + Math.PI / 2, 0.7, 0.6, 0.06)) }
    // 장작더미와 방패 장식
    { const [px, pz] = rot(x, z, ry, w / 2 + 0.8, -l * 0.2); for (let i = 0; i < 6; i++) mg.add(CYL, MAT.log, new THREE.Matrix4().compose(new THREE.Vector3(px, gy + 0.2 + (i % 3) * 0.32, pz - 0.7 + ((i / 3) | 0) * 0.5 + (i % 3) * 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, ry, 0, 'YXZ')), new THREE.Vector3(0.3, 1.6, 0.3))); cols.push({ x: px, z: pz, r: 0.9 }) }
    { const [px, pz] = rot(x, z, ry, -w / 2 - 0.08, 0); mg.add(CYL20, MAT.cloth[(r() * 4) | 0], new THREE.Matrix4().compose(new THREE.Vector3(px, gy + 1.6, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, Math.PI / 2, 'YXZ')), new THREE.Vector3(1, 0.1, 1))) }
    // 굴뚝 연기 대신 지붕 위 돌 굴뚝
    { const [px, pz] = rot(x, z, ry, w * 0.18, -l * 0.25); box(px, gy + wh, pz, 0.8, rh + 0.6, 0.8, stone, ry) }
    box(x, gy - 0.05, z, w + 1.6, 0.12, l + 1.6, MAT.snowRoof, ry)
    boxes.push({ x, z, hw: w / 2 + 0.2, hd: l / 2 + 0.2, rot: ry })
    return Math.max(w, l)
  }
  // ───── 늪 집: 기둥 위 둥근 갈대 오두막 (원뿔 지붕, 사다리, 말린 생선) ─────
  const swampHut = (x: number, z: number, ry: number, big: boolean) => {
    const gy = Y(x, z), R = big ? 4 : 2.6 + r() * 0.6, st0 = 1.6
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, px = x + Math.cos(a) * R * 0.8, pz = z + Math.sin(a) * R * 0.8; cyl(px, Y(px, pz) - 1, pz, 0.15, st0 + 1, MAT.darkwood) }
    mg.add(CYL20, MAT.wood, MM(x, gy + st0, z, 0, R * 2 + 1.2, 0.25, R * 2 + 1.2))
    mg.add(CYL20, MAT.hay, MM(x, gy + st0 + 1.2, z, 0, R * 2, 2.2, R * 2))
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; cyl(x + Math.cos(a) * R, gy + st0, z + Math.sin(a) * R, 0.07, 2.3, MAT.darkwood) }
    mg.add(CONE20, roofMat((PALETTE.swamp.roof ?? [0x4a5a3a])[(r() * 3) | 0]), MM(x, gy + st0 + 2.3 + R * 0.55, z, 0, R * 2 + 1.6, R * 1.1, R * 2 + 1.6))
    mg.add(CONE20, MAT.hay, MM(x, gy + st0 + 2.3 + R * 1.15, z, 0, 0.8, 0.9, 0.8))
    { const [px, pz] = rot(x, z, ry, 0, R + 0.02); box(px, gy + st0 + 0.1, pz, 1, 1.8, 0.08, MAT.dark, ry) }
    { const [px, pz] = rot(x, z, ry, 0, R + 1.5); for (let i = 0; i < 5; i++) box(px, Y(px, pz) + i * 0.35, pz, 1, 0.08, 0.1, MAT.wood, ry); for (const sx of [-1, 1]) { const [qx, qz] = rot(x, z, ry, sx * 0.48, R + 1.5); cyl(qx, Y(qx, qz), qz, 0.05, st0 + 0.3, MAT.wood) } }
    // 말린 생선 줄
    { const [px, pz] = rot(x, z, ry, R * 0.7, R * 0.7); box(px, gy + st0 + 1.6, pz, 1.6, 0.04, 0.04, MAT.dark, ry + 0.8); for (let i = 0; i < 3; i++) { const [fx, fz] = rot(px, pz, ry + 0.8, -0.5 + i * 0.5, 0); mg.add(new THREE.SphereGeometry(0.1, 6, 4), MAT.adobe2, MM(fx, gy + st0 + 1.35, fz, 0, 0.8, 2.4, 0.5)) } }
    cols.push({ x, z, r: R + 0.4 })
    return R * 2 + 2
  }
  const desertHouse = (x: number, z: number, ry: number, big: boolean) => {
    const v = r()
    if (v < 0.17) {
      // 2단 계단 집: 아래층 위에 작은 위층, 옆으로 바깥 계단
      const w = 7 + r() * 2, d = 6 + r() * 1.5, gy = Y(x, z), m = [MAT.adobe, MAT.adobe2, MAT.adobe3][(r() * 3) | 0]
      box(x, gy - 0.3, z, w, 3.8, d, m, ry)
      const [ux, uz] = rot(x, z, ry, -w * 0.18, -d * 0.15); box(ux, gy + 3.5, uz, w * 0.55, 3, d * 0.6, m, ry)
      for (const [ox, oz, sx, sz] of [[0, d / 2 - 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d]] as const) { const [px, pz] = rot(x, z, ry, ox, oz); box(px, gy + 3.5, pz, sx, 0.5, sz, m, ry) }
      for (let i = 0; i < 7; i++) { const [px, pz] = rot(x, z, ry, w / 2 + 0.6, d / 2 - 0.6 - i * 0.62); box(px, gy - 0.3, pz, 1.1, 0.55 * (i + 1), 0.62, m, ry) }
      { const [px, pz] = rot(x, z, ry, -w * 0.15, d / 2 + 0.02); box(px, gy, pz, 1.2, 2.2, 0.1, MAT.dark, ry) }
      for (const sx of [-1, 1]) { const [px, pz] = rot(ux, uz, ry, sx * w * 0.14, d * 0.3 + 0.02); box(px, gy + 4.4, pz, 0.6, 1, 0.1, MAT.dark, ry) }
      { const [px, pz] = rot(x, z, ry, w * 0.25, d * 0.2); box(px, gy + 3.55, pz, 2.2, 0.05, 1.6, MAT.cloth[(r() * 5) | 0], ry); for (const k of [-1, 1]) { const [qx, qz] = rot(px, pz, ry, k * 1.05, 0.75); cyl(qx, gy + 3.5, qz, 0.05, 2, MAT.darkwood) } }
      boxes.push({ x, z, hw: w / 2 + 1.3, hd: d / 2 + 0.2, rot: ry })
      return Math.max(w, d) + 1
    }
    if (v < 0.32) {
      // 바람탑 집: 네모난 바람잡이 탑이 솟아요
      const w = 7 + r() * 2, d = 6.5 + r(), gy = Y(x, z), m = [MAT.adobe, MAT.adobe2, MAT.adobe3][(r() * 3) | 0]
      box(x, gy - 0.3, z, w, 4.6, d, m, ry)
      const [tx, tz] = rot(x, z, ry, w / 2 - 1.3, -d / 2 + 1.3)
      box(tx, gy + 4.2, tz, 2.2, 5, 2.2, m, ry)
      for (const [ox, oz] of [[0, 1.12], [0, -1.12], [1.12, 0], [-1.12, 0]] as const) { const [px, pz] = rot(tx, tz, ry, ox, oz); box(px, gy + 7.4, pz, ox ? 0.1 : 0.4, 1.3, oz ? 0.1 : 0.4, MAT.dark, ry) }
      box(tx, gy + 9.2, tz, 2.6, 0.3, 2.6, m, ry)
      { const [px, pz] = rot(x, z, ry, -0.8, d / 2 + 0.02); box(px, gy, pz, 1.3, 2.4, 0.1, MAT.dark, ry) }
      for (const sx of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * w * 0.32, d / 2 + 0.02); box(px, gy + 2.2, pz, 0.7, 1, 0.1, MAT.dark, ry); box(px, gy + 1.9, pz + 0.01, 0.9, 0.1, 0.25, MAT.darkwood, ry) }
      boxes.push({ x, z, hw: w / 2 + 0.2, hd: d / 2 + 0.2, rot: ry })
      return Math.max(w, d)
    }
    if (v < 0.45) {
      // 유목민 천막: 장대 위로 늘어진 큰 천, 양탄자와 방석
      const gy = Y(x, z), cm = MAT.cloth[(r() * 5) | 0], w = 6 + r() * 2, d = 4.5
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * w / 2, sz * d / 2); cyl(px, gy - 0.2, pz, 0.07, sx === 0 ? 3 : 2.3, MAT.darkwood) }
      for (const sz of [-1, 1]) { const [px, pz] = rot(x, z, ry, 0, sz * d / 4); mg.add(BOX, cm, new THREE.Matrix4().compose(new THREE.Vector3(px, gy + 2.55, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(sz * 0.28, ry, 0, 'YXZ')), new THREE.Vector3(w + 0.6, 0.05, d / 2 + 0.3))) }
      { const [px, pz] = rot(x, z, ry, 0, -d / 2); box(px, gy - 0.1, pz, w, 2.3, 0.05, cm, ry) }
      box(x, gy - 0.05, z, w * 0.8, 0.06, d * 0.8, MAT.cloth[(r() * 5) | 0], ry)
      for (let i = 0; i < 3; i++) { const [px, pz] = rot(x, z, ry, -w * 0.3 + i * w * 0.3, -d * 0.25); box(px, gy, pz, 0.8, 0.25, 0.8, MAT.cloth[(r() * 5) | 0], ry) }
      const [fx, fz] = rot(x, z, ry, w / 2 + 1.5, d / 2 + 0.5); box(fx, Y(fx, fz), fz, 0.6, 0.15, 0.6, MAT.dark)
      boxes.push({ x, z, hw: w / 2 + 0.2, hd: d / 2 + 0.2, rot: ry })
      return w + 1
    }
    if ((v < 0.58 || (big && v < 0.75)) && free(x, z, big ? 8 : 6) && !onStreet(x, z, big ? 8 : 6)) {
      // 안뜰 집: 흙벽 담 안에 야자수와 작은 연못
      const W = big ? 15 : 11, D = big ? 13 : 10, gy = Y(x, z), m = [MAT.adobe, MAT.adobe2, MAT.adobe3][(r() * 3) | 0]
      for (const [ox, oz, sx, sz] of [[0, -D / 2, W, 0.6], [-W / 2, 0, 0.6, D], [W / 2, 0, 0.6, D], [-W / 4 - 1, D / 2, W / 2 - 2, 0.6], [W / 4 + 1, D / 2, W / 2 - 2, 0.6]] as const) {
        const [px, pz] = rot(x, z, ry, ox, oz); box(px, gy - 0.3, pz, sx, 2.9, sz, m, ry); boxes.push({ x: px, z: pz, hw: sx / 2 + 0.1, hd: sz / 2 + 0.1, rot: ry })
      }
      const [hx, hz] = rot(x, z, ry, 0, -D / 2 + 2.6); box(hx, gy - 0.3, hz, W - 1.2, 4.6, 4.2, m, ry)
      { const [px, pz] = rot(hx, hz, ry, 0, 2.12); box(px, gy, pz, 1.2, 2.2, 0.1, MAT.dark, ry) }
      if (big) mg.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.domeB, MM(hx, gy + 4.3, hz, 0, 1.8, 2.1, 1.8))
      const [px2, pz2] = rot(x, z, ry, -W / 4, D / 6); palm(px2, pz2, 5 + r() * 2)
      const [wx2, wz2] = rot(x, z, ry, W / 5, D / 6); box(wx2, gy - 0.2, wz2, 2.4, 0.45, 2.4, MAT.adobe3, ry); box(wx2, gy + 0.05, wz2, 2, 0.22, 2, MAT.water, ry)
      return Math.max(W, D) * 0.8
    }
    if (v < 0.7) {
      // 아치 회랑 집: 앞에 기둥이 늘어선 그늘 회랑
      const w = 8 + r() * 2, d = 6, gy = Y(x, z), m = [MAT.adobe, MAT.adobe2, MAT.adobe3][(r() * 3) | 0]
      box(x, gy - 0.3, z, w, 5.2, d, m, ry)
      const n = 4
      for (let i = 0; i <= n; i++) { const [px, pz] = rot(x, z, ry, -w / 2 + 0.3 + i * (w - 0.6) / n, d / 2 + 1.8); cyl(px, gy - 0.2, pz, 0.24, 3, m); mg.add(new THREE.SphereGeometry(0.34, 8, 6), m, MM(px, gy + 2.85, pz)) }
      { const [px, pz] = rot(x, z, ry, 0, d / 2 + 1.8); box(px, gy + 2.8, pz, w, 0.55, 0.55, m, ry) }
      { const [px, pz] = rot(x, z, ry, 0, d / 2 + 0.9); box(px, gy + 3.25, pz, w, 0.2, 2.1, m, ry) }
      for (let i = 0; i < n; i++) { const [px, pz] = rot(x, z, ry, -w / 2 + 0.3 + (i + 0.5) * (w - 0.6) / n, d / 2 + 0.02); box(px, gy, pz, 0.9, i % 2 ? 1.4 : 2.2, 0.1, MAT.dark, ry) }
      for (const sx of [-1, 1]) { const [px, pz] = rot(x, z, ry, sx * w * 0.3, d / 2 + 0.02); box(px, gy + 3.6, pz, 0.6, 0.8, 0.1, MAT.dark, ry) }
      { const [px, pz] = rot(x, z, ry, w / 2 + 1.4, d / 2 + 1); palm(px, pz, 4.5 + r() * 2) }
      boxes.push({ x, z, hw: w / 2 + 0.2, hd: d / 2 + 2, rot: ry })
      return Math.max(w, d) + 1.5
    }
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


  // ───── 성: 둘레 성벽과 둥근 모퉁이 탑, 성문 누각, 본성(망루 넷)과 높은 탑, 안뜰 ─────
  const castle = (cx: number, cz: number, s: number) => {
    const ry = Math.atan2(t.x - cx, t.z - cz)
    const P = (dx: number, dz: number) => rot(cx, cz, ry, dx, dz)
    // 나라마다 성 모양이 달라요: 동화 같은 흰 성(호수·섬), 검은 요새(변경), 돌계단 성(산악), 기사의 성(왕국)
    const form: 'fairy' | 'grim' | 'stepped' | 'classic' = st === 'lake' || st === 'isle' ? 'fairy' : st === 'march' || st === 'frontier' ? 'grim' : st === 'mountain' ? 'stepped' : 'classic'
    const HW = 30 * s, HD = 24 * s, WH = 4 + 6 * s + (form === 'grim' ? 2.5 : 0), TH = 2.4 * Math.max(s, 0.6), G = Math.max(5, 7 * s)
    const wm = ctx.tileMat('Floor_UnevenBrick', STONE_TINT[st] ?? 0xa8a094, 0.4)
    const roofC = st === 'lake' ? 0x3c5e9a : st === 'march' ? 0x2a2e34 : st === 'mountain' ? 0x4a4a55 : st === 'frontier' ? 0x4e6a34 : st === 'isle' ? 0x2a8a8a : 0x3a4a8a
    const rm = roofMat(roofC)
    const flag = MAT.cloth[st === 'lake' ? 1 : st === 'march' ? 3 : st === 'mountain' ? 4 : st === 'isle' ? 1 : 0]
    const ground = (pts: (readonly [number, number])[]) => { let lo = Infinity, hi = -Infinity; for (const [lx, lz] of pts) { const [wx, wz] = P(lx, lz); const h = Y(wx, wz); lo = Math.min(lo, h); hi = Math.max(hi, h) } return [lo, hi] as const }
    const merlon = (lx: number, lz: number, y: number, along: 'x' | 'z') => { const [wx, wz] = P(lx, lz); box(wx, y, wz, along === 'x' ? 1.1 : 0.55, 1.1, along === 'x' ? 0.55 : 1.1, wm, ry) }
    // 성벽 한 토막 (아래는 땅속까지 내려서 비탈에서 뜨지 않게)
    const seg = (lx: number, lz: number, len: number, alongX: boolean, outer: number) => {
      const pts: [number, number][] = []
      for (let i = 0; i <= 6; i++) { const u = -len / 2 + (i / 6) * len; pts.push(alongX ? [lx + u, lz] : [lx, lz + u]) }
      const [lo, hi] = ground(pts)
      const [wx, wz] = P(lx, lz)
      box(wx, lo - 1.5, wz, alongX ? len : TH, hi + WH - lo + 1.5, alongX ? TH : len, wm, ry)
      // 바깥쪽 성가퀴와 안쪽 난간
      for (let u = -len / 2 + 0.8; u < len / 2 - 0.5; u += 2.2) {
        if (alongX) { merlon(lx + u, lz + outer * (TH / 2 - 0.28), hi + WH, 'x') } else merlon(lx + outer * (TH / 2 - 0.28), lz + u, hi + WH, 'z')
      }
      { const [ix, iz] = P(alongX ? lx : lx - outer * (TH / 2 - 0.1), alongX ? lz - outer * (TH / 2 - 0.1) : lz); box(ix, hi + WH, iz, alongX ? len : 0.2, 0.5, alongX ? 0.2 : len, wm, ry) }
      boxes.push({ x: wx, z: wz, hw: (alongX ? len : TH) / 2, hd: (alongX ? TH : len) / 2, rot: ry })
      return hi
    }
    // 둥근 탑과 원뿔 지붕
    const roundTower = (lx: number, lz: number, R: number, h: number) => {
      if (form === 'grim' || form === 'stepped') return squareTower(lx, lz, R, h)
      if (form === 'fairy') { R *= 0.82; h *= 1.4 }
      const [wx, wz] = P(lx, lz), [lo, hi] = ground([[lx - R, lz], [lx + R, lz], [lx, lz - R], [lx, lz + R], [lx, lz]])
      mg.add(CYL20, wm, MM(wx, (lo - 1.5 + hi + h) / 2, wz, 0, R * 2, hi + h - lo + 1.5, R * 2))
      mg.add(CYL20, wm, MM(wx, hi + h + 0.15, wz, 0, R * 2 + 0.6, 0.3, R * 2 + 0.6))
      const n = Math.max(8, Math.round(R * 3))
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; box(wx + Math.cos(a) * (R + 0.05), hi + h + 0.3, wz + Math.sin(a) * (R + 0.05), 0.9, 1, 0.5, wm, -a + Math.PI / 2) }
      const coneH = form === 'fairy' ? R * 4 : R * 2.5
      mg.add(CONE20, rm, MM(wx, hi + h + 1.3 + coneH / 2, wz, 0, R * 2 + 1.2, coneH, R * 2 + 1.2))
      if (form === 'fairy') { // 흰 성: 지붕 아래 둥근 띠, 끝에 금빛 뾰족 장식
        mg.add(CYL20, MAT.gold, MM(wx, hi + h * 0.62, wz, 0, R * 2 + 0.25, 0.3, R * 2 + 0.25))
        cyl(wx, hi + h + 1.3 + coneH - 0.2, wz, 0.07, 1.6, MAT.gold)
      }
      // 화살 구멍
      for (let k = 0; k < 4; k++) { const a = ry + (k * Math.PI) / 2 + 0.4, y = hi + h * (0.35 + 0.2 * (k % 2)); box(wx + Math.sin(a) * (R - 0.02), y, wz + Math.cos(a) * (R - 0.02), 0.22, 1.1, 0.1, MAT.dark, a) }
      cols.push({ x: wx, z: wz, r: R + 0.2 })
      return hi + h + 1.3 + coneH
    }
    // 네모 탑: 검은 요새는 평평한 성가퀴와 화톳불, 산악 성은 돌 피라미드 지붕
    const squareTower = (lx: number, lz: number, R: number, h: number) => {
      const W = R * 1.8, [wx, wz] = P(lx, lz), [lo, hi] = ground([[lx - W / 2, lz - W / 2], [lx + W / 2, lz - W / 2], [lx - W / 2, lz + W / 2], [lx + W / 2, lz + W / 2], [lx, lz]])
      const th = form === 'grim' ? h + 2 : h
      box(wx, lo - 1.5, wz, W, hi + th - lo + 1.5, W, wm, ry)
      // 위로 튀어나온 돌 받침과 성가퀴
      box(wx, hi + th - 0.4, wz, W + 0.9, 0.6, W + 0.9, wm, ry)
      for (let u = -W / 2; u <= W / 2 + 0.01; u += W / 3) { merlon(lx + u, lz + W / 2 + 0.2, hi + th + 0.2, 'x'); merlon(lx + u, lz - W / 2 - 0.2, hi + th + 0.2, 'x'); merlon(lx + W / 2 + 0.2, lz + u, hi + th + 0.2, 'z'); merlon(lx - W / 2 - 0.2, lz + u, hi + th + 0.2, 'z') }
      // 좁은 화살 구멍 두 줄
      for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { const a = ry + (k * Math.PI) / 2, [ax, az] = [wx + Math.sin(a) * (W / 2 + 0.02), wz + Math.cos(a) * (W / 2 + 0.02)]; box(ax, hi + th * (0.3 + j * 0.3), az, 0.22, 1.2, 0.1, MAT.dark, a) }
      let top = hi + th + 1.3
      if (form === 'stepped') { mg.add(PYR4, rm, MM(wx, hi + th + 0.2 + W * 0.55, wz, ry, W + 0.6, W * 1.1, W + 0.6)); top = hi + th + W * 1.1 }
      else { // 화톳불
        cyl(wx, hi + th - 0.1, wz, 0.5, 0.6, MAT.dark)
        const lp = new THREE.Vector3(wx, hi + th + 1, wz); mg.add(BOX, LAMP_MAT, MM(wx, hi + th + 0.75, wz, 0, 0.6, 0.5, 0.6)); lamps.push(lp); LAMPS.push(lp)
      }
      cols.push({ x: wx, z: wz, r: W * 0.62 })
      return top
    }
    const banner = (lx: number, lz: number, y: number, h: number, face: number) => { const [wx, wz] = P(lx, lz); mg.add(BOX, flag, MM(wx, y - h / 2, wz, ry + face, 1.5, h, 0.06)); box(wx, y - h + 0.02, wz, 0.5, 0.25, 0.08, MAT.gold, ry + face); box(wx, y, wz, 1.8, 0.1, 0.1, MAT.dark, ry + face) }
    const flagPole = (wx: number, wz: number, y: number) => { cyl(wx, y, wz, 0.06, 4, MAT.dark); mg.add(BOX, flag, MM(wx + Math.cos(ry) * 1, y + 3.3, wz - Math.sin(ry) * 1, ry, 2, 1.1, 0.05)) }

    // 안뜰 돌바닥 (땅 모양을 따라 덮어요)
    { const pg = new THREE.PlaneGeometry(HW * 2, HD * 2, Math.ceil(HW / 3), Math.ceil(HD / 3)).rotateX(-Math.PI / 2)
      const pp = pg.attributes.position as THREE.BufferAttribute, uv = pg.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < pp.count; i++) { const lx = pp.getX(i), lz = pp.getZ(i); const [wx, wz] = P(lx, lz); pp.setXYZ(i, wx, Y(wx, wz) + 0.07, wz); uv.setXY(i, lx / 4, lz / 4) }
      pg.computeVertexNormals(); const m = new THREE.Mesh(pg, pave); m.receiveShadow = true; g.add(m) }
    // 성벽 넷 (앞은 성문 자리를 비워요)
    seg(0, -HD, HW * 2, true, -1)
    seg(-HW, 0, HD * 2, false, -1); seg(HW, 0, HD * 2, false, 1)
    const fl = (HW - G / 2 - 2.6 * s - 1.5)
    seg(-(HW + G / 2 + 2.6 * s + 1.5) / 2, HD, fl, true, 1); seg((HW + G / 2 + 2.6 * s + 1.5) / 2, HD, fl, true, 1)
    // 모퉁이 탑
    const R = 2.2 + 2.2 * s
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) roundTower(sx * HW, sz * HD, R, WH + 4 + 2 * s)
    // 성벽 중간 망루 (큰 성만)
    if (s > 0.7) for (const sx of [-1, 1]) roundTower(sx * HW, 0, R * 0.75, WH + 2.5)
    // 성문 누각: 네모난 탑 둘, 위를 잇는 다리, 내려오다 멈춘 쇠창살, 열린 나무 문
    const gw = 2.6 * s + 3
    let gateTop = 0
    for (const sx of [-1, 1]) {
      const lx = sx * (G / 2 + gw / 2), [lo, hi] = ground([[lx - gw / 2, HD], [lx + gw / 2, HD], [lx, HD + gw / 2], [lx, HD - gw / 2]])
      const [wx, wz] = P(lx, HD), h = WH + 5
      box(wx, lo - 1.5, wz, gw, hi + h - lo + 1.5, gw + 1, wm, ry)
      mg.add(PYR4, rm, MM(wx, hi + h + 1.6, wz, ry, gw + 0.8, 3.2, gw + 1.8))
      for (const [mx, mz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) merlon(lx + mx * (gw / 2 - 0.3), HD + mz * ((gw + 1) / 2 - 0.3), hi + h, 'x')
      banner(lx, HD + (gw + 1) / 2 + 0.05, hi + h - 1, 4.5, 0)
      { const [qx, qz] = P(lx, HD + (gw + 1) / 2 + 0.05); box(qx, hi + h * 0.55, qz, 0.25, 1.2, 0.1, MAT.dark, ry) }
      boxes.push({ x: wx, z: wz, hw: gw / 2, hd: (gw + 1) / 2, rot: ry })
      gateTop = Math.max(gateTop, hi)
      // 열린 성문짝
      const [dx2, dz2] = P(sx * (G / 2 - 0.3), HD - 1.2); box(dx2, gateTop, dz2, 0.18, 4.2 * Math.min(1, s + 0.35), G / 2 - 0.2, MAT.darkwood, ry)
      // 성문 앞 횃불등
      lamp(...P(sx * (G / 2 + gw + 0.8), HD + 2))
    }
    { const [wx, wz] = P(0, HD), y0 = gateTop + 4.6 * Math.min(1, s + 0.35)
      box(wx, y0, wz, G + 0.2, WH + 5 - (y0 - gateTop), gw + 1, wm, ry)
      for (let i = 0; i < Math.round(G / 0.7); i++) { const [bx3, bz3] = P(-G / 2 + 0.35 + i * 0.7, HD + gw / 2 + 0.2); box(bx3, y0 - 0.9, bz3, 0.08, 0.95, 0.08, MAT.dark, ry) }
      { const [bx3, bz3] = P(0, HD + gw / 2 + 0.2); box(bx3, y0 - 0.6, bz3, G, 0.08, 0.08, MAT.dark, ry); box(bx3, y0 - 0.15, bz3, G, 0.08, 0.08, MAT.dark, ry) }
      for (let u = -G / 2; u <= G / 2; u += 1.6) merlon(u, HD + (gw + 1) / 2 - 0.3, gateTop + WH + 5, 'x') }

    // 본성: 큰 돌 건물 + 모퉁이 망루 넷 + 가운데 뒤쪽 높은 탑
    const KW = 9 + 11 * s, KD = 7 + 8 * s, KH = 6 + 9 * s, kz0 = -HD + KD / 2 + TH + 3 * s + 1
    { const [lo, hi] = ground([[-KW / 2, kz0 - KD / 2], [KW / 2, kz0 - KD / 2], [-KW / 2, kz0 + KD / 2], [KW / 2, kz0 + KD / 2], [0, kz0]])
      const [wx, wz] = P(0, kz0)
      box(wx, lo - 1.5, wz, KW, hi + KH - lo + 1.5, KD, wm, ry)
      // 띠 장식과 성가퀴
      box(wx, hi + KH * 0.52, wz, KW + 0.3, 0.35, KD + 0.3, wm, ry)
      for (let u = -KW / 2 + 0.7; u < KW / 2; u += 2) { merlon(u, kz0 + KD / 2 - 0.25, hi + KH, 'x'); merlon(u, kz0 - KD / 2 + 0.25, hi + KH, 'x') }
      for (let u = -KD / 2 + 0.7; u < KD / 2; u += 2) { merlon(-KW / 2 + 0.25, kz0 + u, hi + KH, 'z'); merlon(KW / 2 - 0.25, kz0 + u, hi + KH, 'z') }
      // 앞 창문 두 줄 (밤에 불이 켜져요)과 뒤 창
      for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) {
        const lx = -KW / 2 + KW * (i + 0.5) / 5
        if (row === 0 && i === 2) continue
        for (const f of [1, -1]) { const [qx, qz] = P(lx, kz0 + f * (KD / 2 + 0.03)); mg.add(BOX, LAMP_MAT, MM(qx, hi + KH * (row ? 0.68 : 0.3), qz, ry, 0.9, 1.6, 0.08)); box(qx, hi + KH * (row ? 0.68 : 0.3) + 0.95, qz, 1.3, 0.25, 0.2, wm, ry) }
      }
      // 정문: 계단, 큰 나무문과 금장식, 양옆 깃발
      { const [qx, qz] = P(0, kz0 + KD / 2 + 1.4); for (let k = 0; k < 3; k++) { const [sx3, sz3] = P(0, kz0 + KD / 2 + 2.6 - k * 0.8); box(sx3, Y(sx3, sz3) - 0.6, sz3, 6 - k * 0.6, 0.65 + k * 0.25, 0.85, wm, ry) }
        const [dx3, dz3] = P(0, kz0 + KD / 2 + 0.06); box(dx3, hi + 0.5, dz3, 3.2, 4.4, 0.14, MAT.darkwood, ry); box(dx3, hi + 4.9, dz3, 3.8, 0.4, 0.3, MAT.gold, ry); box(dx3, hi + 2.4, dz3, 0.08, 3.9, 0.18, MAT.dark, ry)
        void qx; void qz }
      for (const sx of [-1, 1]) banner(sx * (KW / 2 - 2.6), kz0 + KD / 2 + 0.08, hi + KH - 0.6, KH * 0.45, 0)
      boxes.push({ x: wx, z: wz, hw: KW / 2, hd: KD / 2, rot: ry })
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const tr = 1.1 + 1.1 * s, [qx, qz] = P(sx * KW / 2, kz0 + sz * KD / 2)
        mg.add(CYL20, wm, MM(qx, (lo - 1 + hi + KH + 4) / 2, qz, 0, tr * 2, hi + KH + 4 - lo + 1, tr * 2))
        mg.add(CONE20, rm, MM(qx, hi + KH + 4 + tr * 1.3, qz, 0, tr * 2 + 0.7, tr * 2.6, tr * 2 + 0.7))
        mg.add(BOX, LAMP_MAT, MM(qx + Math.sin(ry + sx * 0.7) * tr, hi + KH + 1.6, qz + Math.cos(ry + sx * 0.7) * tr, ry + sx * 0.7, 0.5, 1, 0.08))
        cols.push({ x: qx, z: qz, r: tr })
      }
      // 높은 탑
      const BT = 4.5 + 4 * s, BH = KH + 10 + 10 * s + (form === 'fairy' ? 8 * s : 0), [tx, tz] = P(0, kz0 - KD * 0.12)
      if (form === 'fairy') mg.add(CYL20, wm, MM(tx, hi + BH / 2, tz, 0, BT * 1.1, BH, BT * 1.1))
      else if (form === 'stepped') mg.add(OCT8, wm, MM(tx, hi + BH / 2, tz, ry, BT * 1.15, BH, BT * 1.15))
      else box(tx, hi, tz, BT, BH, BT, wm, ry)
      box(tx, hi + BH - 0.2, tz, BT + 0.6, 0.5, BT + 0.6, wm, ry)
      // 산악 성: 본성 위에 한 층 더 (계단처럼)
      if (form === 'stepped') { const [ux, uz] = P(0, kz0 + KD * 0.05); box(ux, hi + KH, uz, KW * 0.62, KH * 0.45, KD * 0.7, wm, ry); mg.add(PYR4, rm, MM(ux, hi + KH * 1.45 + 1.6, uz, ry, KW * 0.66, 3.2, KD * 0.74)) }
      // 검은 요새: 본성 앞을 지키는 두 개의 버팀벽
      if (form === 'grim') for (const sx of [-1, 1]) { const [ux, uz] = P(sx * KW * 0.3, kz0 + KD / 2 + 0.9); box(ux, lo - 1, uz, 1.6, hi + KH * 0.7 - lo + 1, 1.8, wm, ry) }
      for (let k = 0; k < 4; k++) { const a = ry + (k * Math.PI) / 2; for (let j = 0; j < 3; j++) mg.add(BOX, LAMP_MAT, MM(tx + Math.sin(a) * (BT / 2 + 0.03), hi + KH + 2 + j * (BH - KH - 4) / 3, tz + Math.cos(a) * (BT / 2 + 0.03), a, 0.6, 1.3, 0.08)) }
      const tRoof = form === 'fairy' ? BT * 3.2 : form === 'grim' ? 0 : BT * 1.8
      if (form === 'fairy') { mg.add(CONE20, rm, MM(tx, hi + BH + tRoof / 2, tz, 0, BT * 1.1 + 1.2, tRoof, BT * 1.1 + 1.2)); mg.add(CYL20, MAT.gold, MM(tx, hi + BH - 2.4, tz, 0, BT * 1.1 + 0.3, 0.35, BT * 1.1 + 0.3)) }
      else if (form === 'stepped') mg.add(OCTCONE, rm, MM(tx, hi + BH + tRoof / 2, tz, ry, BT * 1.15 + 1, tRoof, BT * 1.15 + 1))
      else if (form === 'grim') { for (let u = -BT / 2; u <= BT / 2 + 0.01; u += BT / 3) { const [m1, m2] = P(u, kz0 - KD * 0.12 + BT / 2 + 0.2); box(m1, hi + BH + 0.05, m2, 1.1, 1.1, 0.55, wm, ry); const [m3, m4] = P(u, kz0 - KD * 0.12 - BT / 2 - 0.2); box(m3, hi + BH + 0.05, m4, 1.1, 1.1, 0.55, wm, ry) } }
      else mg.add(PYR4, rm, MM(tx, hi + BH + 0.05 + (BT * 0.9), tz, ry, BT + 1, BT * 1.8, BT + 1))
      flagPole(tx, tz, hi + BH + tRoof - 0.2)
      const lp = new THREE.Vector3(tx, hi + BH * 0.7, tz); lamps.push(lp); LAMPS.push(lp)
    }
    // 큰 성: 안뜰 막사와 마구간, 우물, 상자, 훈련 허수아비
    if (s > 0.6) {
      const bl = houseSizes(6).filter((n) => n <= Math.min(14, HD * 1.1)).pop() ?? 10
      for (const sx of [-1, 1]) {
        const lx = sx * (HW - TH / 2 - 3.6), lz = HD * 0.3
        const [wx, wz] = P(lx, lz)
        const bb = buildHouse(b, new THREE.Matrix4().compose(new THREE.Vector3(wx, Y(wx, wz), wz), new THREE.Quaternion().setFromAxisAngle(UP, ry - sx * Math.PI / 2), new THREE.Vector3(1, 1, 1)), { w: 6, l: bl, floors: sx < 0 ? 2 : 1, brick: true, seed: Math.round(wx * 3 + wz), chimney: sx < 0, palette: { plaster: [0xd8d0c0], roof: [roofC] } })
        boxes.push({ x: wx, z: wz, hw: bb.hw, hd: bb.hd, rot: ry - sx * Math.PI / 2 })
        box(wx, Y(wx, wz) - 0.6, wz, 6.5, 0.75, bl + 0.5, wm, ry)
      }
      well(...P(HW * 0.45, HD * 0.55))
      for (let i = 0; i < 3; i++) { const [px, pz] = P(-HW * 0.45 + i * 1.6, HD * 0.62); b.add('village.glb', 'Prop_Crate', MM(px, Y(px, pz), pz, ry + i * 0.4)) }
      cols.push({ x: P(-HW * 0.45 + 1.6, HD * 0.62)[0], z: P(-HW * 0.45 + 1.6, HD * 0.62)[1], r: 2.2 })
      for (const lx of [-HW * 0.3, HW * 0.3]) lamp(...P(lx, kz0 + KD / 2 + 4))
    }
    // 경비병: 성문 밖 둘, 본성 계단 앞 둘
    const outfit = st === 'lake' ? '#2a4a8a' : st === 'march' ? '#3a4a3a' : '#3a4a8a'
    for (const sx of [-1, 1]) {
      const [gx, gz] = P(sx * (G / 2 + 0.8), HD + gw / 2 + 2.2)
      folk.push({ name: `성문 경비병 ${nm(sx < 0 ? 'm' : 'f')}`, role: 'guard', body: sx < 0 ? 'm' : 'f', x: gx, z: gz, yaw: ry, outfit, style: 'ranger' })
      const [kx2, kz2] = P(sx * 2.6, kz0 + KD / 2 + 3.6)
      if (s > 0.6) folk.push({ name: `근위병 ${nm('m')}`, role: 'guard', body: 'm', x: kx2, z: kz2, yaw: ry, outfit, style: 'ranger' })
    }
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
  if (!castleS) { kx = t.x + Math.cos(north) * (plazaR + 26); kz = t.z + Math.sin(north) * (plazaR + 26); if (onStreet(kx, kz, 8)) kx += 22 }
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
    } else if (castleS) {
      castle(kx, kz, castleS)
    }
    if (!castleS) folk.push({ name: st === 'east' ? `금군 위사 ${nm('m')}` : `근위병 ${nm('m')}`, role: 'guard', body: 'm', x: kx - 4, z: kz + 16, yaw: 0, outfit: st === 'east' ? '#7a2a2a' : '#3a4a8a', style: 'ranger' })
    if (!castleS) folk.push({ name: st === 'east' ? `금군 위사 ${nm('m')}` : `근위병 ${nm('f')}`, role: 'guard', body: 'f', x: kx + 4, z: kz + 16, yaw: 0, outfit: st === 'east' ? '#7a2a2a' : '#3a4a8a', style: 'ranger' })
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
  if (t.kind === 'town' && castleS) { castle(kx, kz, castleS); yield }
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

  // ───── 거리 꾸미기: 집 앞 통·상자·자루·화분, 빈터의 나무와 꽃밭 (휑한 데가 없게) ─────
  {
    const want2 = t.kind === 'capital' ? (hi ? 260 : 140) : t.kind === 'town' || t.kind === 'port' ? (hi ? 110 : 60) : t.kind === 'village' ? (hi ? 40 : 24) : t.kind === 'sect' || t.kind === 'fort' ? 20 : 8
    const houseNear = (x: number, z: number) => placed.some((p) => p.r < 9 && Math.hypot(p.x - x, p.z - z) < p.r + 2.6)
    const treeK = st === 'snow' || st === 'mountain' ? () => `Pine_${1 + ((r() * 5) | 0)}` : st === 'east' ? () => (r() < 0.6 ? `Birch_${1 + ((r() * 3) | 0)}` : `CommonTree_${1 + ((r() * 5) | 0)}`) : st === 'swamp' ? () => `TwistedTree_${1 + ((r() * 3) | 0)}` : () => `CommonTree_${1 + ((r() * 5) | 0)}`
    const potM = st === 'desert' ? MAT.adobe2 : st === 'east' ? MAT.darkwood : MAT.soil
    for (let k = 0, c = 0; k < want2 * 8 && c < want2; k++) {
      const a = r() * Math.PI * 2, d = plazaR + 2 + Math.sqrt(r()) * (t.r - plazaR - 5)
      const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
      if (!dry(x, z) || onStreet(x, z, 0.4) || !free(x, z, 0.9)) continue
      const gy = Y(x, z), ry = r() * 6.28, q = r()
      if (houseNear(x, z)) {
        // 집 앞 살림살이
        if (q < 0.28) { const n = 1 + ((r() * 3) | 0); for (let i = 0; i < n; i++) cyl(x + (i % 2) * 0.75, gy, z + (i >> 1) * 0.75, 0.34, 0.9, MAT.wood); cols.push({ x, z, r: 0.7 }) }
        else if (q < 0.52) { box(x, gy, z, 0.9, 0.8, 0.9, MAT.darkwood, ry); if (r() < 0.6) box(x + 0.15, gy + 0.8, z + 0.1, 0.65, 0.6, 0.65, MAT.wood, ry + 0.4); cols.push({ x, z, r: 0.7 }) }
        else if (q < 0.7) { cyl(x, gy, z, 0.36, 0.55, potM); if (st !== 'desert' && st !== 'snow') trees.add('Bush_Common_Flowers', MM(x, gy + 0.45, z, r() * 6, 0.42, 0.36, 0.42)); else if (st === 'desert') cyl(x, gy + 0.55, z, 0.18, 0.25, potM) }
        else if (q < 0.84) { for (let i = 0; i < 3; i++) box(x + i * 0.55 - 0.55, gy, z, 0.5, 0.42, 0.7, MAT.hay, ry) }
        else if (st === 'snow' || st === 'mountain' || st === 'march') { for (let i = 0; i < 6; i++) { const o = MM(x, gy + 0.2 + Math.floor(i / 3) * 0.38, z + (i % 3) * 0.4 - 0.4, 0, 0.36, 1.8, 0.36); mg.add(CYL, MAT.log, o.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))) } cols.push({ x, z, r: 0.9 }) }
        else { box(x, gy + 0.42, z, 1.6, 0.08, 0.45, MAT.wood, ry); box(x, gy, z, 0.1, 0.42, 0.4, MAT.wood, ry) }
        placed.push({ x, z, r: 0.8 })
      } else {
        // 빈터: 나무 한 그루, 덤불, 꽃밭, 잔디
        if (st === 'desert') { if (q < 0.45) { cyl(x, gy, z, 0.55, 0.7, MAT.adobe2); trees.add('Bush_Common', MM(x, gy + 0.55, z, r() * 6, 0.6, 0.6, 0.6)) } else if (q < 0.75) { for (let i = 0; i < 3; i++) cyl(x + (r() - 0.5) * 1.4, gy, z + (r() - 0.5) * 1.4, 0.3 + r() * 0.15, 0.6 + r() * 0.5, MAT.adobe) } else trees.add('Rock_Medium_' + (1 + ((r() * 4) | 0)), MM(x, gy - 0.3, z, ry, 0.6, 0.6, 0.6)); placed.push({ x, z, r: 1.2 }); c++; continue }
        if (q < 0.3) { const sc = 0.75 + r() * 0.35; trees.add(treeK(), MM(x, gy - 0.2, z, ry, sc, sc, sc)); cols.push({ x, z, r: 0.5 }); placed.push({ x, z, r: 2.4 }) }
        else if (q < 0.55 && st !== 'snow') { for (let i = 0; i < 5; i++) { const fx = x + (r() - 0.5) * 2.6, fz = z + (r() - 0.5) * 2.6; trees.add(`Flower_${[1, 2, 3, 4, 7][(r() * 5) | 0]}_Group`, MM(fx, Y(fx, fz), fz, r() * 6, 0.9, 0.9, 0.9)) } placed.push({ x, z, r: 1.6 }) }
        else if (q < 0.8) { trees.add(st === 'snow' ? 'Bush_Large' : r() < 0.5 ? 'Bush_Common' : 'Bush_Large', MM(x, gy, z, ry, 0.9, 0.9, 0.9)); cols.push({ x, z, r: 0.6 }); placed.push({ x, z, r: 1.2 }) }
        else { for (let i = 0; i < 6; i++) { const fx = x + (r() - 0.5) * 3, fz = z + (r() - 0.5) * 3; trees.add(r() < 0.5 ? 'Grass_Common_Tall' : 'Grass_Wispy_Tall', MM(fx, Y(fx, fz), fz, r() * 6, 0.9, 0.9, 0.9)) } placed.push({ x, z, r: 1.4 }) }
      }
      c++
      if (c % 30 === 0) yield
    }
  }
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
    case 'rift': {
      // 이야기 속 균열: 뒤쪽에 결정이 둥글게 솟고, 가운데는 보스와 싸울 빈 터, 땅에는 빛나는 균열
      const ice = l.id === 'frostrift'
      const cm = ice ? ICE_CRYSTAL : MAT.crystal
      for (let i = 0; i < 22; i++) {
        const a = Math.PI * (1.05 + (i / 21) * 0.9) + (r() - 0.5) * 0.12, d = 24 + r() * 12, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, hh = 5 + r() * (i % 5 === 0 ? 22 : 9)
        mg.add(new THREE.OctahedronGeometry(1, 0), cm, new THREE.Matrix4().compose(new THREE.Vector3(px, Y(px, pz) + hh * 0.4, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5)), new THREE.Vector3(1 + hh * 0.12, hh, 1 + hh * 0.12)))
        cols.push({ x: px, z: pz, r: 1 + hh * 0.08 })
      }
      // 땅의 균열: 가운데서 뻗어 나가는 빛나는 금
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + r() * 0.4
        for (let k = 0; k < 4; k++) { const d = 2 + k * 3.2, px = x + Math.cos(a + k * 0.15) * d, pz = z + Math.sin(a + k * 0.15) * d; box(px, Y(px, pz) + 0.02, pz, 0.35 - k * 0.06, 0.06, 3.4, ice ? MAT.rune : CRACK_MAT, -(a + k * 0.15) + Math.PI / 2) }
      }
      mg.add(new THREE.TorusGeometry(1, 0.05, 6, 48).rotateX(Math.PI / 2), ice ? MAT.rune : CRACK_MAT, MM(x, gy + 0.08, z, 0, 15, 1, 15))
      // 부서진 옛 돌기둥
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, px = x + Math.cos(a) * 20, pz = z + Math.sin(a) * 20, hh = 2 + r() * 4; box(px, Y(px, pz) - 0.4, pz, 1.4, hh, 1.4, stone, a); cols.push({ x: px, z: pz, r: 1 }) }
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
  // 이야기 속 균열(서리 균열, 모래 속 균열)은 이야기가 직접 괴물을 불러내요
  const sp = l.kind === 'rift' ? [] : [ctx.spawn(boss, x - 6, z + 8, lv), ctx.spawn(boss === 'colossus' || boss === 'guardian' ? 'mutant' : boss, x + 8, z - 6, lv - 2)]
  return {
    group: g, cols, boxes, spots: { waystone: new THREE.Vector3(x, gy, z), folk: [], chest: new THREE.Vector3(cx, Y(cx, cz), cz) },
    dispose() { houses.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() }); extra.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose() }); for (const s of sp) ctx.unspawn(s) },
  }
}
export { CTOWNS }
