import { stony } from '../engine/atmos'
// 손으로 짠 소품: 천막, 지휘 천막, 모닥불 (뿔 하나로 때우지 않고 부품을 맞춰 만들어요)
import * as THREE from 'three'

type Tick = (t: number) => void
const ticks: Tick[] = []
// 매 프레임 world.update에서 불러요 (불꽃 흔들림, 불티)
export function tickProps(t: number) { for (const f of ticks) f(t) }

const shade = (o: THREE.Object3D) => { o.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; m.receiveShadow = true } }); return o }

// 천 질감: 바느질 선과 얼룩
const clothTex = new Map<number, THREE.CanvasTexture>()
function cloth(color: number) {
  let t = clothTex.get(color)
  if (t) return t
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d')!
  const col = new THREE.Color(color)
  x.fillStyle = '#' + col.getHexString(); x.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; x.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 6, 1 + Math.random() * 3) }
  x.strokeStyle = 'rgba(0,0,0,0.25)'; x.setLineDash([3, 3]); x.lineWidth = 1
  for (const y of [32, 64, 96]) { x.beginPath(); x.moveTo(0, y); x.lineTo(128, y); x.stroke() }
  x.setLineDash([])
  x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, 118, 128, 10) // 흙 묻은 아랫단
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping
  clothTex.set(color, t)
  return t
}
const clothMat = (color: number) => new THREE.MeshStandardMaterial({ map: cloth(color), roughness: 0.95, side: THREE.DoubleSide })
const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 })
const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb8a078, roughness: 1 })

// 맞배 천막: 두 장의 지붕 천 + 삼각 앞뒤 + 열어 젖힌 문 + 기둥 + 당김줄과 말뚝
export function makeTent(opts: { color?: number; trim?: number; w?: number; l?: number; h?: number; open?: boolean } = {}) {
  const W = opts.w ?? 3.6, L = opts.l ?? 4.4, H = opts.h ?? 2.6
  const g = new THREE.Group()
  const m = clothMat(opts.color ?? 0xd8cdb4)
  const trim = new THREE.MeshStandardMaterial({ color: opts.trim ?? 0x8a3a2a, roughness: 0.9, side: THREE.DoubleSide })
  const slope = Math.hypot(W / 2, H)
  const ang = Math.atan2(H, W / 2)
  for (const s of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(slope + 0.25, L + 0.2, 1, 4), m)
    // 지붕 천은 용마루에서 아래로 기울어요
    const piv = new THREE.Group(); piv.position.set(0, H, 0)
    roof.position.set(s * (slope + 0.25) / 2, 0, 0)
    roof.rotation.x = -Math.PI / 2
    piv.rotation.z = -s * ang
    piv.add(roof); g.add(piv)
    // 아랫단 띠
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, L + 0.02), trim)
    band.position.set(s * (W / 2 - 0.04), 0.2, 0); band.rotation.z = s * (Math.PI / 2 - ang); g.add(band)
  }
  // 앞뒤 삼각 천 (앞쪽은 문을 열어 젖혀요)
  const tri = new THREE.Shape(); tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo(0, H); tri.closePath()
  const back = new THREE.Mesh(new THREE.ShapeGeometry(tri), m); back.position.z = -L / 2; g.add(back)
  if (opts.open !== false) {
    for (const s of [-1, 1]) {
      const half = new THREE.Shape(); half.moveTo(0, 0); half.lineTo(s * W / 2, 0); half.lineTo(0, H); half.closePath()
      const flap = new THREE.Mesh(new THREE.ShapeGeometry(half), m)
      const hinge = new THREE.Group(); hinge.position.set(0, 0, L / 2)
      // 문 천을 옆으로 젖혀 묶어 둬요
      flap.rotation.y = s * 0.9; flap.position.x = s * 0.05
      hinge.add(flap); g.add(hinge)
    }
    // 안쪽 그늘 (안이 텅 빈 하얀 천이 보이지 않게)
    const dark = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: 0x14100c, side: THREE.DoubleSide }))
    dark.position.z = -L / 2 + 0.05; dark.scale.setScalar(0.96); g.add(dark)
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, L * 0.85), new THREE.MeshStandardMaterial({ color: 0x6a2a22, roughness: 1 }))
    rug.rotation.x = -Math.PI / 2; rug.position.y = 0.03; g.add(rug)
    const bed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 2), new THREE.MeshStandardMaterial({ color: 0x7a6a50, roughness: 1 }))
    bed.position.set(-W * 0.22, 0.1, -L * 0.12); g.add(bed)
  } else { const front = new THREE.Mesh(new THREE.ShapeGeometry(tri), m); front.position.z = L / 2; g.add(front) }
  // 기둥과 용마루
  for (const z of [-L / 2 - 0.05, L / 2 + 0.05]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, H + 0.35, 6), woodMat); p.position.set(0, (H + 0.35) / 2, z); g.add(p) }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, L + 0.4, 6), woodMat); ridge.rotation.x = Math.PI / 2; ridge.position.y = H + 0.02; g.add(ridge)
  // 당김줄과 말뚝
  for (const z of [-L / 2 - 0.05, L / 2 + 0.05]) {
    const sz = z + Math.sign(z) * 1.3
    const from = new THREE.Vector3(0, H + 0.3, z), to = new THREE.Vector3(0, 0.05, sz)
    const len = from.distanceTo(to)
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4), ropeMat)
    rope.position.copy(from).add(to).multiplyScalar(0.5)
    rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    g.add(rope)
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.01, 0.35, 5), woodMat); stake.position.set(0, 0.12, sz); g.add(stake)
  }
  for (const s of [-1, 1]) for (const z of [-L / 3, L / 3]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.01, 0.3, 5), woodMat); stake.position.set(s * (W / 2 + 0.25), 0.1, z); g.add(stake)
  }
  return shade(g)
}

// 지휘관 천막: 둥근 벽 + 고깔 지붕 + 물결 장식 + 꼭대기 깃발
export function makeCommandTent(opts: { color?: number; trim?: number; r?: number; flag?: number } = {}) {
  const R = opts.r ?? 3.4
  const g = new THREE.Group()
  const m = clothMat(opts.color ?? 0xe8e0cc)
  const trim = new THREE.MeshStandardMaterial({ color: opts.trim ?? 0x2a5cb0, roughness: 0.9, side: THREE.DoubleSide })
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.2, 20, 1, true, 0.5, Math.PI * 2 - 1.0), m); wall.position.y = 1.1; g.add(wall)
  const inner = new THREE.Mesh(new THREE.CircleGeometry(R * 0.98, 20), new THREE.MeshStandardMaterial({ color: 0x5a2a22, roughness: 1 })); inner.rotation.x = -Math.PI / 2; inner.position.y = 0.03; g.add(inner)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(R * 1.12, 2.4, 20, 1, true), m); roof.position.y = 2.2 + 1.2; g.add(roof)
  // 지붕 끝 물결 장식
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const sc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 8, 0, Math.PI), trim)
    sc.position.set(Math.sin(a) * R * 1.12, 2.2 - 0.02, Math.cos(a) * R * 1.12); sc.rotation.set(Math.PI, a, 0); g.add(sc)
  }
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.005, R * 1.005, 0.3, 20, 1, true, 0.5, Math.PI * 2 - 1.0), trim); band.position.y = 2.05; g.add(band)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 6, 6), woodMat); pole.position.y = 3; g.add(pole)
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8b04a, metalness: 0.8, roughness: 0.3 })); finial.position.y = 6.05; g.add(finial)
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.7, 6, 1), new THREE.MeshStandardMaterial({ color: opts.flag ?? 0x2a5cb0, side: THREE.DoubleSide, roughness: 0.9 }))
  flag.position.set(0.62, 5.55, 0); g.add(flag)
  const base = (flag.geometry.attributes.position.array as Float32Array).slice()
  ticks.push((t) => {
    const p = flag.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { const x = base[i * 3] + 0.6; p.setZ(i, Math.sin(t * 4 - x * 3) * 0.1 * x) }
    p.needsUpdate = true
  })
  // 입구 기둥 두 개와 젖힌 휘장
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), woodMat); p.position.set(Math.sin(s * 0.5) * R, 1.3, Math.cos(s * 0.5) * R); g.add(p)
  }
  return shade(g)
}

// 모닥불: 돌 둘레 + 엇갈린 장작 + 재 + 겹겹의 불꽃 + 떠오르는 불티
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.95 })
const logMat = new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.95 })
const charMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1, emissive: 0x3a1004, emissiveIntensity: 0.6 })
export function makeCampfire(scale = 1, lit = true) {
  const g = new THREE.Group()
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    stony(stoneMat, false)
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + rnd() * 0.08, 0), stoneMat)
    s.position.set(Math.cos(a) * 0.68, 0.1, Math.sin(a) * 0.68); s.scale.y = 0.7; s.rotation.set(rnd() * 3, rnd() * 3, 0); g.add(s)
  }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.55, 14), charMat); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.03; g.add(ash)
  // 장작을 원뿔 모양으로 기대 세워요
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 6), i % 2 ? logMat : charMat)
    log.position.set(Math.cos(a) * 0.22, 0.32, Math.sin(a) * 0.22)
    log.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65)
    g.add(log)
  }
  // 가로로 누운 장작 두 개
  for (const a of [0.4, 2.1]) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6), logMat)
    log.rotation.z = Math.PI / 2; log.rotation.y = a; log.position.y = 0.09; g.add(log)
  }
  if (lit) {
    const add = (color: number, op: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })
    const layers = [
      { m: add(0xff4a10, 0.75), r: 0.34, h: 0.95 },
      { m: add(0xff9a30, 0.85), r: 0.24, h: 0.78 },
      { m: add(0xffe9a0, 0.95), r: 0.12, h: 0.5 },
    ]
    const flames: THREE.Mesh[] = []
    for (let k = 0; k < layers.length; k++) {
      const L = layers[k]
      for (let j = 0; j < (k === 0 ? 3 : 2); j++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(L.r, L.h, 7, 1, true), L.m)
        f.position.set((j - 1) * 0.08 * (k === 0 ? 1 : 0.5), 0.18 + L.h / 2, ((j * 7) % 3 - 1) * 0.06)
        f.userData = { ph: k * 1.7 + j * 2.3, h: L.h, y: f.position.y }
        flames.push(f); g.add(f)
      }
    }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.8, 20), new THREE.MeshBasicMaterial({ color: 0xff7a30, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }))
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.05; g.add(glow)
    // 불티
    const N = 14
    const pos = new Float32Array(N * 3), life = new Float32Array(N)
    for (let i = 0; i < N; i++) life[i] = rnd()
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb050, size: 0.06, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }))
    g.add(sparks)
    let last = 0
    ticks.push((t) => {
      if (!g.parent) return
      const dt = Math.min(0.1, t - last); last = t
      for (const f of flames) {
        const u = f.userData as { ph: number; h: number; y: number }
        const k = 1 + Math.sin(t * 11 + u.ph) * 0.14 + Math.sin(t * 17.3 + u.ph * 2) * 0.08
        f.scale.set(1 + Math.sin(t * 7 + u.ph) * 0.06, k, 1 + Math.cos(t * 8 + u.ph) * 0.06)
        f.position.y = u.y + (k - 1) * u.h * 0.5
        f.rotation.y = t * 0.8 + u.ph
      }
      for (let i = 0; i < N; i++) {
        life[i] += dt * (0.5 + (i % 4) * 0.15)
        if (life[i] > 1) life[i] -= 1
        const L = life[i]
        pos[i * 3] = Math.sin(i * 12.9 + L * 3) * 0.25 * L
        pos[i * 3 + 1] = 0.4 + L * 2.4
        pos[i * 3 + 2] = Math.cos(i * 7.1 + L * 2) * 0.25 * L
      }
      geo.attributes.position.needsUpdate = true
    })
  }
  g.scale.setScalar(scale)
  return shade(g)
}
