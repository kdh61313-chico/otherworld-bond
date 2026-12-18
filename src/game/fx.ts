import * as THREE from 'three'

interface Fx {
  obj: THREE.Object3D
  life: number
  max: number
  tick?: (k: number, dt: number) => void
}

const tmpV = new THREE.Vector3()
let flare: THREE.Texture | null = null
function flareTex() {
  if (flare) return flare
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  flare = new THREE.CanvasTexture(c)
  return flare
}

// 연기 뭉게 텍스처 (잡음 섞인 둥근 얼룩)
let puffT: THREE.Texture | null = null
function puffTex() {
  if (puffT) return puffT
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n
  const x = c.getContext('2d')!
  for (let i = 0; i < 26; i++) {
    const r = 14 + Math.random() * 26, a = Math.random() * Math.PI * 2, d = Math.random() * 26
    const px = n / 2 + Math.cos(a) * d, py = n / 2 + Math.sin(a) * d
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(0, 0, n, n)
  }
  puffT = new THREE.CanvasTexture(c)
  return puffT
}
// 충격파 고리 텍스처: 바깥쪽이 밝고 안쪽으로 사라져요
let ringT: THREE.Texture | null = null
function ringTex() {
  if (ringT) return ringT
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.05)'); g.addColorStop(0.86, 'rgba(255,255,255,0.55)')
  g.addColorStop(0.94, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g; x.fillRect(0, 0, n, n)
  // 거친 결
  x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, r = n * (0.36 + Math.random() * 0.12)
    x.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.3})`
    x.beginPath(); x.arc(n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r, 3 + Math.random() * 7, 0, Math.PI * 2); x.fill()
  }
  ringT = new THREE.CanvasTexture(c)
  return ringT
}
// 빛기둥: 위로 흐르는 결
let streakT: THREE.Texture | null = null
function streakTex() {
  if (streakT) return streakT
  const c = document.createElement('canvas'); c.width = 64; c.height = 256
  const x = c.getContext('2d')!
  for (let i = 0; i < 40; i++) {
    const px = Math.random() * 64, w = 1 + Math.random() * 4
    const g = x.createLinearGradient(0, 0, 0, 256)
    const y0 = Math.random()
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(y0 * 0.8, `rgba(255,255,255,${0.2 + Math.random() * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g; x.fillRect(px, 0, w, 256)
  }
  streakT = new THREE.CanvasTexture(c)
  streakT.wrapS = streakT.wrapT = THREE.RepeatWrapping
  return streakT
}

// 마법진 / 팔괘진 텍스처
const sigilCache = new Map<string, THREE.Texture>()
function sigilTex(style: 'rune' | 'bagua') {
  let t = sigilCache.get(style)
  if (t) return t
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n
  const x = c.getContext('2d')!
  x.translate(n / 2, n / 2)
  x.strokeStyle = '#fff'; x.fillStyle = '#fff'
  const circle = (r: number, w: number) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke() }
  if (style === 'rune') {
    circle(240, 6); circle(222, 2); circle(150, 4); circle(60, 3)
    for (let k = 0; k < 2; k++) { x.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * 2 * Math.PI * 2) / 6 + k * Math.PI / 6; const px = Math.cos(a) * 150, py = Math.sin(a) * 150; i ? x.lineTo(px, py) : x.moveTo(px, py) } x.lineWidth = 3; x.stroke() }
    x.font = 'bold 26px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    const R = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ'
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; x.save(); x.rotate(a); x.fillText(R[i % R.length], 0, -186); x.restore() }
  } else {
    circle(240, 5); circle(200, 2); circle(80, 3)
    const tri = ['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷']
    x.font = '64px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.save(); x.rotate(a); x.fillText(tri[i], 0, -150); x.restore() }
    // 가운데 태극
    x.beginPath(); x.arc(0, 0, 60, Math.PI / 2, Math.PI * 1.5); x.arc(0, -30, 30, Math.PI * 1.5, Math.PI / 2); x.arc(0, 30, 30, Math.PI * 1.5, Math.PI / 2, true); x.fill()
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; x.beginPath(); x.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); x.lineTo(Math.cos(a) * 240, Math.sin(a) * 240); x.lineWidth = 2; x.stroke() }
  }
  t = new THREE.CanvasTexture(c)
  sigilCache.set(style, t)
  return t
}

interface Num { el: HTMLDivElement; pos: THREE.Vector3; life: number }

// 이펙트와 데미지 숫자
export class Effects {
  private list: Fx[] = []
  private nums: Num[] = []
  private layer: HTMLDivElement
  calm = false

  constructor(private scene: THREE.Scene, private camera: THREE.Camera) {
    this.layer = document.createElement('div')
    this.layer.className = 'dmg-layer'
    document.body.appendChild(this.layer)
  }

  private add(obj: THREE.Object3D, life: number, tick?: Fx['tick']) {
    this.scene.add(obj)
    this.list.push({ obj, life, max: life, tick })
  }

  private glow(color: number, opacity = 0.9) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  }

  // 무기 궤적: 날 밑동과 끝을 매 프레임 따라가며 빛나는 띠를 남긴다
  trail(marks: [THREE.Object3D, THREE.Object3D] | null, color = 0xffffff, dur = 0.3, fadeAge = 0.13) {
    if (!marks) return
    const N = 28
    const pos = new Float32Array(N * 2 * 3)
    const col = new Float32Array(N * 2 * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const idx: number[] = []
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    geo.setIndex(idx)
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    const m = new THREE.Mesh(geo, mat)
    m.frustumCulled = false
    const c = new THREE.Color(color)
    const samples: { a: THREE.Vector3; b: THREE.Vector3; age: number }[] = []
    let t = 0
    this.add(m, dur + fadeAge + 0.05, (_k, dt) => {
      t += dt
      for (const s of samples) s.age += dt
      if (t <= dur) {
        const a = marks[0].getWorldPosition(new THREE.Vector3())
        const b = marks[1].getWorldPosition(new THREE.Vector3())
        // 프레임 사이가 넓으면 중간 점을 채워 띠가 매끈하게
        const last = samples[samples.length - 1]
        if (last && last.b.distanceTo(b) > 0.35) {
          const steps = Math.min(4, Math.floor(last.b.distanceTo(b) / 0.35))
          for (let k = 1; k <= steps; k++) {
            const f = k / (steps + 1)
            samples.push({ a: last.a.clone().lerp(a, f), b: last.b.clone().lerp(b, f), age: last.age * (1 - f) })
          }
        }
        samples.push({ a, b, age: 0 })
      }
      while (samples.length > N || (samples.length && samples[0].age > fadeAge)) samples.shift()
      const n = samples.length
      for (let i = 0; i < N; i++) {
        const s = samples[Math.min(i, n - 1)]
        if (!s) { pos.fill(0); col.fill(0); break }
        const k = i < n ? Math.max(0, 1 - s.age / fadeAge) : 0
        const j = i * 6
        // 날 밑동 쪽은 흐리게, 끝은 밝게
        const mid = s.a.clone().lerp(s.b, 0.35)
        pos[j] = mid.x; pos[j + 1] = mid.y; pos[j + 2] = mid.z
        pos[j + 3] = s.b.x; pos[j + 4] = s.b.y; pos[j + 5] = s.b.z
        const e = k * k
        col[j] = c.r * e * 0.15; col[j + 1] = c.g * e * 0.15; col[j + 2] = c.b * e * 0.15
        col[j + 3] = Math.min(1, c.r * e * 1.2 + e * 0.3); col[j + 4] = Math.min(1, c.g * e * 1.2 + e * 0.3); col[j + 5] = Math.min(1, c.b * e * 1.2 + e * 0.3)
      }
      geo.attributes.position.needsUpdate = true
      geo.attributes.color.needsUpdate = true
      geo.computeBoundingSphere()
    })
  }

  // 큰 기술용 베기: 앞쪽 가장자리가 밝고 꼬리가 사라지는 초승달, 휘두르는 방향으로 펼쳐진다
  slash(pos: THREE.Vector3, yaw: number, color = 0xffffff, radius = 2.5, arc = Math.PI * 0.9, tilt = 0) {
    const seg = 32
    const geo = new THREE.BufferGeometry()
    const p: number[] = [], cl: number[] = [], idx: number[] = []
    const c = new THREE.Color(color)
    for (let i = 0; i <= seg; i++) {
      const f = i / seg
      const a = -arc / 2 + arc * f
      const thick = Math.sin(f * Math.PI) * 0.38 + 0.04
      const ri = radius * (1 - thick), ro = radius
      p.push(Math.cos(a) * ri, Math.sin(a) * ri, 0, Math.cos(a) * ro, Math.sin(a) * ro, 0)
      const e = Math.pow(f, 1.6)
      cl.push(c.r * e * 0.2, c.g * e * 0.2, c.b * e * 0.2, Math.min(1, c.r * e + e * 0.4), Math.min(1, c.g * e + e * 0.4), Math.min(1, c.b * e + e * 0.4))
      if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
    geo.setIndex(idx)
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    const m = new THREE.Mesh(geo, mat)
    m.rotation.order = 'YXZ'
    m.rotation.set(-Math.PI / 2 + tilt, yaw - Math.PI / 2, 0)
    m.position.copy(pos)
    const total = idx.length
    this.add(m, 0.3, (k) => {
      // 처음 40% 동안 휘두르는 방향으로 펼쳐지고, 그 뒤 사라진다
      const open = Math.min(1, k / 0.4)
      geo.setDrawRange(0, Math.max(6, Math.floor(total * open / 6) * 6))
      mat.opacity = k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6
      m.scale.setScalar(1 + k * 0.12)
    })
  }

  // 맞은 자리의 불꽃: 짧은 빛과 길쭉한 불티
  spark(pos: THREE.Vector3, color = 0xfff2c8, n = 9, power = 1) {
    if (this.calm) n = Math.ceil(n / 3)
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: flareTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    flash.position.copy(pos)
    this.add(flash, 0.12, (k) => {
      flash.quaternion.copy(this.camera.quaternion)
      flash.scale.setScalar((0.6 + k * 1.2) * power)
      ;(flash.material as THREE.MeshBasicMaterial).opacity = 1 - k
    })
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar((5 + Math.random() * 7) * power)
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.22 * power), this.glow(color, 1))
      s.position.copy(pos)
      this.add(s, 0.22 + Math.random() * 0.12, (k, dt) => {
        s.position.addScaledVector(v, dt)
        v.y -= 16 * dt
        s.lookAt(tmpV.copy(s.position).add(v))
        ;(s.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
  }

  /** 큰 효과에 잠깐 실제 빛을 비춰요 (하나만 돌려 써요) */
  flashLight: THREE.PointLight | null = null
  private flashT = 0
  light(pos: THREE.Vector3, color: number, power = 1) {
    if (!this.flashLight) return
    this.flashLight.position.copy(pos).setY(pos.y + 1.2)
    this.flashLight.color.set(color)
    this.flashT = 0.35
    this.flashLight.userData.power = 10 * Math.min(1.5, power)
  }

  /** 떠오르는 불티·빛 알갱이 */
  embers(pos: THREE.Vector3, color: number, n = 10, spread = 1, rise = 3, life = 0.9) {
    if (this.calm) n = Math.ceil(n / 3)
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      sp.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * spread * 2, Math.random() * spread, (Math.random() - 0.5) * spread * 2))
      const v = new THREE.Vector3((Math.random() - 0.5) * 1.5, rise * (0.5 + Math.random()), (Math.random() - 0.5) * 1.5)
      const sz = 0.12 + Math.random() * 0.18
      const ph = Math.random() * 6
      this.add(sp, life * (0.6 + Math.random() * 0.6), (k, dt) => {
        sp.position.addScaledVector(v, dt)
        sp.position.x += Math.sin(ph + k * 9) * dt * 0.6
        v.multiplyScalar(1 - dt * 1.2)
        sp.scale.setScalar(sz * (1 - k * 0.6))
        sp.material.opacity = (1 - k) * (0.7 + Math.random() * 0.3)
      })
    }
  }

  /** 뭉게뭉게 퍼지는 연기·먼지 */
  puff(pos: THREE.Vector3, color = 0xcbb89a, n = 6, size = 1.4, life = 0.9, opacity = 0.5) {
    if (this.calm) n = Math.ceil(n / 2)
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex(), color, transparent: true, depthWrite: false, rotation: Math.random() * 6 }))
      sp.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * size, Math.random() * size * 0.4, (Math.random() - 0.5) * size))
      const v = new THREE.Vector3((Math.random() - 0.5), 0.2 + Math.random() * 0.4, (Math.random() - 0.5)).normalize().multiplyScalar(size * (1 + Math.random()))
      const s0 = size * (0.6 + Math.random() * 0.5)
      this.add(sp, life * (0.7 + Math.random() * 0.5), (k, dt) => {
        sp.position.addScaledVector(v, dt)
        v.multiplyScalar(1 - dt * 2.5)
        sp.scale.setScalar(s0 * (0.6 + k * 1.4))
        sp.material.opacity = opacity * (1 - k) * Math.min(1, k * 6)
        sp.material.rotation += dt * 0.4
      })
    }
  }

  /** 발밑에 빛나며 도는 마법진 (판타지는 룬, 무협은 팔괘) */
  sigil(pos: THREE.Vector3, color: number, radius = 2.2, life = 0.9, style: 'rune' | 'bagua' = 'rune') {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: sigilTex(style), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.position.copy(pos).setY(pos.y + 0.08)
    const spin = (Math.random() < 0.5 ? 1 : -1) * 1.4
    this.add(m, life, (k, dt) => {
      m.rotation.z += spin * dt
      const grow = Math.min(1, k / 0.18)
      m.scale.setScalar(radius * (0.5 + 0.5 * (1 - Math.pow(1 - grow, 3))))
      ;(m.material as THREE.MeshBasicMaterial).opacity = k < 0.7 ? Math.min(1, k * 6) : (1 - k) / 0.3
    })
    this.embers(pos, color, 6, radius * 0.6, 2.5, life)
  }

  /** 먹물이 튀어 번지는 무협풍 자국 */
  ink(pos: THREE.Vector3, radius = 3, life = 0.9) {
    if (this.calm) return
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex(), color: 0x14121a, transparent: true, depthWrite: false, rotation: Math.random() * 6 }))
      const a = Math.random() * Math.PI * 2, d = radius * (0.3 + Math.random() * 0.6)
      sp.position.copy(pos).add(new THREE.Vector3(Math.cos(a) * d * 0.3, 0.4 + Math.random() * 0.8, Math.sin(a) * d * 0.3))
      const v = new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)).multiplyScalar(d * 2)
      this.add(sp, life, (k, dt) => {
        sp.position.addScaledVector(v, dt); v.multiplyScalar(1 - dt * 4)
        sp.scale.setScalar(0.6 + k * radius * 0.5)
        sp.material.opacity = 0.55 * (1 - k)
      })
    }
  }

  burst(pos: THREE.Vector3, color = 0xffaa44, size = 2, life = 0.4) {
    // 가운데 번쩍임
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    core.position.copy(pos)
    this.add(core, life * 0.8, (k) => { core.scale.setScalar(size * (0.7 + k * 1.1)); core.material.opacity = 0.8 * (1 - k) })
    // 불덩이 껍질: 바깥은 색, 안쪽은 하얗게
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), this.glow(color, 0.55))
    m.position.copy(pos)
    this.add(m, life, (k) => {
      m.scale.setScalar(size * (0.35 + Math.sqrt(k) * 0.9))
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k) * (1 - k)
    })
    this.light(pos, color, size / 2)
    if (this.calm) return
    this.puff(pos, new THREE.Color(color).lerp(new THREE.Color(0x3a3430), 0.7).getHex(), 5, size * 0.8, life * 2.4, 0.45)
    this.embers(pos, color, 8, size * 0.4, 3 + size, life * 2)
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.08 * size), this.glow(color))
      s.position.copy(pos)
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 6)
      this.add(s, life * 1.4, (k, dt) => {
        s.position.addScaledVector(v, dt)
        v.y -= 18 * dt
        s.rotation.x += dt * 10
        ;(s.material as THREE.MeshBasicMaterial).opacity = 1 - k
      })
    }
  }

  ring(pos: THREE.Vector3, color = 0xffffff, radius = 4, life = 0.45) {
    // 땅을 훑고 지나가는 충격파 (거친 결이 있는 고리)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ringTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.rotation.z = Math.random() * 6
    m.position.copy(pos).setY(pos.y + 0.12)
    this.add(m, life, (k) => {
      const e = 1 - Math.pow(1 - k, 2.2)
      m.scale.setScalar(radius * (0.15 + e * 0.85))
      ;(m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 1.1
    })
    // 얇고 밝은 앞 테두리
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), this.glow(0xffffff, 0.7))
    edge.rotation.x = -Math.PI / 2
    edge.position.copy(m.position).setY(m.position.y + 0.02)
    this.add(edge, life * 0.7, (k) => { edge.scale.setScalar(radius * (0.2 + (1 - Math.pow(1 - k, 2)) * 0.8)); (edge.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k) })
    if (radius >= 3 && !this.calm) this.puff(pos.clone().setY(pos.y + 0.2), 0xb8a888, Math.min(10, 3 + Math.round(radius)), Math.min(2.2, radius * 0.3), life * 2, 0.35)
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, color = 0x9fd8ff, width = 0.15) {
    // 번개처럼 꺾이는 빛줄기, 매 순간 모양이 바뀌어요
    const N = 14
    const pts = new Float32Array(N * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    line.frustumCulled = false
    const len = a.distanceTo(b)
    const glowM = new THREE.Mesh(new THREE.CylinderGeometry(width * 1.6, width * 1.6, len, 6, 1, true), this.glow(color, 0.5))
    glowM.position.copy(a).lerp(b, 0.5)
    glowM.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpV.copy(b).sub(a).normalize())
    const g = new THREE.Group(); g.add(line, glowM)
    const side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    const dir = b.clone().sub(a).normalize()
    side.crossVectors(dir, up).normalize()
    let jt = 0
    const jag = () => {
      for (let i = 0; i < N; i++) {
        const f = i / (N - 1)
        const amp = Math.sin(f * Math.PI) * Math.min(0.9, len * 0.06)
        const p = tmpV.copy(a).lerp(b, f).addScaledVector(side, (Math.random() - 0.5) * amp).addScaledVector(up, (Math.random() - 0.5) * amp)
        pts[i * 3] = p.x; pts[i * 3 + 1] = p.y; pts[i * 3 + 2] = p.z
      }
      geo.attributes.position.needsUpdate = true
    }
    jag()
    this.add(g, 0.28, (k, dt) => {
      if ((jt += dt) > 0.04) { jt = 0; jag() }
      ;(line.material as THREE.LineBasicMaterial).opacity = 1 - k
      ;(glowM.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k)
    })
    this.spark(b, color, 5, 0.7)
  }

  pillar(pos: THREE.Vector3, color = 0xffd27a, h = 8, life = 0.8, a = 1) {
    // 위로 흘러오르는 결이 있는 빛기둥 + 바닥 빛 + 떠오르는 빛 알갱이
    const tex = streakTex()
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, h, 24, 1, true), new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
    m.position.copy(pos).setY(pos.y + h / 2)
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, h, 12, 1, true), this.glow(color, 0.3))
    inner.position.copy(m.position)
    const g = new THREE.Group(); g.add(m, inner)
    this.add(g, life, (k, dt) => {
      tex.offset.y -= dt * 2.4
      m.scale.x = m.scale.z = 1 + k * 0.6
      const o = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.5 * o * a
      ;(inner.material as THREE.MeshBasicMaterial).opacity = 0.3 * o * (1 - k) * a
    })
    this.ring(pos, color, 3.2, life * 0.6)
    this.embers(pos, color, 14, 1.1, 5, life * 1.3)
    if (a > 0.6) this.light(pos, color, 1.2 * a)
  }

  // 일정 시간 동안 움직이는 오브젝트 (투사체 모양 등)
  temp(obj: THREE.Object3D, life: number, tick?: Fx['tick']) { this.add(obj, life, tick) }

  number(pos: THREE.Vector3, text: string, kind: 'dmg' | 'crit' | 'hurt' | 'heal' | 'info' = 'dmg') {
    const el = document.createElement('div')
    el.className = 'dmg ' + kind
    el.textContent = text
    this.layer.appendChild(el)
    const p = pos.clone()
    p.x += (Math.random() - 0.5) * 0.8
    this.nums.push({ el, pos: p, life: kind === 'crit' ? 1.1 : 0.85 })
  }

  update(dt: number) {
    if (this.flashLight) { this.flashT = Math.max(0, this.flashT - dt); this.flashLight.intensity = (this.flashLight.userData.power ?? 0) * (this.flashT / 0.35) }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]
      f.life -= dt
      f.tick?.(1 - f.life / f.max, dt)
      if (f.life <= 0) {
        f.obj.removeFromParent()
        f.obj.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() }
          else if ((o as THREE.Sprite).isSprite) (o as THREE.Sprite).material.dispose()
          else if ((o as THREE.Line).isLine) { (o as THREE.Line).geometry.dispose(); ((o as THREE.Line).material as THREE.Material).dispose() }
        })
        this.list.splice(i, 1)
      }
    }
    const v = new THREE.Vector3()
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]
      n.life -= dt
      n.pos.y += dt * 1.6
      v.copy(n.pos).project(this.camera)
      if (n.life <= 0 || v.z > 1) { n.el.remove(); this.nums.splice(i, 1); continue }
      n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%)`
      n.el.style.opacity = String(Math.min(1, n.life * 3))
    }
  }
}
