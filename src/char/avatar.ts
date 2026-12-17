import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { toon, addOutline } from '../engine/renderer'
import type { RaceId, WeaponDef } from '../data'
import type { Look } from '../save'

export type Anim = 'idle' | 'run' | 'jump' | 'glide' | 'attack' | 'cast' | 'dodge' | 'hit' | 'dead'

export const MODEL_PRESETS: { name: string; hair: string; skin: string; outfit: string; long: boolean }[] = [
  { name: '모험가 A', hair: '#3b2a20', skin: '#f2d2b6', outfit: '#3d6db5', long: false },
  { name: '모험가 B', hair: '#e8c37a', skin: '#f6dcc4', outfit: '#b5413d', long: true },
  { name: '모험가 C', hair: '#2b2d3a', skin: '#c99a76', outfit: '#3f8f5a', long: false },
  { name: '모험가 D', hair: '#d8d8e8', skin: '#efd3c0', outfit: '#6b4fa0', long: true }
]
export const HAIR_COLORS = ['#3b2a20', '#e8c37a', '#2b2d3a', '#d8d8e8', '#b0413e', '#5a7fd6', '#e58fb4', '#4fae7a']
export const OUTFIT_COLORS = ['#3d6db5', '#b5413d', '#3f8f5a', '#6b4fa0', '#c98a2e', '#2f2f38', '#e8e2d6', '#2a9fa8']

const c = (s: string) => new THREE.Color(s).getHex()

function part(geo: THREE.BufferGeometry, color: number, outline = 0.06) {
  const m = new THREE.Mesh(geo, toon(color))
  m.castShadow = true
  if (outline) addOutline(m, outline)
  return m
}

export function buildWeapon(w: WeaponDef, color = 0xd8dde6) {
  const g = new THREE.Group()
  if (w.kind === 'heavy') {
    const blade = part(new THREE.BoxGeometry(0.22, 1.9, 0.07), color, 0.05)
    blade.position.y = 1.2
    const guard = part(new THREE.BoxGeometry(0.6, 0.1, 0.14), 0x8a6a2a, 0.05)
    guard.position.y = 0.25
    const grip = part(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 6), 0x3a2a1a, 0)
    g.add(blade, guard, grip)
  } else if (w.kind === 'light' || w.kind === 'shield') {
    const blade = part(new THREE.BoxGeometry(0.09, 1.25, 0.04), color, 0.06)
    blade.position.y = 0.8
    const guard = part(new THREE.BoxGeometry(0.32, 0.06, 0.08), 0xc8a24a, 0.05)
    guard.position.y = 0.17
    const grip = part(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), 0x3a2a1a, 0)
    g.add(blade, guard, grip)
  } else if (w.kind === 'staff') {
    const rod = part(new THREE.CylinderGeometry(0.04, 0.05, 2, 6), 0x6b4a2a, 0.05)
    rod.position.y = 0.6
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshToonMaterial({ color: 0xc89bff, emissive: 0x7a3fd0 }))
    orb.position.y = 1.7
    g.add(rod, orb)
  } else {
    const book = part(new THREE.BoxGeometry(0.45, 0.58, 0.12), 0x6a2f5a, 0.05)
    book.position.set(0, 0.1, 0.15)
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), new THREE.MeshBasicMaterial({ color: 0xffd27a }))
    rune.position.set(0, 0.1, 0.215)
    g.add(book, rune)
  }
  return g
}

function buildShield() {
  const s = part(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 16), 0x6b7fa8, 0.05)
  s.rotation.x = Math.PI / 2
  const boss = part(new THREE.SphereGeometry(0.1, 8, 6), 0xd8c070, 0)
  boss.position.z = 0.06
  s.add(boss)
  return s
}

// 관절 구조: root > hips > (torso > head, armL, armR), legL, legR
export class Avatar {
  root = new THREE.Group()
  private body = new THREE.Group()
  private hips = new THREE.Group()
  private torso = new THREE.Group()
  private head = new THREE.Group()
  private armL = new THREE.Group()
  private armR = new THREE.Group()
  private foreL = new THREE.Group()
  private foreR = new THREE.Group()
  private legL = new THREE.Group()
  private legR = new THREE.Group()
  private tail: THREE.Group | null = null
  private handR = new THREE.Group()
  private handL = new THREE.Group()
  private weapon: THREE.Group | null = null
  private shield: THREE.Object3D | null = null
  vrm: VRM | null = null
  anim: Anim = 'idle'
  private animT = 0
  private phase = 0
  height = 1.8
  private flash = 0
  private mats: THREE.MeshToonMaterial[] = []

  constructor(look: Look, race: RaceId) {
    this.root.add(this.body)
    this.buildProcedural(look, race)
  }

  private buildProcedural(look: Look, race: RaceId) {
    const preset = MODEL_PRESETS[look.model] ?? MODEL_PRESETS[0]
    const skin = c(look.skin || preset.skin)
    const hair = c(look.hair || preset.hair)
    const outfit = c(look.outfit || preset.outfit)
    const dark = new THREE.Color(outfit).multiplyScalar(0.55).getHex()
    let scale = look.height || 1
    if (race === 'dwarf') scale *= 0.82
    if (race === 'dragon') scale *= 1.08

    const b = this.body
    b.scale.setScalar(scale)
    this.height = 1.8 * scale
    b.add(this.hips)
    this.hips.position.y = 0.95

    const pelvis = part(new THREE.CapsuleGeometry(0.2, 0.12, 4, 10), dark)
    pelvis.rotation.z = Math.PI / 2
    this.hips.add(pelvis)
    this.hips.add(this.torso)
    const chest = part(new THREE.CapsuleGeometry(0.23, 0.32, 4, 12), outfit)
    chest.position.y = 0.3
    chest.scale.set(1.05, 1, 0.75)
    const belt = part(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 12), 0x5a3a20, 0)
    belt.position.y = 0.06
    this.torso.add(chest, belt)
    if (race === 'machina') {
      const core = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshBasicMaterial({ color: 0x5ff0ff }))
      core.position.set(0, 0.36, 0.18)
      this.torso.add(core)
    }

    // 머리
    this.head.position.y = 0.72
    this.torso.add(this.head)
    const neck = part(new THREE.CylinderGeometry(0.07, 0.08, 0.14, 8), skin, 0)
    neck.position.y = -0.1
    const face = part(new THREE.SphereGeometry(0.23, 18, 14), skin)
    face.position.y = 0.12
    face.scale.set(0.95, 1.05, 0.98)
    const hairCap = part(new THREE.SphereGeometry(0.255, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair)
    hairCap.position.set(0, 0.15, -0.02)
    const bangs = part(new THREE.BoxGeometry(0.4, 0.1, 0.1), hair, 0)
    bangs.position.set(0, 0.26, 0.18)
    bangs.rotation.x = 0.3
    this.head.add(neck, face, hairCap, bangs)
    if (preset.long) {
      const back = part(new THREE.CapsuleGeometry(0.17, 0.38, 4, 8), hair)
      back.position.set(0, -0.05, -0.15)
      back.scale.z = 0.6
      this.head.add(back)
    }
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.05, 2, 6), new THREE.MeshBasicMaterial({ color: race === 'machina' ? 0x3fe0ff : 0x1c1c2a }))
      eye.position.set(sx * 0.085, 0.13, 0.205)
      this.head.add(eye)
    }
    // 종족 특징
    if (race === 'elf') {
      for (const sx of [-1, 1]) {
        const ear = part(new THREE.ConeGeometry(0.045, 0.26, 6), skin, 0.05)
        ear.position.set(sx * 0.24, 0.14, -0.02)
        ear.rotation.z = -sx * 1.15
        this.head.add(ear)
      }
    }
    if (race === 'beast' || race === 'yokai') {
      const earColor = race === 'yokai' ? 0xf0e6d6 : hair
      for (const sx of [-1, 1]) {
        const ear = part(new THREE.ConeGeometry(0.08, 0.2, 4), earColor)
        ear.position.set(sx * 0.14, 0.38, -0.02)
        ear.rotation.z = -sx * 0.25
        this.head.add(ear)
      }
      this.tail = new THREE.Group()
      const t = part(new THREE.CapsuleGeometry(race === 'yokai' ? 0.11 : 0.07, 0.55, 4, 8), earColor)
      t.position.y = -0.35
      this.tail.add(t)
      if (race === 'yokai') {
        const tip = part(new THREE.SphereGeometry(0.1, 8, 6), 0xffffff, 0)
        tip.position.y = -0.7
        this.tail.add(tip)
      }
      this.tail.position.set(0, 0.02, -0.2)
      this.tail.rotation.x = 2.2
      this.hips.add(this.tail)
    }
    if (race === 'dragon' || race === 'yokai') {
      for (const sx of [-1, 1]) {
        const horn = part(new THREE.ConeGeometry(0.045, race === 'dragon' ? 0.3 : 0.14, 6), race === 'dragon' ? 0x2a2a30 : 0xd94a4a, 0.05)
        horn.position.set(sx * 0.12, 0.36, 0.06)
        horn.rotation.set(-0.5, 0, -sx * 0.35)
        this.head.add(horn)
      }
    }
    if (race === 'dragon') {
      this.tail = new THREE.Group()
      const t = part(new THREE.ConeGeometry(0.14, 0.9, 8), 0x3f6b4a)
      t.position.y = -0.45
      t.rotation.x = Math.PI
      this.tail.add(t)
      this.tail.position.set(0, 0, -0.2)
      this.tail.rotation.x = 2.0
      this.hips.add(this.tail)
    }
    if (race === 'dwarf') {
      const beard = part(new THREE.ConeGeometry(0.17, 0.32, 8), hair)
      beard.position.set(0, -0.05, 0.13)
      beard.rotation.x = Math.PI
      this.head.add(beard)
    }
    if (race === 'machina') {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: 0x5ff0ff }))
      visor.position.set(0, 0.13, 0.215)
      this.head.add(visor)
    }

    // 팔
    const mkArm = (arm: THREE.Group, fore: THREE.Group, hand: THREE.Group, sx: number) => {
      arm.position.set(sx * 0.3, 0.5, 0)
      this.torso.add(arm)
      const upper = part(new THREE.CapsuleGeometry(0.075, 0.24, 4, 8), outfit)
      upper.position.y = -0.17
      arm.add(upper)
      fore.position.y = -0.36
      arm.add(fore)
      const lower = part(new THREE.CapsuleGeometry(0.065, 0.22, 4, 8), skin)
      lower.position.y = -0.15
      fore.add(lower)
      hand.position.y = -0.32
      fore.add(hand)
    }
    mkArm(this.armL, this.foreL, this.handL, -1)
    mkArm(this.armR, this.foreR, this.handR, 1)
    // 다리
    for (const [leg, sx] of [[this.legL, -1], [this.legR, 1]] as [THREE.Group, number][]) {
      leg.position.set(sx * 0.12, 0, 0)
      this.hips.add(leg)
      const thigh = part(new THREE.CapsuleGeometry(0.09, 0.32, 4, 8), dark)
      thigh.position.y = -0.22
      const shin = part(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), dark)
      shin.position.y = -0.62
      const boot = part(new THREE.BoxGeometry(0.15, 0.12, 0.27), 0x4a3020)
      boot.position.set(0, -0.86, 0.05)
      leg.add(thigh, shin, boot)
    }
    this.collectMats()
  }

  private collectMats() {
    this.mats = []
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material
      if (m instanceof THREE.MeshToonMaterial) this.mats.push(m)
    })
  }

  // VRM 모델 불러오기 (원래 몸을 숨기고 교체)
  async loadVrm(buf: ArrayBuffer) {
    const loader = new GLTFLoader()
    loader.register((p) => new VRMLoaderPlugin(p))
    const gltf = await loader.parseAsync(buf, '')
    const vrm = gltf.userData.vrm as VRM | undefined
    if (!vrm) throw new Error('VRM 모델이 아니에요')
    VRMUtils.removeUnnecessaryVertices(gltf.scene)
    VRMUtils.combineSkeletons(gltf.scene)
    VRMUtils.rotateVRM0(vrm)
    vrm.scene.traverse((o) => { (o as THREE.Mesh).castShadow = true; o.frustumCulled = false })
    this.body.visible = false
    this.vrm = vrm
    this.root.add(vrm.scene)
    const box = new THREE.Box3().setFromObject(vrm.scene)
    this.height = box.max.y - box.min.y
    // 무기를 VRM 손에 옮겨 달아요
    const hand = vrm.humanoid.getNormalizedBoneNode('rightHand')
    if (hand && this.weapon) hand.add(this.weapon)
    const handL = vrm.humanoid.getNormalizedBoneNode('leftHand')
    if (handL && this.shield) handL.add(this.shield)
  }

  setWeapon(w: WeaponDef, color?: number) {
    this.weapon?.removeFromParent()
    this.shield?.removeFromParent()
    this.shield = null
    this.weapon = buildWeapon(w, color)
    const hand = this.vrm?.humanoid.getNormalizedBoneNode('rightHand') ?? this.handR
    if (this.vrm) { this.weapon.rotation.set(0, 0, -Math.PI / 2) } else { this.weapon.rotation.set(Math.PI / 2, 0, 0) }
    hand.add(this.weapon)
    if (w.kind === 'shield') {
      this.shield = buildShield()
      const hl = this.vrm?.humanoid.getNormalizedBoneNode('leftHand') ?? this.handL
      this.shield.position.set(0, 0, 0.12)
      hl.add(this.shield)
    }
    if (w.kind === 'book') this.weapon.rotation.set(0, 0, 0)
  }

  play(a: Anim, force = false) {
    if (this.anim === a && !force) return
    this.anim = a
    this.animT = 0
  }

  hitFlash() { this.flash = 0.15 }

  update(dt: number, speed: number) {
    this.animT += dt
    this.phase += dt * (4 + speed * 1.3)
    if (this.flash > 0) {
      this.flash -= dt
      for (const m of this.mats) m.emissive.setRGB(this.flash > 0 ? 0.8 : 0, this.flash > 0 ? 0.2 : 0, this.flash > 0 ? 0.2 : 0)
    }
    if (this.vrm) return this.updateVrm(dt, speed)

    const t = this.animT, p = this.phase
    const run = this.anim === 'run' ? Math.min(1, speed / 6) : 0
    // 기본 자세
    let hipY = 0.95, torsoX = 0, armLX = 0, armRX = 0, armLZ = 0.12, armRZ = -0.12, foreL = -0.2, foreR = -0.2
    let legLX = 0, legRX = 0, bodyRotX = 0, headX = 0, torsoY = 0
    const breathe = Math.sin(p * 0.5) * 0.02
    switch (this.anim) {
      case 'idle':
        hipY += breathe; armRX = -0.25; foreR = -0.6
        break
      case 'run': {
        const s = Math.sin(p)
        legLX = s * 0.9 * run; legRX = -s * 0.9 * run
        armLX = -s * 0.7 * run; armRX = s * 0.5 * run - 0.3
        foreL = -0.8; foreR = -0.9
        hipY += Math.abs(Math.cos(p)) * 0.06 * run
        torsoX = 0.18 * run
        break
      }
      case 'jump':
        legLX = -0.7; legRX = 0.4; armLZ = 0.9; armRZ = -0.9; foreL = foreR = -0.4
        break
      case 'glide':
        armLZ = 1.4; armRZ = -1.4; torsoX = 0.5; legLX = 0.3; legRX = 0.5; foreL = foreR = 0
        break
      case 'attack': {
        const k = Math.min(1, t / 0.28)
        const swing = k < 0.35 ? -k / 0.35 : -1 + ((k - 0.35) / 0.65) * 2.6
        armRX = -1.6 + swing * 1.1; armRZ = -0.4; foreR = -0.3
        torsoY = (k < 0.35 ? 0.4 : 0.4 - (k - 0.35) * 1.6)
        legLX = 0.4; legRX = -0.3; torsoX = 0.15
        break
      }
      case 'cast': {
        const k = Math.min(1, t / 0.3)
        armRX = -1.4 - k * 0.2; foreR = -0.1; armLX = -1.1 * k; foreL = -0.3
        torsoX = -0.05
        break
      }
      case 'dodge':
        bodyRotX = Math.min(1, t / 0.35) * Math.PI * 2
        hipY = 0.6; legLX = -1.4; legRX = -1.4; armLX = -1; armRX = -1; foreL = foreR = -1.5
        break
      case 'hit':
        torsoX = -0.35; headX = -0.2; armLZ = 0.5; armRZ = -0.5
        if (t > 0.25) this.play('idle')
        break
      case 'dead':
        bodyRotX = -Math.min(1, t / 0.5) * Math.PI / 2
        hipY = 0.95 - Math.min(1, t / 0.5) * 0.75
        break
    }
    const L = (o: THREE.Object3D, k: string, v: number) => {
      const r = o.rotation as unknown as Record<string, number>
      r[k] += (v - r[k]) * Math.min(1, dt * 18)
    }
    this.hips.position.y += (hipY - this.hips.position.y) * Math.min(1, dt * 15)
    L(this.torso, 'x', torsoX); L(this.torso, 'y', torsoY)
    L(this.head, 'x', headX)
    L(this.armL, 'x', armLX); L(this.armR, 'x', armRX)
    L(this.armL, 'z', armLZ); L(this.armR, 'z', armRZ)
    L(this.foreL, 'x', foreL); L(this.foreR, 'x', foreR)
    L(this.legL, 'x', legLX); L(this.legR, 'x', legRX)
    this.body.rotation.x = this.anim === 'dodge' || this.anim === 'dead' ? bodyRotX : this.body.rotation.x * 0.8
    if (this.anim === 'dodge') this.body.position.y = 0.35
    else this.body.position.y *= 0.8
    if (this.tail) this.tail.rotation.z = Math.sin(p * 0.6) * 0.3
  }

  private updateVrm(dt: number, speed: number) {
    const vrm = this.vrm!
    const h = vrm.humanoid
    const t = this.animT, p = this.phase
    const run = this.anim === 'run' ? Math.min(1, speed / 6) : 0
    const set = (name: Parameters<typeof h.getNormalizedBoneNode>[0], x = 0, y = 0, z = 0) => {
      const b = h.getNormalizedBoneNode(name)
      if (b) b.rotation.set(x, y, z)
    }
    const s = Math.sin(p)
    let armR = 1.25, armL = -1.25, armRx = 0, armLx = 0, legL = 0, legR = 0, spine = 0, spineY = 0, rootX = 0
    if (this.anim === 'run') { legL = -s * 0.8 * run; legR = s * 0.8 * run; armRx = -s * 0.6 * run; armLx = s * 0.6 * run; spine = 0.12 * run }
    if (this.anim === 'idle') { armR = 1.2 + Math.sin(p * 0.5) * 0.03; armL = -armR }
    if (this.anim === 'jump') { legL = -0.6; legR = 0.3; armR = 0.6; armL = -0.6 }
    if (this.anim === 'glide') { armR = 0.1; armL = -0.1; spine = 0.4 }
    if (this.anim === 'attack') {
      const k = Math.min(1, t / 0.28)
      armR = 0.2; armRx = k < 0.35 ? -1.8 : -1.8 + (k - 0.35) * 3.5; spineY = 0.4 - k * 0.9
    }
    if (this.anim === 'cast') { armR = 0.3; armRx = -1.3; armL = -0.4; armLx = -0.9 }
    if (this.anim === 'dodge') rootX = Math.min(1, t / 0.35) * Math.PI * 2
    if (this.anim === 'hit') { spine = -0.3; if (t > 0.25) this.play('idle') }
    if (this.anim === 'dead') rootX = -Math.min(1, t / 0.5) * Math.PI / 2
    set('rightUpperArm', armRx, 0, armR)
    set('leftUpperArm', armLx, 0, armL)
    set('rightLowerArm', 0, 0, this.anim === 'attack' ? 0 : 0.2)
    set('leftLowerArm', 0, 0, -0.2)
    set('leftUpperLeg', legL)
    set('rightUpperLeg', legR)
    set('leftLowerLeg', Math.max(0, -legL) * 0.8)
    set('rightLowerLeg', Math.max(0, -legR) * 0.8)
    set('spine', spine, spineY)
    vrm.scene.rotation.x = rootX
    vrm.scene.position.y = this.anim === 'dodge' ? 0.4 : this.anim === 'dead' ? -0.2 : 0
    vrm.update(dt)
  }

  dispose() {
    this.root.removeFromParent()
    this.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh && !m.userData.outline) m.geometry?.dispose()
    })
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene)
  }
}
