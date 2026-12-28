import { windy, glowGlass, stony } from '../engine/atmos'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { getSync } from '../engine/assets'

// ───── 에셋 조각 꺼내기 ─────
const parts = new Map<string, Map<string, THREE.Object3D>>()
export function src(file: 'village.glb' | 'nature.glb' | 'harbor.glb', name: string): THREE.Object3D {
  let m = parts.get(file)
  if (!m) {
    m = new Map()
    for (const c of getSync(file).scene.children) m.set(c.name, c)
    parts.set(file, m)
  }
  const o = m.get(name)
  if (!o) throw new Error(`없는 조각: ${file} / ${name}`)
  o.updateMatrixWorld(true)
  return o
}

// 조각 안의 메시들 (조각 기준 변환 포함)
interface Sub { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4 }
const subCache = new Map<THREE.Object3D, Sub[]>()
function subs(o: THREE.Object3D): Sub[] {
  let s = subCache.get(o)
  if (s) return s
  s = []
  const inv = new THREE.Matrix4().copy(o.matrixWorld).invert()
  o.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    if (mats.length === 1) s!.push({ geo: m.geometry, mat: fixMat(mats[0]), local })
    else for (const g of m.geometry.groups) {
      const part = m.geometry.clone()
      part.clearGroups()
      part.setIndex(Array.from((m.geometry.index!.array as Uint32Array).slice(g.start, g.start + g.count)))
      s!.push({ geo: part, mat: fixMat(mats[g.materialIndex ?? 0]), local })
    }
  })
  subCache.set(o, s)
  return s
}

// 잎이나 풀처럼 구멍 뚫린 재질은 알파 테스트로 그려요
function fixMat(m: THREE.Material) {
  const sm = m as THREE.MeshStandardMaterial
  if (sm.userData.fixed) return m
  sm.userData.fixed = true
  if (/Leaves|Grass|Flowers|Vine|Leaf|Fern|Clover|Plant|Wheat/i.test(sm.name)) {
    sm.alphaTest = 0.45
    sm.transparent = false
    sm.side = THREE.DoubleSide
    windy(sm, /Leaves|Leaf/i.test(sm.name) ? 0.18 : 1)
  }
  // 원래 새파란 잎(TallThick)과 새빨간 잎(TwistedTree)은 자연스러운 초록으로 바꿔요
  const recolor = /Leaves_TallThick/.test(sm.name) ? 'hue-rotate(-118deg) saturate(0.75) brightness(1.05)' : /Leaves_TwistedTree/.test(sm.name) ? 'hue-rotate(118deg) saturate(0.6) brightness(1.25)' : ''
  if (recolor && sm.map?.image) {
    const img = sm.map.image as CanvasImageSource & { width: number; height: number }
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height
    const ctx = cv.getContext('2d')!
    ctx.filter = recolor; ctx.drawImage(img, 0, 0)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = sm.map.colorSpace; t.flipY = sm.map.flipY; t.wrapS = sm.map.wrapS; t.wrapT = sm.map.wrapT; t.anisotropy = sm.map.anisotropy
    sm.map = t; sm.needsUpdate = true
  }
  if (/WindowGlass/i.test(sm.name)) glowGlass(sm)
  if (/Rock|Stone|Cliff|Boulder|Pebble/i.test(sm.name) && sm.isMeshStandardMaterial) stony(sm)
  if (sm.roughness !== undefined) sm.roughness = Math.max(0.55, sm.roughness)
  if (sm.metalness !== undefined) sm.metalness = Math.min(0.2, sm.metalness)
  return m
}

// 양자화된 속성(Int16 등)을 Float32로 풀어요 (합치고 변환하려면 필요해요)
const floatCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()
function floatGeo(src: THREE.BufferGeometry) {
  let f = floatCache.get(src)
  if (!f) {
    f = new THREE.BufferGeometry()
    for (const k of ['position', 'normal', 'uv']) {
      const a = src.getAttribute(k) as THREE.BufferAttribute | undefined
      if (!a) continue
      const out = new Float32Array(a.count * a.itemSize)
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c)
      f.setAttribute(k, new THREE.BufferAttribute(out, a.itemSize))
    }
    if (src.index) f.setIndex(new THREE.BufferAttribute(new Uint32Array(src.index.array), 1))
    floatCache.set(src, f)
  }
  return f.clone()
}

const tintCache = new Map<string, THREE.Material>()
function tinted(m: THREE.Material, c: number) {
  const k = m.uuid + c
  let t = tintCache.get(k)
  if (!t) {
    t = m.clone()
    const sm = t as THREE.MeshStandardMaterial
    if (m.name === 'MI_RoundTiles') {
      // 빨간 기와 그림을 흑백으로 바꾼 뒤 색을 입혀요 (파란 지붕, 초록 지붕…)
      sm.color.set(c)
      sm.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 tc = texture2D( map, vMapUv );
  float lum = dot( tc.rgb, vec3( 0.45, 0.4, 0.15 ) );
  diffuseColor.rgb *= vec3( lum * 2.4 );
#endif`)
      }
      sm.customProgramCacheKey = () => 'graytile'
    } else sm.color.multiply(new THREE.Color(c))
    tintCache.set(k, t)
  }
  return t
}

// ───── 정적 묶음: 같은 재질끼리 합쳐서 그리기 호출을 줄여요 ─────
export class Batcher {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private tmp = new THREE.Matrix4()

  /** tint: 재질 이름(MI_Plaster 등) → 곱할 색. 같은 색끼리 묶여서 집마다 색이 달라져요 */
  add(file: 'village.glb' | 'nature.glb' | 'harbor.glb', name: string, m: THREE.Matrix4, tint?: Record<string, number>) {
    for (const s0 of subs(src(file, name))) {
      const t = tint?.[s0.mat.name]
      const s = t === undefined ? s0 : { ...s0, mat: tinted(s0.mat, t) }
      const g = floatGeo(s.geo)
      g.applyMatrix4(this.tmp.multiplyMatrices(m, s.local))
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
      if (!g.attributes.uv || !g.attributes.normal) continue
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()])
      let list = this.buckets.get(s.mat)
      if (!list) this.buckets.set(s.mat, (list = []))
      list.push(g)
    }
  }

  build(shadows = true): THREE.Group {
    const out = new THREE.Group()
    for (const [mat, list] of this.buckets) {
      const geo = mergeGeometries(list, false)
      if (!geo) continue
      geo.computeBoundingSphere()
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = shadows
      mesh.receiveShadow = true
      out.add(mesh)
    }
    this.buckets.clear()
    return out
  }
}

// ───── 멀리 있는 나무: 그림 한 장을 십자로 세운 판 ─────
let capR: THREE.WebGLRenderer | null = null
export function setCaptureRenderer(r: THREE.WebGLRenderer) { capR = r }
const impCache = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material } | null>()
function impostor(name: string) {
  if (impCache.has(name)) return impCache.get(name)!
  if (!capR) { impCache.set(name, null); return null }
  const o = src('nature.glb', name).clone(true)
  o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1)
  o.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(o)
  const size = box.getSize(new THREE.Vector3())
  const w = Math.max(size.x, size.z), h = size.y
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6a7a50, 2.2))
  const sun = new THREE.DirectionalLight(0xffffff, 1.6)
  sun.position.set(0.4, 1, 1)
  scene.add(sun, o)
  const cx = (box.min.x + box.max.x) / 2
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, box.max.y, box.min.y, -50, 50)
  cam.position.set(cx, 0, 20)
  const res = 256
  const rt = new THREE.WebGLRenderTarget(res, Math.round(res * Math.min(2, h / w)), { samples: 0 })
  const prevT = capR.getRenderTarget(), prevC = capR.getClearColor(new THREE.Color()), prevA = capR.getClearAlpha()
  const prevTone = capR.toneMapping
  capR.toneMapping = THREE.NoToneMapping
  capR.setRenderTarget(rt)
  capR.setClearColor(0x000000, 0)
  capR.clear()
  capR.render(scene, cam)
  capR.setRenderTarget(prevT)
  capR.setClearColor(prevC, prevA)
  capR.toneMapping = prevTone
  rt.texture.generateMipmaps = true
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter
  // 십자 판 두 장
  const g1 = new THREE.PlaneGeometry(w, h)
  g1.translate(cx, (box.min.y + box.max.y) / 2, 0)
  const g2 = g1.clone().rotateY(Math.PI / 2)
  const geo = mergeGeometries([g1, g2])!
  const nrm = geo.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0)
  const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.4, side: THREE.DoubleSide })
  const r = { geo, mat }
  impCache.set(name, r)
  return r
}

// ───── 인스턴스 배치: 나무, 풀처럼 같은 모양을 아주 많이 ─────
// 땅을 칸으로 나눠 칸마다 따로 그려서, 멀거나 화면 밖인 칸은 통째로 건너뛰어요
// near: 이 거리 안에서만 진짜 모양을 그리고, 그 밖은 판 그림으로 그려요 (0이면 항상 진짜 모양)
export interface Chunk { obj: THREE.Group; low: THREE.Group | null; x: number; z: number; far: number; near: number }
export class Scatter {
  private items = new Map<string, { name: string; far: number; near: number; mats: THREE.Matrix4[]; cx: number; cz: number }>()
  constructor(private file: 'village.glb' | 'nature.glb', private cell = 48) {}
  add(name: string, m: THREE.Matrix4, far = 400, near = 0) {
    const x = m.elements[12], z = m.elements[14]
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell)
    const key = `${name}|${cx}|${cz}|${far}|${near}`
    let l = this.items.get(key)
    if (!l) this.items.set(key, (l = { name, far, near, mats: [], cx, cz }))
    l.mats.push(m.clone())
  }
  build(chunks: Chunk[], shadows: (name: string) => boolean = () => true): THREE.Group {
    const out = new THREE.Group()
    const tmp = new THREE.Matrix4()
    const groups = new Map<string, Chunk>()
    for (const it of this.items.values()) {
      const gk = `${it.cx}|${it.cz}|${it.far}|${it.near}`
      let ch = groups.get(gk)
      if (!ch) {
        ch = { obj: new THREE.Group(), low: it.near ? new THREE.Group() : null, x: (it.cx + 0.5) * this.cell, z: (it.cz + 0.5) * this.cell, far: it.far, near: it.near }
        groups.set(gk, ch)
        chunks.push(ch)
        out.add(ch.obj)
        if (ch.low) out.add(ch.low)
      }
      for (const s of subs(src(this.file, it.name))) {
        const im = new THREE.InstancedMesh(s.geo, s.mat, it.mats.length)
        it.mats.forEach((m, i) => im.setMatrixAt(i, tmp.multiplyMatrices(m, s.local)))
        im.castShadow = shadows(it.name)
        im.receiveShadow = true
        im.computeBoundingSphere()
        ch.obj.add(im)
      }
      if (ch.low) {
        const imp = impostor(it.name)
        if (imp) {
          const im = new THREE.InstancedMesh(imp.geo, imp.mat, it.mats.length)
          it.mats.forEach((m, i) => im.setMatrixAt(i, m))
          im.computeBoundingSphere()
          ch.low.add(im)
        }
      }
    }
    return out
  }
}

// ───── 충돌 상자 ─────
export interface Box { x: number; z: number; hw: number; hd: number; rot: number }

// ───── 모듈식 집 짓기 ─────
const H = 3.12
const ROOFS: Record<number, number[]> = { 4: [4, 6, 8], 6: [4, 6, 8, 10, 12, 14], 8: [8, 10, 12, 14] }
export interface HouseOpts { w: 4 | 6 | 8; l: number; floors: 1 | 2 | 3; brick?: boolean; seed?: number; chimney?: boolean
  /** 동네마다 다른 색: 칸마다 고를 색 목록 */
  palette?: { plaster?: number[]; roof?: number[]; trim?: number[] } }

export function houseSizes(w: 4 | 6 | 8) { return ROOFS[w] }

const PLASTERS = [0xffffff, 0xfff1d6, 0xffe2c4, 0xe8eef8, 0xf4e0e0, 0xe6f0dc, 0xfae8b8]
const ROOF_TINTS = [0xc0503a, 0xa8402e, 0x4a5f86, 0x5a5a66, 0x4e7a52, 0x8a5a3a, 0x3c4e7a, 0xb06a3a]
const TRIMS = [0xffffff, 0xc8b090, 0x8a7060]
/** 집 안쪽 어두운 실내 상자 (창문 틈으로 빈 하늘이 보이지 않게) */
export const INTERIORS: THREE.Matrix4[] = []
/** 집 창문 안쪽 유리판 자리 (밤에 불이 켜져요) */
export const WINDOW_PANES: THREE.Matrix4[] = []

export function buildHouse(b: Batcher, base: THREE.Matrix4, o: HouseOpts): Box {
  let seed = o.seed ?? 1
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  rand(); rand()
  // 집마다 벽 색과 지붕 색, 문과 창 모양이 달라요
  const pl = o.palette?.plaster ?? PLASTERS, rf = o.palette?.roof ?? ROOF_TINTS, tr = o.palette?.trim ?? TRIMS
  const tint = { MI_Plaster: pl[(rand() * pl.length) | 0], MI_RoundTiles: rf[(rand() * rf.length) | 0], MI_WoodTrim: tr[(rand() * tr.length) | 0] }
  const flat = rand() < 0.4
  const put = (name: string, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)
    b.add('village.glb', name, new THREE.Matrix4().multiplyMatrices(base, m), tint)
  }
  // 지붕 조각이 있는 길이로 맞춰요 (없는 길이면 지붕이 빠져서 위에서 집 안이 보여요)
  const L = ROOFS[o.w].reduce((best, v) => (Math.abs(v - o.l) < Math.abs(best - o.l) ? v : best), ROOFS[o.w][0])
  INTERIORS.push(new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().compose(new THREE.Vector3(0, o.floors * H / 2, 0), new THREE.Quaternion(), new THREE.Vector3(o.w - 0.5, o.floors * H - 0.05, L - 0.5))))
  const pane = (x: number, y: number, z: number, ry: number, w: number) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(w, 2.0, 1))
    WINDOW_PANES.push(new THREE.Matrix4().multiplyMatrices(base, m))
  }
  const W = o.w
  const lower = o.brick ? 'UnevenBrick' : 'Plaster'
  // 벽 한 면: 가운데 정렬된 2m 조각들
  const side = (len: number, place: (c: number, idx: number, n: number) => void) => {
    const n = len / 2
    for (let i = 0; i < n; i++) place(-len / 2 + 1 + i * 2, i, n)
  }
  for (let f = 0; f < o.floors; f++) {
    const y = f * H
    const mat = f === 0 ? lower : 'Plaster'
    const wall = (kind: 'door' | 'win' | 'plain' | 'grid') => {
      if (kind === 'door') return `Wall_${mat}_Door_${flat ? 'Flat' : 'Round'}`
      if (kind === 'win') return mat === 'UnevenBrick' ? (flat ? 'Wall_UnevenBrick_Window_Wide_Flat' : 'Wall_UnevenBrick_Window_Wide_Round') : flat ? 'Wall_Plaster_Window_Wide_Flat' : (rand() < 0.5 ? 'Wall_Plaster_Window_Wide_Round' : 'Wall_Plaster_Window_Thin_Round')
      if (kind === 'grid' && mat === 'Plaster') return 'Wall_Plaster_WoodGrid'
      return `Wall_${mat}_Straight`
    }
    const deco = (name: string, x: number, z: number, ry: number) => {
      // 벽 조각에 맞는 창문이나 문 끼우기
      const nx = Math.sin(ry), nz = Math.cos(ry)
      const sh = flat ? 'Flat' : 'Round'
      if (name.includes('Door')) put(flat ? 'Door_1_Flat' : 'Door_1_Round', x - Math.cos(ry) * 0.53 - nx * 0.1, y, z + Math.sin(ry) * 0.53 - nz * 0.1, ry)
      else if (name.includes('Window_Wide')) {
        pane(x - nx * 0.2, y + 1.6, z - nz * 0.2, ry, 1.7)
        put(`Window_Wide_${sh}1`, x - nx * 0.11, y, z - nz * 0.11, ry)
        if (f > 0 && !flat && rand() < 0.45) put('WindowShutters_Wide_Round_Open', x, y + 1.0, z, ry)
      } else if (name.includes('Window_Thin')) {
        pane(x - nx * 0.2, y + 1.6, z - nz * 0.2, ry, 1.0); put('Window_Thin_Round1', x - nx * 0.11, y, z - nz * 0.11, ry)
      }
    }
    const doorAt = f === 0 ? Math.floor((W / 2 - 1) / 2) : -1
    // 앞(+z), 뒤(-z)
    side(W, (c, i) => {
      const k = i === doorAt ? 'door' : (rand() < 0.6 ? 'win' : (rand() < 0.5 ? 'grid' : 'plain'))
      const n = wall(k)
      put(n, c, y, L / 2, 0); deco(n, c, L / 2, 0)
      const n2 = wall(rand() < 0.5 ? 'win' : 'plain')
      put(n2, -c, y, -L / 2, Math.PI); deco(n2, -c, -L / 2, Math.PI)
      if (f > 0) { put('Wall_BottomCover', c, y, L / 2, 0); put('Wall_BottomCover', -c, y, -L / 2, Math.PI) }
    })
    // 오른쪽(+x), 왼쪽(-x)
    side(L, (c) => {
      const n = wall(rand() < 0.45 ? 'win' : (rand() < 0.5 ? 'grid' : 'plain'))
      put(n, W / 2, y, -c, Math.PI / 2); deco(n, W / 2, -c, Math.PI / 2)
      const n2 = wall(rand() < 0.45 ? 'win' : 'plain')
      put(n2, -W / 2, y, c, -Math.PI / 2); deco(n2, -W / 2, c, -Math.PI / 2)
      if (f > 0) { put('Wall_BottomCover', W / 2, y, -c, Math.PI / 2); put('Wall_BottomCover', -W / 2, y, c, -Math.PI / 2) }
    })
    const corner = f === 0 && o.brick ? 'Corner_ExteriorWide_Brick' : 'Corner_ExteriorWide_Wood'
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(corner, sx * (W / 2 - 0.05), y, sz * (L / 2 - 0.05))
    // 2층 앞 발코니
    if (f === 1 && W >= 6 && rand() < 0.4) side(W, (c, i, n) => { if (i > 0 && i < n - 1 || n <= 3) put(rand() < 0.5 ? 'Balcony_Simple_Straight' : 'Balcony_Cross_Straight', c, y, L / 2, 0) })
  }
  const top = o.floors * H
  put(`Roof_RoundTiles_${W}x${L}`, 0, top, 0)
  put(`Roof_Front_Brick${W}`, 0, top, L / 2 - 0.12, 0)
  put(`Roof_Front_Brick${W}`, 0, top, -L / 2 + 0.12, Math.PI)
  if (o.chimney) put(rand() < 0.5 ? 'Prop_Chimney' : 'Prop_Chimney2', W / 4, top + 1.5, -L / 4)
  return { x: 0, z: 0, hw: W / 2 + 0.3, hd: L / 2 + 0.3, rot: 0 }
}

// 성문 옆 네모난 탑 (돌 벽 여러 층 + 뾰족 지붕)
export function buildTower(b: Batcher, base: THREE.Matrix4, floors = 3, tint?: Record<string, number>) {
  const put = (name: string, x: number, y: number, z: number, ry = 0) => {
    b.add('village.glb', name, new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)), tint)
  }
  for (let f = 0; f < floors; f++) {
    const y = f * H
    for (const c of [-1, 1]) {
      const win = f === floors - 1 ? 'Wall_UnevenBrick_Window_Thin_Round' : 'Wall_UnevenBrick_Straight'
      put(c < 0 ? win : 'Wall_UnevenBrick_Straight', c, y, 2, 0)
      put('Wall_UnevenBrick_Straight', -c, y, -2, Math.PI)
      put(c < 0 ? 'Wall_UnevenBrick_Straight' : win, 2, y, -c, Math.PI / 2)
      put(win, -2, y, c, -Math.PI / 2)
    }
    if (f > 0) for (const [x, z, r] of [[0, 2, 0], [0, -2, Math.PI], [2, 0, Math.PI / 2], [-2, 0, -Math.PI / 2]] as const) for (const c of [-1, 1]) put('Wall_BottomCover', r === 0 || r === Math.PI ? c : x, y, r === 0 || r === Math.PI ? z : c, r)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('Corner_ExteriorWide_Wood', sx * 1.95, y, sz * 1.95)
  }
  put('Roof_Tower_RoundTiles', 0, floors * H, 0)
}
