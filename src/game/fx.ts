import * as THREE from 'three'

interface Fx {
  obj: THREE.Object3D
  life: number
  max: number
  tick?: (k: number, dt: number) => void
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

  // 반달 모양 베기 궤적
  slash(pos: THREE.Vector3, yaw: number, color = 0xffffff, radius = 2.5, arc = Math.PI * 0.9, tilt = 0) {
    const geo = new THREE.RingGeometry(radius * 0.55, radius, 24, 1, -arc / 2, arc)
    const m = new THREE.Mesh(geo, this.glow(color))
    m.rotation.order = 'YXZ'
    m.rotation.set(-Math.PI / 2 + tilt, yaw - Math.PI / 2, 0)
    m.position.copy(pos)
    this.add(m, 0.22, (k) => {
      ;(m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)
      m.scale.setScalar(1 + k * 0.25)
    })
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
