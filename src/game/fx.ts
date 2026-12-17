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

  burst(pos: THREE.Vector3, color = 0xffaa44, size = 2, life = 0.4) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), this.glow(color, 0.8))
    m.position.copy(pos)
    this.add(m, life, (k) => {
      m.scale.setScalar(size * (0.3 + k))
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k)
    })
    if (this.calm) return
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.TetrahedronGeometry(0.12 * size), this.glow(color))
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
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), this.glow(color))
    m.rotation.x = -Math.PI / 2
    m.position.copy(pos).setY(pos.y + 0.15)
    this.add(m, life, (k) => {
      m.scale.setScalar(radius * (0.2 + k * 0.8))
      ;(m.material as THREE.MeshBasicMaterial).opacity = 1 - k
    })
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, color = 0x9fd8ff, width = 0.15) {
    const len = a.distanceTo(b)
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, width, len), this.glow(color))
    m.position.copy(a).lerp(b, 0.5)
    m.lookAt(b)
    this.add(m, 0.25, (k) => { (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; m.position.x += (Math.random() - 0.5) * 0.08 })
  }

  pillar(pos: THREE.Vector3, color = 0xffd27a, h = 8, life = 0.8) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, h, 16, 1, true), this.glow(color, 0.6))
    m.position.copy(pos).setY(pos.y + h / 2)
    this.add(m, life, (k) => { m.scale.x = m.scale.z = 1 + k; (m.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k) })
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
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]
      f.life -= dt
      f.tick?.(1 - f.life / f.max, dt)
      if (f.life <= 0) {
        f.obj.removeFromParent()
        f.obj.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose() }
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
