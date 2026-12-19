import { makeTent, makeCommandTent, makeCampfire } from './props'
// 동쪽 제국: 국경 관문, 국경 도시 청하성, 흑풍채 산채, 청운자의 정자
// 붉은 기둥과 끝이 들린 검은 기와지붕을 코드로 지어요
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Batcher, type Box } from './kit'
import { coastZ, heightAt, PLACES } from './terrain'
import { watery } from '../engine/atmos'
import { signBoard } from './city'

export interface EastHost {
  group: THREE.Group
  colliders: { x: number; z: number; r: number }[]
  boxes: Box[]
  tileMat(name: string, tint: number, repeat: number): THREE.MeshStandardMaterial
}
export interface EastOut { doors: THREE.Object3D[]; doorCols: { x: number; z: number; r: number }[]; lanterns: THREE.MeshStandardMaterial; tick(dt: number, t: number): void }

// 같은 재질끼리 한 덩어리로 합쳐서 그려요 (그리기 횟수를 줄여요)
export class Merger {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>()
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2))
    g.applyMatrix4(m)
    let l = this.parts.get(mat)
    if (!l) this.parts.set(mat, (l = []))
    l.push(g)
  }
  build() {
    const out = new THREE.Group()
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list)
      if (!geo) continue
      const mesh = new THREE.Mesh(geo, mat)
      mesh.castShadow = true; mesh.receiveShadow = true
      out.add(mesh)
    }
    return out
  }
}

export const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz))
export const BOX = new THREE.BoxGeometry(1, 1, 1)
export const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)

/** 끝이 들린 팔작지붕 (가운데 오목하게 휘어요) */
export function roofGeo(w: number, d: number, h: number) {
  const g = new THREE.PlaneGeometry(1, 1, 18, 18)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getZ(i) * 2
    const au = Math.abs(u), av = Math.abs(v)
    // 긴 쪽에는 용마루가 생기게
    const ridge = w > d ? Math.max(0, au - (1 - d / w)) / (d / w) : au
    const m = Math.max(w > d ? ridge : au, w > d ? av : Math.max(0, av - (1 - w / d)) / (w / d))
    let y = h * Math.pow(1 - Math.min(1, m), 1.7)
    y += h * 0.34 * Math.pow(Math.min(au, av), 7) // 모서리 끝이 하늘로
    p.setXYZ(i, u * w / 2, y, v * d / 2)
  }
  g.computeVertexNormals()
  return g
}

export function buildEast(h: EastHost): EastOut {
  const g = new THREE.Group()
  h.group.add(g)
  const mg = new Merger()
  const red = new THREE.MeshStandardMaterial({ color: 0x9a2a22, roughness: 0.7 })
  const cream = new THREE.MeshStandardMaterial({ color: 0xe6d8bc, roughness: 0.9 })
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.85 })
  const roofM = new THREE.MeshStandardMaterial({ color: 0x2c363a, roughness: 0.75, side: THREE.DoubleSide })
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a840, roughness: 0.4, metalness: 0.4 })
  const stone = h.tileMat('Floor_UnevenBrick', 0x9a948a, 0.25)
  const wallM = h.tileMat('Floor_UnevenBrick', 0x7a7470, 0.4)
  const paveM = h.tileMat('Floor_UnevenBrick', 0xa8a294, 6)
  const lanternM = new THREE.MeshStandardMaterial({ color: 0xff6040, emissive: 0xff3a1a, emissiveIntensity: 0.4, roughness: 0.6 })
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material, ry = 0) => mg.add(BOX, mat, M(x, y + sy / 2, z, ry, sx, sy, sz))
  const col = (x: number, y: number, z: number, r: number, hh: number, mat: THREE.Material) => mg.add(CYL, mat, M(x, y + hh / 2, z, 0, r * 2, hh, r * 2))
  const rot = (cx: number, cz: number, ry: number, dx: number, dz: number) => [cx + dx * Math.cos(ry) + dz * Math.sin(ry), cz - dx * Math.sin(ry) + dz * Math.cos(ry)] as const
  const roofs = new Map<string, THREE.BufferGeometry>()
  const roof = (x: number, y: number, z: number, ry: number, w: number, d: number, hh: number) => {
    const k = `${w.toFixed(1)}|${d.toFixed(1)}|${hh.toFixed(1)}`
    let geo = roofs.get(k)
    if (!geo) roofs.set(k, (geo = roofGeo(w, d, hh)))
    mg.add(geo, roofM, M(x, y, z, ry))
    // 용마루 금빛 장식
    box(x, y + hh - 0.05, z, Math.max(0.3, Math.abs(w - d) + 0.4), 0.22, 0.3, gold, ry + (w > d ? 0 : Math.PI / 2))
  }
  const lantern = (x: number, y: number, z: number) => { mg.add(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 10), lanternM, M(x, y, z, 0, 1, 1, 1)); box(x, y + 0.23, z, 0.3, 0.04, 0.3, wood); box(x, y - 0.23, z, 0.3, 0.04, 0.3, wood); box(x, y + 0.4, z, 0.06, 0.3, 0.06, wood) }

  /** 기와집 한 채: 돌 받침, 붉은 기둥, 흰 벽, 휜 지붕 (층마다 줄어요) */
  const pav = (cx: number, cz: number, ry: number, w: number, d: number, floors = 1, open = false, collide = true) => {
    const gy = heightAt(cx, cz)
    box(cx, gy - 0.4, cz, w + 1.2, 1.0, d + 1.2, stone, ry)
    let y = gy + 0.6
    for (let f = 0; f < floors; f++) {
      const k = 1 - f * 0.18, fw = w * k, fd = d * k, fh = f === 0 ? 3.4 : 2.6
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * fw / 2, sz * fd / 2); col(px, y, pz, 0.24, fh, red) }
      for (let i = 1; i < Math.round(fw / 3); i++) for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, -fw / 2 + (i * fw) / Math.round(fw / 3), sz * fd / 2); col(px, y, pz, 0.2, fh, red) }
      if (!open) {
        box(cx, y, cz, fw - 0.3, fh - 0.5, fd - 0.3, cream, ry)
        // 문살 무늬 띠
        for (const sz of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, 0, sz * (fd / 2 - 0.12)); box(px, y + fh * 0.35, pz, fw * 0.8, fh * 0.35, 0.08, wood, ry) }
      }
      box(cx, y + fh - 0.3, cz, fw + 0.3, 0.35, fd + 0.3, red, ry)
      roof(cx, y + fh, cz, ry, fw + 2.4, fd + 2.4, f === floors - 1 ? 2.2 : 1.1)
      for (const sx of [-1, 1]) { const [px, pz] = rot(cx, cz, ry, sx * (fw / 2 - 0.3), fd / 2 + 0.9); lantern(px, y + fh - 0.9, pz) }
      y += fh + (f === floors - 1 ? 0 : 0.9)
    }
    if (collide) h.boxes.push({ x: cx, z: cz, hw: (w + 1.2) / 2, hd: (d + 1.2) / 2, rot: ry })
  }

  // ── 국경 관문: 성벽과 이층 문루, 닫힌 문 ──
  const doors: THREE.Object3D[] = []
  const doorCols: EastOut['doorCols'] = []
  {
    const { x: gx, y: gz } = PLACES.egate
    const gy = heightAt(gx, gz)
    for (const s of [-1, 1]) {
      // 성벽은 남쪽 바닷물 속까지, 북쪽은 산맥 바위까지 끊김 없이 이어져요
      for (let k = 0; k < 60; k++) {
        const z0 = gz + s * (7 + k * 10 + 5)
        if (s > 0 && z0 > coastZ(gx) + 14) break
        if (s < 0 && z0 < -345) break
        const y0 = heightAt(gx, z0)
        box(gx, Math.min(y0, gy + 30) - 3, z0, 3, 11, 10.2, wallM)
        for (let c = -2; c <= 2; c++) box(gx, y0 + 7, z0 + c * 2, 3.2, 0.9, 1, wallM)
        if (k % 5 === 4) { box(gx, y0 - 2, z0, 5, 13, 5, wallM); pav(gx, z0, 0, 4, 4, 1, true, false) }
        h.boxes.push({ x: gx, z: z0, hw: 1.6, hd: 5.2, rot: 0 })
      }
      box(gx, gy - 0.5, gz + s * 5.5, 5, 9, 3, wallM)
      h.boxes.push({ x: gx, z: gz + s * 5.5, hw: 2.6, hd: 1.6, rot: 0 })
    }
    box(gx, gy + 7.5, gz, 5, 1.6, 14, wallM)
    pav(gx, gz, Math.PI / 2, 12, 5, 1, true, false)
    // 문루를 성벽 위로 올리기 위해 한 번 더 (위층)
    const top = new THREE.Group()
    g.add(top)
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 4), new THREE.MeshStandardMaterial({ color: 0x5a1a14, roughness: 0.8 }))
      d.position.set(gx, gy + 3.5, gz + s * 2); d.castShadow = true
      const stud = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 3.4), gold); stud.position.set(0, 1.2, 0); d.add(stud)
      const stud2 = stud.clone(); stud2.position.y = -1.2; d.add(stud2)
      g.add(d); doors.push(d)
      doorCols.push({ x: gx, z: gz + s * 1.6, r: 2 })
    }
    const sign = signBoard('동쪽 제국 관문', '여기부터 제국 땅', 3)
    sign.position.set(gx - 4, gy + 6.6, gz); sign.rotation.y = -Math.PI / 2; g.add(sign)
    for (const s of [-1, 1]) lantern(gx - 2, gy + 5.4, gz + s * 4.2)
  }

  // ── 청하성 ──
  {
    const { x: cx, y: cz } = PLACES.cheongha
    const gy = heightAt(cx, cz)
    const HX = 54, HZ = 44
    // 성벽 (서문, 동문 자리는 비워요)
    const wall = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
      box(mx, gy - 1, mz, 2.6, 9, len, wallM, ry)
      const n = Math.floor(len / 2.2)
      for (let i = 0; i < n; i += 2) { const t = (i + 0.5) / n - 0.5; box(mx + Math.sin(ry) * t * len, gy + 8, mz + Math.cos(ry) * t * len, 2.8, 1, 1.1, wallM, ry) }
      h.boxes.push({ x: mx, z: mz, hw: 1.4, hd: len / 2, rot: ry })
    }
    wall(cx - HX, cz - HZ, cx + HX, cz - HZ)
    wall(cx - HX, cz + HZ, cx + HX, cz + HZ)
    wall(cx - HX, cz - HZ, cx - HX, cz - 7); wall(cx - HX, cz + 7, cx - HX, cz + HZ)
    wall(cx + HX, cz - HZ, cx + HX, cz - 7); wall(cx + HX, cz + 7, cx + HX, cz + HZ)
    for (const sx of [-1, 1]) {
      // 문루
      box(cx + sx * HX, gy + 7, cz, 4, 1.4, 15, wallM)
      for (const s of [-1, 1]) { box(cx + sx * HX, gy - 1, cz + s * 6.5, 4, 9, 3, wallM); h.boxes.push({ x: cx + sx * HX, z: cz + s * 6.5, hw: 2, hd: 1.6, rot: 0 }) }
      pav(cx + sx * HX, cz, Math.PI / 2, 13, 5, 1, true, false)
      for (const sx2 of [-1, 1]) for (const sz2 of [-1, 1]) { box(cx + sx2 * HX, gy - 1, cz + sz2 * HZ, 5, 11, 5, wallM); pav(cx + sx2 * HX, cz + sz2 * HZ, 0, 4, 4, 1, true, false) }
    }
    const sign = signBoard('청하성', '동쪽 제국의 국경 도시', 3)
    sign.position.set(cx - HX - 2.4, gy + 6.6, cz); sign.rotation.y = -Math.PI / 2; g.add(sign)
    // 바닥: 큰길과 광장
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, 9), paveM); pave.rotation.x = -Math.PI / 2; pave.position.set(cx, gy + 0.04, cz); pave.receiveShadow = true; g.add(pave)
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(15, 40), paveM); plaza.rotation.x = -Math.PI / 2; plaza.position.set(cx, gy + 0.05, cz); plaza.receiveShadow = true; g.add(plaza)
    const north = new THREE.Mesh(new THREE.PlaneGeometry(8, 30), paveM); north.rotation.x = -Math.PI / 2; north.position.set(cx, gy + 0.045, cz - 28); g.add(north)
    // 광장 가운데 큰 향로
    col(cx, gy, cz, 1.4, 0.8, stone); col(cx, gy + 0.8, cz, 1.1, 1.2, new THREE.MeshStandardMaterial({ color: 0x4a5a50, roughness: 0.5, metalness: 0.5 }))
    h.colliders.push({ x: cx, z: cz, r: 1.8 })
    // 북쪽 끝: 오층탑
    {
      const px = cx, pz = cz - 33
      let y = heightAt(px, pz)
      box(px, y - 0.4, pz, 9, 1.2, 9, stone)
      y += 0.8
      for (let f = 0; f < 5; f++) {
        const w = 6.5 - f * 0.9, fh = f === 0 ? 3.6 : 2.4
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) col(px + sx * w / 2, y, pz + sz * w / 2, 0.22, fh, red)
        box(px, y, pz, w - 0.4, fh - 0.4, w - 0.4, cream)
        roof(px, y + fh, pz, 0, w + 2.4, w + 2.4, 1.3)
        for (const s of [-1, 1]) lantern(px + s * (w / 2 + 1), y + fh - 0.5, pz + w / 2 + 1)
        y += fh + 0.7
      }
      col(px, y, pz, 0.12, 3, gold)
      for (let k = 0; k < 4; k++) mg.add(new THREE.TorusGeometry(0.4 - k * 0.06, 0.06, 6, 14), gold, M(px, y + 0.6 + k * 0.6, pz).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)))
      h.boxes.push({ x: px, z: pz, hw: 4.6, hd: 4.6, rot: 0 })
    }
    // 관아 (북서쪽, 담장 안 마당)
    pav(cx - 24, cz - 30, 0, 14, 8, 1)
    for (const s of [-1, 1]) col(cx - 24 + s * 4, gy, cz - 22, 0.3, 3, red)
    const gate = signBoard('청하 관아', '', 2.4); gate.position.set(cx - 24, gy + 3.4, cz - 21.5); g.add(gate)
    // 객잔 (남동쪽, 이층)
    pav(cx + 24, cz + 22, Math.PI, 14, 9, 2)
    const inn = signBoard('운래 객잔', '雲來客棧', 2.6); inn.position.set(cx + 24, gy + 4.2, cz + 16.6); inn.rotation.y = 0; g.add(inn)
    // 거리의 집들
    for (const [dx, dz, ry, w, d, f] of [
      [-42, -18, 0, 8, 6, 1], [-30, -16, 0, 7, 6, 1], [-8, -20, 0, 8, 6, 2], [22, -18, 0, 8, 6, 1], [36, -20, 0, 9, 7, 2],
      [-42, 18, Math.PI, 8, 6, 1], [-30, 18, Math.PI, 8, 6, 2], [-12, 20, Math.PI, 7, 6, 1], [6, 22, Math.PI, 8, 6, 1], [44, 18, Math.PI, 7, 6, 1],
      [-44, -34, 0, 8, 6, 1], [44, -34, 0, 8, 6, 1], [-42, 34, Math.PI, 9, 6, 1], [-22, 34, Math.PI, 8, 6, 1], [0, 34, Math.PI, 8, 6, 1],
    ] as const) pav(cx + dx, cz + dz, ry, w, d, f as 1 | 2)
    // 노점 (천막과 홍등)
    const awnM = [new THREE.MeshStandardMaterial({ color: 0xb8402a, roughness: 0.9, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0xd8c080, roughness: 0.9, side: THREE.DoubleSide })]
    for (let k = 0; k < 10; k++) {
      const x = cx - 46 + k * 9 + (k > 4 ? 12 : 0), z = cz + (k % 2 ? 7.5 : -7.5)
      if (Math.abs(x - cx) < 16) continue
      box(x, gy, z, 3.2, 0.9, 1.4, wood)
      for (const s of [-1, 1]) for (const t of [-1, 1]) col(x + s * 1.5, gy, z + t * 0.7, 0.05, 2.3, wood)
      mg.add(new THREE.PlaneGeometry(3.6, 2), awnM[k % 2], M(x, gy + 2.4, z, 0).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + (k % 2 ? -0.25 : 0.25))))
      lantern(x + 1.7, gy + 2.1, z)
      h.colliders.push({ x, z, r: 1.4 })
    }
    // 홍등 줄 (큰길 위)
    for (let k = -5; k <= 5; k++) { if (Math.abs(k) < 2) continue; lantern(cx + k * 8, gy + 4.6, cz - 4.6); lantern(cx + k * 8 + 4, gy + 4.6, cz + 4.6) }
    // 연못과 무지개 다리
    {
      const px = cx + 28, pz = cz - 30
      const water = new THREE.Mesh(new THREE.CircleGeometry(8, 36), new THREE.MeshStandardMaterial({ color: 0x3a7a78, roughness: 0.2, transparent: true, opacity: 0.85 }))
      watery(water.material as THREE.MeshStandardMaterial)
      water.rotation.x = -Math.PI / 2; water.position.set(px, gy + 0.1, pz); g.add(water)
      mg.add(new THREE.TorusGeometry(8.3, 0.4, 6, 40), stone, M(px, gy + 0.05, pz).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)))
      mg.add(new THREE.TorusGeometry(4, 0.35, 6, 20, Math.PI), red, M(px, gy - 1.6, pz, Math.PI / 2))
      for (let k = 0; k < 9; k++) h.colliders.push({ x: px + Math.cos((k / 9) * 6.28) * 5, z: pz + Math.sin((k / 9) * 6.28) * 5, r: 3 })
      const lotus = new THREE.MeshStandardMaterial({ color: 0x5a8a3a, roughness: 0.9, side: THREE.DoubleSide })
      for (let k = 0; k < 8; k++) mg.add(new THREE.CircleGeometry(0.7, 10), lotus, M(px + Math.cos(k * 2.1) * 5.2, gy + 0.14, pz + Math.sin(k * 2.1) * 5.2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)))
    }
    // 버드나무 느낌의 나무
    const trees = new Batcher()
    for (const [dx, dz] of [[-36, -6], [-20, 8], [12, -8], [30, 8], [16, -34], [40, -26], [-34, 28], [20, 32], [-10, -34], [48, -8]]) {
      const x = cx + dx, z = cz + dz
      trees.add('nature.glb', (dx + dz) % 3 ? 'Birch_2' : 'TwistedTree_1', new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx), new THREE.Vector3(1.2, 1.2, 1.2)))
      h.colliders.push({ x, z, r: 0.6 })
    }
    g.add(trees.build())
  }

  // ── 청운자의 정자 (청하성 북서쪽 언덕) ──
  {
    const { x, y: z } = PLACES.cpav
    pav(x, z, 0.4, 5, 5, 1, true, false)
    h.colliders.push(...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: x + sx * 2.5, z: z + sz * 2.5, r: 0.4 }))))
    const tbl = heightAt(x, z) + 0.6
    col(x, tbl, z, 0.7, 0.75, stone)
    mg.add(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xd8c8a0 }), M(x, tbl + 0.77, z).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)))
  }

  // ── 흑풍채: 언덕 위 산적 소굴 ──
  {
    const { x, y: z } = PLACES.bandit
    const gy = heightAt(x, z)
    const tentM = new THREE.MeshStandardMaterial({ color: 0x3a2e26, roughness: 1, side: THREE.DoubleSide })
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.28 + 0.3, tx = x + Math.cos(a) * 11, tz = z + Math.sin(a) * 11
      const tn = makeTent({ color: 0x3a2e26, trim: 0x1a1410, w: 3.2, l: 4 }); tn.position.set(tx, heightAt(tx, tz), tz); tn.rotation.y = Math.atan2(x - tx, z - tz); g.add(tn)
      h.colliders.push({ x: tx, z: tz, r: 2.2 })
    }
    // 두목 천막 (크게)
    { const ct = makeCommandTent({ color: 0x3a2e26, trim: 0x8a1a14, flag: 0x141414, r: 4 }); ct.position.set(x, gy, z - 4); g.add(ct) }
    h.colliders.push({ x, z: z - 4, r: 3.6 })
    // 목책
    for (let k = 0; k < 44; k++) {
      const a = (k / 44) * 6.28
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI * 0.95), Math.cos(a - Math.PI * 0.95))) < 0.25) continue
      const px = x + Math.cos(a) * 19, pz = z + Math.sin(a) * 19
      mg.add(new THREE.CylinderGeometry(0.22, 0.26, 3, 6), wood, M(px, heightAt(px, pz) + 1.4, pz))
      mg.add(new THREE.ConeGeometry(0.24, 0.6, 6), wood, M(px, heightAt(px, pz) + 3.2, pz))
      h.colliders.push({ x: px, z: pz, r: 0.45 })
    }
    // 검은 깃발
    const flagM = new THREE.MeshStandardMaterial({ color: 0x141414, side: THREE.DoubleSide, roughness: 1 })
    for (const s of [-1, 1]) { col(x - 18, gy, z + s * 4.5, 0.1, 6, wood); mg.add(new THREE.PlaneGeometry(1.8, 1.2), flagM, M(x - 18, gy + 5.2, z + s * 4.5 + 0.9, Math.PI / 2)) }
    // 모닥불
    { const cf = makeCampfire(1.3); cf.position.set(x + 3, heightAt(x + 3, z + 4), z + 4); g.add(cf) }
    h.colliders.push({ x: x + 3, z: z + 4, r: 1 })
  }

  g.add(mg.build())
  return {
    doors, doorCols, lanterns: lanternM,
    tick(_dt, _t) { /* 홍등 밝기는 낮과 밤에 맞춰 world에서 바꿔요 */ },
  }
}
