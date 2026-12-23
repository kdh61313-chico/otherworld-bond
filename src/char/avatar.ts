// 캐릭터 외형: 무료 에셋(몸, 옷, 머리) 조각을 한 뼈대에 묶고 실제 동작 데이터로 움직인다
import * as THREE from 'three'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm'
import { getSync, clipSync, CHAR_PARTS } from '../engine/assets'
import type { RaceId, WeaponDef, WeaponKind } from '../data'
import { WEAPON_LOOKS, buildHeld } from './weapons'
import type { Look, OutfitSrc } from '../save'
import { deformFace, eyeTexture, skinTexture, hasMakeup } from './face'
import { buildHat, buildEarrings, buildDeco, buildTie } from './accessories'
import { furTail, animalEar, curvedHorn, elfEar, dragonWing } from './traits'

export type Anim =
  | 'idle' | 'combat' | 'walk' | 'run' | 'sprint' | 'jump' | 'djump' | 'fall' | 'glide' | 'land'
  | 'attack1' | 'attack2' | 'attack3' | 'heavy' | 'dash' | 'block' | 'slam' | 'uppercut' | 'spin'
  | 'cast' | 'cast2' | 'throw' | 'aim' | 'channel' | 'roll' | 'dodgeL' | 'dodgeR' | 'hit' | 'knock' | 'dead' | 'drink'
  | 'talk' | 'fold' | 'counter' | 'look' | 'cheer' | 'yes' | 'no' | 'sit' | 'interact' | 'tpose'

// 한 동작에 쓸 실제 클립 (무기 종류에 따라 바뀌는 것도 있다)
const LOOP = new Set<Anim>(['idle', 'combat', 'walk', 'run', 'sprint', 'fall', 'glide', 'block', 'channel', 'talk', 'fold', 'counter', 'look', 'sit'])
function clipFor(a: Anim, kind: WeaponKind | null): string {
  const heavy = kind === 'heavy' || kind === 'pole'
  const magic = kind === 'staff' || kind === 'book' || kind === 'talisman' || kind === 'whisk' || kind === 'crossbow'
  const bow = kind === 'bow'
  const fist = kind === 'fist'
  const dual = kind === 'dual'
  switch (a) {
    case 'idle': return 'Idle_Loop'
    case 'combat': return bow ? 'Bow_Aim_Neutral' : magic ? 'Spell_Simple_Idle_Loop' : kind === 'shield' ? 'Idle_Shield_Loop' : fist ? 'Counter_Idle_Loop' : 'Sword_Idle'
    case 'walk': return 'Walk_Loop'
    case 'run': return 'Jog_Fwd_Loop'
    case 'sprint': return 'Sprint_Loop'
    case 'jump': return 'Jump_Start'
    case 'djump': return 'DoubleJump'
    case 'fall': return 'Jump_Loop'
    case 'glide': return 'NinjaJump_Idle_Loop'
    case 'land': return 'Jump_Land'
    case 'attack1': return fist ? 'Punch_Jab' : heavy ? 'Sword_Heavy_A' : kind === 'shield' ? 'Sword_Regular_A' : dual ? 'Sword_Light_A' : 'Sword_Regular_A'
    case 'attack2': return fist ? 'Punch_Cross' : heavy ? 'Sword_Heavy_B' : kind === 'shield' ? 'Sword_Regular_B' : dual ? 'Sword_Light_B' : 'Sword_Regular_B'
    case 'attack3': return fist ? 'Kick' : heavy ? 'Sword_Heavy_C' : kind === 'shield' ? 'Sword_Regular_C' : dual ? 'Sword_Light_Combo' : 'Sword_Light_C'
    case 'heavy': return fist ? 'Kick' : 'Sword_Attack'
    case 'dash': return kind === 'shield' ? 'Shield_Dash' : 'Sword_Dash'
    case 'block': return kind === 'shield' ? 'Idle_Shield_Loop' : 'Sword_Block'
    case 'slam': return 'Sword_GroundPound'
    case 'uppercut': return 'Sword_UpperCut'
    case 'spin': return 'Sword_Light_Combo'
    case 'cast': return bow ? 'Bow_Shoot' : 'Spell_Simple_Shoot'
    case 'cast2': return 'Spell_Double_Shoot_Loop'
    case 'throw': return 'OverhandThrow'
    case 'aim': return bow ? 'Bow_Notch' : 'Spell_Simple_Enter'
    case 'channel': return 'Spell_Simple_Idle_Loop'
    case 'roll': return 'Roll'
    case 'dodgeL': return 'Dodge_Left'
    case 'dodgeR': return 'Dodge_Right'
    case 'hit': return 'Hit_Chest'
    case 'knock': return 'Hit_Knockback'
    case 'dead': return 'Death01'
    case 'drink': return 'Drink'
    case 'talk': return 'Idle_Talking_Loop'
    case 'fold': return 'Idle_FoldArms_Loop'
    case 'counter': return 'Counter_Idle_Loop'
    case 'look': return 'Idle_LookAround_Loop'
    case 'cheer': return 'Celebration'
    case 'yes': return 'Yes'
    case 'no': return 'Idle_No_Loop'
    case 'sit': return 'Sitting_Idle_Loop'
    case 'interact': return 'Interact'
    case 'tpose': return 'A_TPose'
  }
}

export const MODEL_PRESETS: { name: string; body: 'm' | 'f'; outfit: 'peasant' | 'ranger'; hairStyle: number; hair: string; outfitColor: string }[] = [
  { name: '떠돌이 검사', body: 'm', outfit: 'ranger', hairStyle: 2, hair: '#3b2a20', outfitColor: '#ffffff' },
  { name: '숲의 사냥꾼', body: 'f', outfit: 'ranger', hairStyle: 0, hair: '#d9b46a', outfitColor: '#ffffff' },
  { name: '마을 청년', body: 'm', outfit: 'peasant', hairStyle: 3, hair: '#2b2620', outfitColor: '#ffffff' },
  { name: '길손 아가씨', body: 'f', outfit: 'peasant', hairStyle: 1, hair: '#5a3424', outfitColor: '#ffffff' },
]
export const HAIR_STYLES = ['긴 머리', '올림 머리', '가르마', '짧은 머리', '아주 짧은 머리', '없음']
export const HAIR_COLORS = ['#2a221d', '#5a3424', '#9a6a3a', '#d9b46a', '#e8e2d6', '#7a7f8c', '#8a2a2a', '#3a4f8a']
export const OUTFIT_COLORS = ['#ffffff', '#c8d8ff', '#ffd0c8', '#d0f0d0', '#e6d0ff', '#ffe7b0', '#9aa0aa', '#d8c0a0']
export const SKIN_TONES = ['#ffffff', '#ffe9dc', '#f2d2bc', '#d9b08f', '#b5876a', '#8a6048']

// 원본 VRM 뼈 이름 매핑 (에셋 뼈대 → VRM 휴머노이드)
const VRM_MAP: Record<string, string> = {
  pelvis: 'hips', spine_01: 'spine', spine_02: 'chest', spine_03: 'upperChest', neck_01: 'neck', Head: 'head',
  clavicle_l: 'leftShoulder', upperarm_l: 'leftUpperArm', lowerarm_l: 'leftLowerArm', hand_l: 'leftHand',
  clavicle_r: 'rightShoulder', upperarm_r: 'rightUpperArm', lowerarm_r: 'rightLowerArm', hand_r: 'rightHand',
  thigh_l: 'leftUpperLeg', calf_l: 'leftLowerLeg', foot_l: 'leftFoot', ball_l: 'leftToes',
  thigh_r: 'rightUpperLeg', calf_r: 'rightLowerLeg', foot_r: 'rightFoot', ball_r: 'rightToes',
  thumb_01_l: 'leftThumbMetacarpal', thumb_02_l: 'leftThumbProximal', thumb_03_l: 'leftThumbDistal',
  index_01_l: 'leftIndexProximal', index_02_l: 'leftIndexIntermediate', index_03_l: 'leftIndexDistal',
  middle_01_l: 'leftMiddleProximal', middle_02_l: 'leftMiddleIntermediate', middle_03_l: 'leftMiddleDistal',
  ring_01_l: 'leftRingProximal', ring_02_l: 'leftRingIntermediate', ring_03_l: 'leftRingDistal',
  pinky_01_l: 'leftLittleProximal', pinky_02_l: 'leftLittleIntermediate', pinky_03_l: 'leftLittleDistal',
  thumb_01_r: 'rightThumbMetacarpal', thumb_02_r: 'rightThumbProximal', thumb_03_r: 'rightThumbDistal',
  index_01_r: 'rightIndexProximal', index_02_r: 'rightIndexIntermediate', index_03_r: 'rightIndexDistal',
  middle_01_r: 'rightMiddleProximal', middle_02_r: 'rightMiddleIntermediate', middle_03_r: 'rightMiddleDistal',
  ring_01_r: 'rightRingProximal', ring_02_r: 'rightRingIntermediate', ring_03_r: 'rightRingDistal',
  pinky_01_r: 'rightLittleProximal', pinky_02_r: 'rightLittleIntermediate', pinky_03_r: 'rightLittleDistal',
}

export const GRIP = { rx: Math.PI / 2, ry: 0, rz: 0, x: -0.08, y: -0.03, z: 0.05 }
// 왼손 물건 자세 (방패, 활은 따로)
export const GRIP_L = { rx: Math.PI / 2, ry: 0, rz: 0, x: 0.08, y: -0.03, z: 0.05 }
export const SHIELD = { rx: 0, ry: Math.PI / 2, rz: 0, x: 0.02, y: 0.06, z: 0 }
export const BOW = { rx: Math.PI / 2, ry: 0, rz: 0, x: 0.06, y: -0.02, z: 0.03 }

const tmpQ = new THREE.Quaternion()
const tmpV = new THREE.Vector3()

// T자 자세 기준의 뼈 방향을 한 번만 계산해 둔다 (무기, 종족 장식, VRM 변환에 씀)
let tposeCache: Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }> | null = null
function tpose(): Map<string, { q: THREE.Quaternion; p: THREE.Vector3 }> {
  if (tposeCache) return tposeCache
  const rig = SkeletonUtils.clone(getSync('anims-1.glb').scene)
  const clip = clipSync('A_TPose')
  if (clip) {
    const mx = new THREE.AnimationMixer(rig)
    mx.clipAction(clip).play()
    mx.update(0)
  }
  rig.updateMatrixWorld(true)
  tposeCache = new Map()
  rig.traverse(n => {
    tposeCache!.set(n.name, { q: n.getWorldQuaternion(new THREE.Quaternion()), p: n.getWorldPosition(new THREE.Vector3()) })
  })
  return tposeCache
}

// 뼈에 붙이되, T자 자세 기준으로 "모델 공간" 방향을 쓰게 하는 받침
// (호출할 때 모델이 T자 자세이고 루트가 회전 없이 원점에 있어야 한다)
function socket(bone: THREE.Object3D) {
  const g = new THREE.Group()
  bone.updateWorldMatrix(true, false)
  g.quaternion.copy(bone.getWorldQuaternion(new THREE.Quaternion())).invert()
  bone.add(g)
  return g
}

function stdMat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts })
}

export class Avatar {
  root = new THREE.Group()
  private model: THREE.Object3D | null = null
  private bones = new Map<string, THREE.Bone>()
  private mixer: THREE.AnimationMixer | null = null
  private actions = new Map<string, THREE.AnimationAction>()
  private current: THREE.AnimationAction | null = null
  private weaponKind: WeaponKind | null = null
  private weaponR: THREE.Object3D | null = null
  private weaponL: THREE.Object3D | null = null
  private extras: THREE.Object3D[] = []
  // 무기 궤적용 표시점 (날 밑동, 날 끝)
  marks: { R: [THREE.Object3D, THREE.Object3D] | null; L: [THREE.Object3D, THREE.Object3D] | null } = { R: null, L: null }
  private chestS: THREE.Object3D | null = null
  handR: THREE.Object3D | null = null
  private handL: THREE.Object3D | null = null
  private tail: THREE.Object3D | null = null
  private tailJoints: THREE.Group[] = []
  private wings: THREE.Group | null = null
  private flash = 0
  private flashMats: THREE.MeshStandardMaterial[] = []
  private dress: { accent: THREE.Color; hairColor: THREE.Color; hairStyle: number; f: boolean } | null = null
  private boneScale: [THREE.Bone, THREE.Vector3][] = []
  private legLift = 0
  private blinkT = 3
  vrm: VRM | null = null
  private vrmClips = new Map<string, THREE.AnimationClip>()
  anim: Anim = 'idle'
  height = 1.8
  scale = 1

  /** 뼈 찾기 (몬스터 장식을 뼈에 붙일 때) */
  bone(name: string) { return this.bones.get(name) ?? null }
  /** 맨손 괴물: 무기는 숨기고 동작만 그 무기 것으로 */
  hideWeapon() { if (this.weaponR) this.weaponR.visible = false; if (this.weaponL) this.weaponL.visible = false; for (const e of this.extras) e.visible = false }

  constructor(public look: Look, public race: RaceId) {
    this.build()
  }

  private build() {
    const look = this.look
    const preset = MODEL_PRESETS[look.model] ?? MODEL_PRESETS[0]
    const body = look.body ?? preset.body
    const outfit = look.style ?? preset.outfit
    const hairStyle = look.hairStyle ?? preset.hairStyle
    const base = SkeletonUtils.clone(getSync(CHAR_PARTS.heads[body]).scene)
    base.traverse(n => {
      if ((n as THREE.Bone).isBone) this.bones.set(n.name, n as THREE.Bone)
    })
    const skinTint = new THREE.Color(look.skin && look.skin.startsWith('#') ? look.skin : '#ffffff')
    const hairColor = new THREE.Color(look.hair || preset.hair)
    const browColor = new THREE.Color(look.brow || look.hair || preset.hair)
    const outfitTint = new THREE.Color(look.outfit && look.outfit.startsWith('#') ? look.outfit : '#ffffff')
    const face = look.face ?? {}

    // 몸통: 목 위(머리)만 남기고 나머지는 옷이 덮는다
    base.updateMatrixWorld(true)
    base.traverse(n => {
      const m = n as THREE.SkinnedMesh
      if (!m.isSkinnedMesh) return
      m.frustumCulled = false
      m.castShadow = true
      m.receiveShadow = true
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      m.material = mat
      if (/Eyebrows/i.test(m.name) || /Hair/.test(mat.name)) {
        deformFace(m, body, face, 'brows')
        mat.color.copy(browColor)
      } else if (/Eyes/i.test(m.name) || /Eyes/.test(mat.name)) {
        deformFace(m, body, face, 'eyes')
        if (look.eye && mat.map) mat.map = eyeTexture(mat.map, look.eye)
        if (look.eye?.glow) { mat.emissive = new THREE.Color(look.eye.color ?? '#3fc0c8'); mat.emissiveIntensity = 0.6; mat.emissiveMap = mat.map }
      } else {
        deformFace(m, body, face, 'head')
        if (hasMakeup(look.makeup) && mat.map) mat.map = skinTexture(m, mat.map, body, look.makeup!)
        mat.color.copy(skinTint)
        this.trimToHead(m)
        this.flashMats.push(mat)
      }
    })
    // 옷과 머리카락은 같은 뼈 이름으로 다시 묶는다. keep으로 고른 부위만 남긴다
    const attach = (path: string, tint: THREE.Color | ((name: string) => THREE.Color | null) | null, isHair = false, keep?: (name: string) => boolean) => {
      const part = SkeletonUtils.clone(getSync(path).scene)
      const drop: THREE.Object3D[] = []
      part.traverse(n => {
        const m = n as THREE.SkinnedMesh
        if (!m.isSkinnedMesh) return
        const nm = `${m.name} ${m.parent?.name ?? ''}`
        if (keep && !keep(nm)) { drop.push(m); return }
        const bones = m.skeleton.bones.map(b => this.bones.get(b.name) ?? b)
        m.bind(new THREE.Skeleton(bones, m.skeleton.boneInverses), m.bindMatrix)
        m.frustumCulled = false
        m.castShadow = true
        m.receiveShadow = true
        const mat = (m.material as THREE.MeshStandardMaterial).clone()
        m.material = mat
        const t = typeof tint === 'function' ? tint(nm) : tint
        if (isHair) mat.color.copy(hairColor)
        else if (/Regular_(Male|Female)/.test(mat.name)) mat.color.copy(skinTint)
        else if (t) mat.color.copy(t)
        this.flashMats.push(mat)
      })
      for (const d of drop) d.removeFromParent()
      base.add(part)
    }
    // 부위별 옷: 상의·팔·하의·신발을 따로 고르고, 두건·어깨·허리띠·팔찌는 켜고 끈다
    const parts = { top: look.parts?.top ?? outfit, arms: look.parts?.arms ?? outfit, legs: look.parts?.legs ?? outfit, feet: look.parts?.feet ?? outfit }
    const ranger = outfit === 'ranger'
    const acc = { hood: !!look.acc?.hood || look.acc?.hat === 1, pauldron: look.acc?.pauldron ?? ranger, belt: look.acc?.belt ?? ranger, bracer: look.acc?.bracer ?? ranger }
    const slotOf = (nm: string) =>
      /Bracer/.test(nm) ? 'bracer' : /Belt/.test(nm) ? 'belt' : /Hood/.test(nm) ? 'hood' : /Pauldron/.test(nm) ? 'pauldron'
        : /_Arms/.test(nm) ? 'arms' : /_Body/.test(nm) ? 'top' : /_Legs/.test(nm) ? 'legs' : /_Feet/.test(nm) ? 'feet' : 'top'
    const C = look.colors ?? {}
    const colorOf = (slot: string) => {
      const c = slot === 'top' ? C.top : slot === 'arms' ? C.arms ?? C.top : slot === 'legs' ? C.legs : slot === 'feet' ? C.feet : C.acc
      return c ? new THREE.Color(c) : outfitTint
    }
    const accent = new THREE.Color(C.acc ?? C.top ?? '#8a3a3a')
    for (const src of ['peasant', 'ranger'] as OutfitSrc[]) {
      const keep = (nm: string) => {
        const sl = slotOf(nm)
        if (sl === 'top' || sl === 'arms' || sl === 'legs' || sl === 'feet') return parts[sl] === src
        return src === 'ranger' && acc[sl as 'hood']
      }
      const used = Object.values(parts).includes(src) || (src === 'ranger' && (acc.hood || acc.pauldron || acc.belt || acc.bracer))
      if (used) attach(CHAR_PARTS.outfits[src][body], (nm) => colorOf(slotOf(nm)), false, keep)
    }
    // 두건을 써도 머리카락은 보이게 (예전에는 숨겨서 대머리처럼 보였다)
    if (hairStyle < CHAR_PARTS.hair.length) attach(CHAR_PARTS.hair[hairStyle], null, true)
    if ((this.race === 'dwarf' || look.beard) && body === 'm') attach(CHAR_PARTS.beard, null, true)
    this.dress = { accent, hairColor, hairStyle, f: body === 'f' }

    let scale = look.height || 1
    if (this.race === 'dwarf') scale *= 0.84
    if (this.race === 'dragon') scale *= 1.06
    this.scale = scale
    base.scale.setScalar(scale)
    this.height = 1.78 * scale * (body === 'f' ? 0.95 : 1)
    this.model = base
    this.root.add(base)
    this.mixer = new THREE.AnimationMixer(base)
    // T자 자세로 잠깐 맞춘 뒤 받침을 단다
    const tp = clipSync('A_TPose')
    if (tp) { const a = this.mixer.clipAction(tp); a.play(); this.mixer.update(0); a.stop(); this.mixer.uncacheAction(tp) }
    base.updateMatrixWorld(true)
    this.handR = socket(this.bones.get('hand_r')!)
    this.handL = socket(this.bones.get('hand_l')!)
    this.chestS = socket(this.bones.get('spine_03')!)
    this.raceFeatures(hairColor, skinTint)
    this.accessories()
    this.bodySliders()
    this.play('idle', true)
  }

  // 목 아래 삼각형을 지워서 옷 밖으로 몸이 비치지 않게 한다
  private trimToHead(m: THREE.SkinnedMesh) {
    const neck = this.bones.get('neck_01')
    if (!neck) return
    const neckIdx = m.skeleton.bones.indexOf(neck)
    const neckBind = new THREE.Matrix4().copy(m.skeleton.boneInverses[neckIdx]).invert()
    const neckY = new THREE.Vector3().setFromMatrixPosition(neckBind).y
    const geo = m.geometry.clone()
    m.geometry = geo
    const pos = geo.attributes.position
    const v = new THREE.Vector3()
    const ys = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.bindMatrix); ys[i] = v.y }
    const idx = geo.index
    if (!idx) return
    const keep: number[] = []
    const cut = neckY - 0.02
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i), b = idx.getX(i + 1), c = idx.getX(i + 2)
      if (ys[a] > cut && ys[b] > cut && ys[c] > cut) keep.push(a, b, c)
    }
    geo.setIndex(keep)
  }

  // 모자·귀걸이·목 장식·묶은 머리
  private accessories() {
    const d = this.dress, a = this.look.acc
    if (!d || !a) return
    const head = this.bones.get('Head'), chest = this.bones.get('spine_03')
    if (!head) return
    const hs = socket(head)
    const top = 0.2 + (d.hairStyle === 1 ? 0.03 : d.hairStyle === 0 ? 0.012 : 0)
    if (a.hat && a.hat !== 1) hs.add(buildHat(a.hat, d.accent, top))
    if (a.ear) hs.add(buildEarrings(a.ear, d.accent))
    if (a.tie) hs.add(buildTie(a.tie, d.hairColor, top))
    if (a.deco && chest) { const cs = socket(chest); cs.add(buildDeco(a.deco, d.accent, d.f)) }
  }

  // 체형: 체격(너비), 어깨, 머리 크기, 다리 길이
  private bodySliders() {
    const b = this.look.bodyS
    if (!b || !this.model) return
    const build = 1 + (b.build ?? 0) * 0.12
    this.model.scale.x *= build
    this.model.scale.z *= build * 0.96 + 0.04
    const set = (name: string, v: THREE.Vector3) => { const bn = this.bones.get(name); if (bn) this.boneScale.push([bn, v]) }
    const head = 1 + (b.head ?? 0) * 0.1
    if (head !== 1) set('Head', new THREE.Vector3(head, head, head))
    const sh = 1 + (b.shoulder ?? 0) * 0.18
    if (sh !== 1) for (const s of ['l', 'r']) { set('clavicle_' + s, new THREE.Vector3(sh, 1, 1)); set('upperarm_' + s, new THREE.Vector3(1 / sh, 1, 1)) }
    const leg = 1 + (b.leg ?? 0) * 0.09
    if (leg !== 1) {
      for (const s of ['l', 'r']) { set('thigh_' + s, new THREE.Vector3(leg, 1, 1)); set('calf_' + s, new THREE.Vector3(leg, 1, 1)); set('foot_' + s, new THREE.Vector3(1 / leg / leg, 1, 1)) }
      this.legLift = (leg - 1) * 0.86
    }
    this.applyBoneScale()
  }
  private applyBoneScale() {
    for (const [bn, v] of this.boneScale) bn.scale.copy(v)
    if (this.model && !this.vrm) this.model.position.y = this.legLift * this.scale
  }

  private raceFeatures(hair: THREE.Color, skin: THREE.Color) {
    const head = this.bones.get('Head')
    const pelvis = this.bones.get('pelvis')
    const chest = this.bones.get('spine_03')
    if (!head || !pelvis) return
    const hs = socket(head)
    const hp = tpose().get('Head')!.p
    // 머리 기준 위치 (T자 자세, 모델 공간에서 머리뼈 = 목 위 시작점)
    const at = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); hs.add(o) }
    const skinMat = stdMat(0xf0c8a8); skinMat.color.multiply(skin)
    const hairMat = stdMat(hair.getHex(), { roughness: 0.8 })
    void hp
    if (this.race === 'elf') {
      // 엘프: 길고 뾰족한 귀, 이마의 은빛 잎 장식
      const inner = stdMat(0xe8a898, { roughness: 0.7 }); inner.color.multiply(skin)
      for (const sx of [-1, 1]) {
        const ear = elfEar({ len: 0.15, skin: skinMat, inner })
        ear.scale.x = sx
        ear.rotation.set(0.15, -sx * 0.55, sx * 0.42)
        at(ear, sx * 0.075, 0.095, -0.015)
      }
      const leafM = stdMat(0xd8e4e0, { roughness: 0.3, metalness: 0.7 })
      const gem = new THREE.MeshStandardMaterial({ color: 0x7affc8, emissive: 0x2ad89a, emissiveIntensity: 1.4 })
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.004, 5, 28, Math.PI * 1.15), leafM)
      band.rotation.set(-0.25, 0, Math.PI * -0.075 + Math.PI); band.scale.set(1, 0.92, 1)
      at(band, 0, 0.16, 0.0)
      const g0 = new THREE.Mesh(new THREE.OctahedronGeometry(0.012, 0), gem); g0.scale.y = 1.5
      at(g0, 0, 0.165, 0.098)
    }
    if (this.race === 'beast' || this.race === 'yokai') {
      // 여우·늑대 귀와 털 꼬리. 요괴(구미호 혈통)는 끝이 흰 꼬리가 셋이에요
      const yk = this.race === 'yokai'
      const furMat = stdMat(hair.getHex(), { roughness: 0.95 })
      const tipMat = stdMat(0xfbf8f2, { roughness: 0.95 })
      const innerMat = stdMat(0xe8a8a8, { roughness: 0.9 })
      for (const sx of [-1, 1]) {
        const ear = animalEar({ w: yk ? 0.085 : 0.08, h: yk ? 0.13 : 0.11, fur: furMat, inner: innerMat, pointy: yk ? 0.8 : 0.45 })
        ear.rotation.z = -sx * 0.32
        ear.rotation.y = sx * 0.25
        at(ear, sx * 0.058, 0.17, -0.015)
      }
      const t = new THREE.Group()
      const n = yk ? 3 : 1
      const joints: THREE.Group[] = []
      for (let k = 0; k < n; k++) {
        const side = k - (n - 1) / 2
        const tail = furTail({ len: yk ? 0.95 - Math.abs(side) * 0.1 : 0.75, thick: yk ? 0.125 : 0.1, fur: furMat, tip: tipMat, tipFrac: yk ? 0.28 : 0.18, curl: yk ? 1.2 : 0.9 })
        tail.root.rotation.z = side * 0.55
        tail.root.rotation.y = side * 0.2
        t.add(tail.root); joints.push(...tail.joints)
      }
      const ps = socket(pelvis)
      t.position.set(0, -0.03, -0.12)
      t.rotation.x = 1.2
      ps.add(t)
      this.tail = t
      this.tailJoints = joints
    }
    if (this.race === 'dragon' || this.race === 'yokai') {
      // 용인은 뒤로 크게 휜 검은 뿔, 요괴는 작고 붉은 뿔
      const dr = this.race === 'dragon'
      const hornMat = dr ? stdMat(0x2c2a2e, { roughness: 0.35, metalness: 0.25 }) : stdMat(0xc23a3a, { roughness: 0.45 })
      const ringMat = dr ? stdMat(0x6a5a40, { roughness: 0.5, metalness: 0.4 }) : undefined
      for (const sx of [-1, 1]) {
        const horn = curvedHorn({ len: dr ? 0.17 : 0.07, r: dr ? 0.024 : 0.016, curl: dr ? 1.9 : 0.6, out: sx * (dr ? 0.35 : 0.2), mat: hornMat, rings: ringMat })
        horn.rotation.set(dr ? -0.25 : -0.1, 0, -sx * 0.3)
        at(horn, sx * 0.05, 0.18, dr ? -0.005 : 0.02)
      }
    }
    if (this.race === 'dragon') {
      // 용 꼬리: 마디 여덟 개가 점점 가늘어지며 아래로 휘었다 끝이 살짝 들려요. 등에는 가시, 끝에는 지느러미
      const scale = stdMat(0x2f5a44, { roughness: 0.45, metalness: 0.15 })
      const belly = stdMat(0xc8b27a, { roughness: 0.7 })
      const spikeM = stdMat(0x1e2a24, { roughness: 0.4 })
      const root = new THREE.Group()
      let parent: THREE.Object3D = root
      const N = 8, L = 0.088
      const joints: THREE.Group[] = []
      for (let k = 0; k < N; k++) {
        const r = 0.07 * (1 - k / N) + 0.012
        const j = new THREE.Group()
        const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r, L * 0.6, 4, 10), scale); seg.position.y = -L / 2
        const bel = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.8, L * 0.55, 3, 8), belly); bel.position.set(0, -L / 2, r * 0.32); bel.scale.z = 0.6
        const sp = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, r * 1.2, 4), spikeM); sp.position.set(0, -L / 2, -r * 1.05); sp.rotation.x = -Math.PI / 2 - 0.5
        j.add(seg, bel, sp)
        j.rotation.x = k === 0 ? -0.35 : k < 5 ? -0.2 : 0.16 // 아래로 휘다가 끝은 들려요
        parent.add(j); joints.push(j)
        const next = new THREE.Group(); next.position.y = -L; j.add(next); parent = next
      }
      const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.quadraticCurveTo(0.07, -0.05, 0, -0.14); fin.quadraticCurveTo(-0.07, -0.05, 0, 0)
      const finM = new THREE.Mesh(new THREE.ShapeGeometry(fin), stdMat(0x3f7a5a, { side: THREE.DoubleSide, roughness: 0.5 })); finM.rotation.y = Math.PI / 2
      parent.add(finM)
      const ps = socket(pelvis)
      root.position.set(0, -0.02, -0.12); root.rotation.x = 2.0
      ps.add(root)
      this.tail = root
      this.tailJoints = joints
    }
    if (this.race === 'dwarf') {
      // 드워프: 수염에 금속 고리, 이마에 룬 새긴 머리띠
      const gold = stdMat(0xc89a40, { roughness: 0.35, metalness: 0.8 })
      if (!this.dress?.f) for (const [x, y] of [[-0.03, -0.015], [0.03, -0.015], [0, -0.045]] as const) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 10, 1, true), gold)
        at(ring, x, y, 0.105)
      }
      const rune = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.007, 5, 28, Math.PI), stdMat(0x5a4a3a, { roughness: 0.6, metalness: 0.5 }))
      rune.rotation.set(-0.15, 0, Math.PI); at(rune, 0, 0.14, 0.005)
      const stone = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), new THREE.MeshStandardMaterial({ color: 0xff9a40, emissive: 0xc05010, emissiveIntensity: 1.2 }))
      at(stone, 0, 0.145, 0.1)
    }
    if (this.race === 'dragon' && chest) {
      // 용인: 등에 접힌 작은 날개, 뺨의 비늘
      const boneM = stdMat(0x22302a, { roughness: 0.45 })
      const memM = stdMat(0x3a6a52, { roughness: 0.6, side: THREE.DoubleSide })
      const cs = socket(chest)
      const wings = new THREE.Group()
      for (const sx of [-1, 1]) {
        const w = dragonWing({ span: 0.42, bone: boneM, skin: memM })
        w.scale.x = sx
        w.rotation.set(0.25, -sx * 0.9, sx * 0.25)
        w.position.set(sx * 0.07, 0.06, -0.13)
        wings.add(w)
      }
      cs.add(wings)
      this.wings = wings
      const scaleM = stdMat(0x3f7a5a, { roughness: 0.4, metalness: 0.2 })
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
        const sc = new THREE.Mesh(new THREE.CircleGeometry(0.009, 6), scaleM)
        sc.rotation.y = sx * 1.25
        at(sc, sx * 0.083, 0.06 - k * 0.016, 0.03 - k * 0.006)
      }
    }
    if (this.race === 'machina') {
      // 기계인: 얼굴의 빛나는 이음선, 귀 대신 원형 장치, 등의 배열 장치, 가슴의 코어
      const glow = new THREE.MeshStandardMaterial({ color: 0x5ff0ff, emissive: 0x2fd0ff, emissiveIntensity: 2.2 })
      const metal = stdMat(0x8a94a4, { roughness: 0.3, metalness: 0.85 })
      const dark = stdMat(0x2a3038, { roughness: 0.4, metalness: 0.7 })
      for (const sx of [-1, 1]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.025, 20), metal); disc.rotation.z = Math.PI / 2
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 20), glow); ring.rotation.y = Math.PI / 2
        at(disc, sx * 0.09, 0.09, -0.01); at(ring, sx * 0.104, 0.09, -0.01)
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.07, 0.03), dark); fin.rotation.x = -0.5
        at(fin, sx * 0.095, 0.14, -0.035)
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.05, 0.004), glow); seam.rotation.z = sx * 0.2
        at(seam, sx * 0.05, 0.05, 0.095)
      }
      if (chest) {
        const cs = socket(chest)
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.032, 20), glow); core.position.set(0, 0.05, 0.145)
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 24), metal); rim.position.set(0, 0.05, 0.142)
        cs.add(core, rim)
        // 등: 동력 장치 (빛나는 분사구 두 개와 펼친 방열판)
        const pack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.08), dark); pack.position.set(0, 0.07, -0.16)
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.01), metal); plate.position.z = -0.045; pack.add(plate)
        const ln = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.14, 0.004), glow); ln.position.z = -0.052; pack.add(ln)
        for (const sx of [-1, 1]) {
          const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.07, 12), metal); noz.position.set(sx * 0.06, -0.14, -0.01)
          const fl = new THREE.Mesh(new THREE.CircleGeometry(0.024, 12), glow); fl.rotation.x = Math.PI / 2; fl.position.set(sx * 0.06, -0.176, -0.01)
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.2, 0.06), dark); fin.position.set(sx * 0.13, 0.04, 0); fin.rotation.z = -sx * 0.5
          const fg = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.16, 0.004), glow); fg.position.set(0, 0, -0.032); fin.add(fg)
          pack.add(noz, fl, fin)
        }
        cs.add(pack)
      }
    }
  }

  setWeapon(w: WeaponDef, lookIdx = 0) {
    this.weaponR?.removeFromParent()
    this.weaponL?.removeFromParent()
    for (const e of this.extras) e.removeFromParent()
    this.extras = []
    this.weaponR = this.weaponL = null
    this.weaponKind = w.kind
    const looks = WEAPON_LOOKS[w.kind]
    const look = looks[Math.min(lookIdx, looks.length - 1)] ?? looks[0]
    this.marks = { R: null, L: null }
    const mark = (o: THREE.Object3D): [THREE.Object3D, THREE.Object3D] => {
      o.updateMatrixWorld(true)
      const b = new THREE.Box3().setFromObject(o)
      const top = Math.max(0.1, b.max.y)
      const base = new THREE.Object3D(); base.position.y = top * 0.3
      const tip = new THREE.Object3D(); tip.position.y = top * 0.97
      o.add(base, tip)
      return [base, tip]
    }
    const place = (o: THREE.Object3D, p: { rx: number; ry: number; rz: number; x: number; y: number; z: number }) => {
      const g = new THREE.Group(); g.add(o)
      g.rotation.set(p.rx, p.ry, p.rz); g.position.set(p.x, p.y, p.z)
      return g
    }
    if (look.right) { const o = buildHeld(look.right); if (o) { this.marks.R = mark(o); this.weaponR = place(o, GRIP) } }
    if (look.left) {
      const o = buildHeld(look.left)
      if (o) {
        const m = look.left.model ?? ''
        if (!/shield|bow|spellbook/i.test(m) && look.left.proc !== 'talisman') this.marks.L = mark(o)
        this.weaponL = place(o, /shield/i.test(m) ? SHIELD : /bow/i.test(m) ? BOW : GRIP_L)
      }
    }
    this.attachWeapon()
    if (look.hands) {
      for (const side of ['r', 'l'] as const) {
        const o = buildHeld(look.hands)
        const hand = side === 'r' ? this.handR : this.handL
        if (!o || !hand) continue
        if (side === 'l') o.scale.x = -1
        hand.add(o)
        const base = new THREE.Object3D(); base.position.set(0.05, 0, 0)
        const tip = new THREE.Object3D(); tip.position.set(-0.16, 0.02, 0)
        o.add(base, tip)
        this.marks[side === 'r' ? 'R' : 'L'] = [base, tip]
        this.extras.push(o)
      }
    }
    if (look.back && this.chestS) {
      const o = buildHeld(look.back)
      if (o) { o.position.set(0.1, 0.02, -0.16); o.rotation.set(0.2, 0, 0.5); this.chestS.add(o); this.extras.push(o) }
    }
    this.play(this.anim, true)
  }

  private attachWeapon() {
    if (this.vrm) {
      const h = this.vrm.humanoid
      const r = h.getNormalizedBoneNode('rightHand')
      const l = h.getNormalizedBoneNode('leftHand')
      if (this.weaponR && r) r.add(this.weaponR)
      if (this.weaponL && l) l.add(this.weaponL)
      return
    }
    if (this.weaponR && this.handR) this.handR.add(this.weaponR)
    if (this.weaponL && this.handL) this.handL.add(this.weaponL)
  }

  // 동작 재생 (반복 동작이 아니면 한 번 하고 마지막 자세에 멈춤). 길이를 돌려준다.
  /** 적처럼 바깥에서 동작을 직접 섞을 때: 섞개와 (이름 → 동작) 목록 */
  rig(map: Record<string, Anim>) {
    const out = new Map<string, THREE.AnimationAction>()
    for (const [k, an] of Object.entries(map)) { const act = this.action(clipFor(an, this.weaponKind)); if (act) out.set(k, act) }
    return { mixer: this.mixer!, actions: out }
  }

  play(a: Anim, force = false, speed = 1): number {
    if (this.anim === a && !force && this.current) return this.current.getClip().duration
    this.anim = a
    const name = clipFor(a, this.weaponKind)
    const action = this.action(name)
    if (!action) return 0.5
    const loop = LOOP.has(a)
    action.reset()
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity)
    action.clampWhenFinished = !loop
    action.timeScale = speed
    action.enabled = true
    action.setEffectiveWeight(1)
    const fade = a === 'hit' || a.startsWith('attack') ? 0.08 : a === 'dead' ? 0.15 : 0.2
    if (this.current && this.current !== action) action.crossFadeFrom(this.current, fade, false)
    action.play()
    this.current = action
    return action.getClip().duration / speed
  }

  // 동작 원래 길이 (초)
  clipDuration(a: Anim) {
    const c = clipSync(clipFor(a, this.weaponKind))
    return c ? c.duration : 0.6
  }

  // 이동 속도에 맞춰 반복 동작의 빠르기를 맞춘다
  setLoopSpeed(s: number) { if (this.current && LOOP.has(this.anim)) this.current.timeScale = s }

  private action(name: string): THREE.AnimationAction | null {
    let a = this.actions.get(name)
    if (a) return a
    let clip: THREE.AnimationClip | undefined
    if (this.vrm) clip = this.vrmClip(name)
    else clip = clipSync(name)
    if (!clip || !this.mixer) return null
    a = this.mixer.clipAction(clip)
    this.actions.set(name, a)
    return a
  }

  hitFlash() { this.flash = 0.15 }

  // 머리 위치 (세계 좌표): 꾸미기 화면 카메라용
  headWorld(out: THREE.Vector3) {
    const h = this.vrm?.humanoid.getNormalizedBoneNode('head') ?? this.bones.get('Head')
    if (!h) return out.set(this.root.position.x, this.root.position.y + this.height * 0.92, this.root.position.z)
    h.getWorldPosition(out)
    return out
  }

  update(dt: number) {
    this.mixer?.update(dt)
    if (this.boneScale.length) this.applyBoneScale()
    if (this.flash > 0) {
      this.flash -= dt
      const on = this.flash > 0
      for (const m of this.flashMats) m.emissive.setRGB(on ? 0.6 : 0, on ? 0.1 : 0, on ? 0.1 : 0)
    }
    if (this.tail) {
      const tm = performance.now() / 1000
      if (this.tailJoints.length) this.tailJoints.forEach((j, k) => { const i = k % 9, w = Math.floor(k / 9); j.rotation.z = Math.sin(tm * 2.2 - i * 0.5 + w * 1.3) * (0.03 + i * 0.014) })
      else this.tail.rotation.z = Math.sin(tm * 2.5) * 0.18
    }
    if (this.wings) { const tm = performance.now() / 1000; this.wings.children.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (0.9 + Math.sin(tm * 1.6) * 0.06) }) }
    if (this.vrm) {
      // 저절로 눈 깜빡이기
      const em = this.vrm.expressionManager
      if (em) {
        this.blinkT -= dt
        const v = this.blinkT < 0 ? Math.max(0, 1 - Math.abs(this.blinkT + 0.08) / 0.08) : 0
        em.setValue('blink', v)
        if (this.blinkT < -0.16) this.blinkT = 2 + Math.random() * 4
      }
      this.vrm.update(dt)
    }
  }

  // ---------- VRM ----------
  // VRM 경량화 기준: 파일 25MB, 삼각형 7만 개, 텍스처 한 변 1024px (넘는 텍스처는 줄여요), 재질 32개
  static readonly VRM_LIMITS = { mb: 25, tris: 70000, tex: 1024, mats: 32 }
  async loadVrm(buf: ArrayBuffer) {
    const L = Avatar.VRM_LIMITS
    if (buf.byteLength > L.mb * 1024 * 1024) throw new Error(`VRM 파일이 너무 커요 (${(buf.byteLength / 1048576).toFixed(1)}MB, 최대 ${L.mb}MB)`)
    const loader = new GLTFLoader()
    loader.register(p => new VRMLoaderPlugin(p))
    const gltf = await loader.parseAsync(buf, '')
    const vrm = gltf.userData.vrm as VRM
    if (!vrm) throw new Error('VRM이 아니에요')
    // 삼각형·재질 수 검사, 큰 텍스처는 1024px로 줄이기
    let tris = 0
    const mats = new Set<THREE.Material>()
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const g = m.geometry
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mt)
    })
    if (tris > L.tris) throw new Error(`VRM 모델이 너무 무거워요 (삼각형 ${Math.round(tris / 1000)}천 개, 최대 ${L.tris / 1000}천 개). VRoid Studio의 '내보내기 → 폴리곤 수 줄이기'를 써 주세요`)
    if (mats.size > L.mats) throw new Error(`재질이 너무 많아요 (${mats.size}개, 최대 ${L.mats}개). VRoid Studio에서 '재질 합치기'를 켜 주세요`)
    for (const mt of mats) for (const v of Object.values(mt)) {
      const t = v as THREE.Texture
      const img = t?.isTexture ? (t.image as { width?: number; height?: number } & CanvasImageSource) : null
      if (!img?.width || !img.height || Math.max(img.width, img.height) <= L.tex) continue
      const k = L.tex / Math.max(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      t.image = c; t.needsUpdate = true
    }
    VRMUtils.removeUnnecessaryVertices(gltf.scene)
    VRMUtils.combineSkeletons(gltf.scene)
    VRMUtils.rotateVRM0(vrm)
    vrm.scene.traverse(o => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true })
    if (this.model) this.root.remove(this.model)
    this.model = vrm.scene
    this.vrm = vrm
    this.boneScale = []
    this.legLift = 0
    this.root.add(vrm.scene)
    // 너무 크거나 작은 모델은 사람 키(약 1.7m × 키 설정)에 맞춘다
    let box = new THREE.Box3().setFromObject(vrm.scene)
    const raw = box.max.y - box.min.y
    const want = 1.7 * (this.look.height || 1)
    if (raw > 0.1 && (raw < 1.2 || raw > 2.3 || Math.abs(this.look.height - 1) > 0.001)) {
      const k = raw < 1.2 || raw > 2.3 ? want / raw : (this.look.height || 1)
      vrm.scene.scale.multiplyScalar(k)
      vrm.scene.updateMatrixWorld(true)
      box = new THREE.Box3().setFromObject(vrm.scene)
    }
    this.height = box.max.y - box.min.y
    this.tail = null
    this.tailJoints = []
    // 종족 특징(귀·뿔·꼬리)을 VRM 뼈에도 붙인다
    const H = vrm.humanoid
    const raw2 = (n: string) => H.getRawBoneNode(n as never) as THREE.Bone | null
    const head = raw2('head'), hips = raw2('hips'), chest = raw2('upperChest') ?? raw2('chest')
    if (head && hips) {
      const saved = this.bones
      this.bones = new Map([['Head', head], ['pelvis', hips], ...(chest ? [['spine_03', chest] as [string, THREE.Bone]] : [])])
      const hc = new THREE.Color(this.look.hair || '#3b2a20'), sc = new THREE.Color(this.look.skin && this.look.skin.startsWith('#') ? this.look.skin : '#ffffff')
      try { this.raceFeatures(hc, sc) } catch { /* 뼈가 이상하면 건너뜀 */ }
      this.bones = saved
    }
    this.blinkT = 2 + Math.random() * 3
    this.mixer = new THREE.AnimationMixer(vrm.scene)
    this.actions.clear()
    this.current = null
    this.attachWeapon()
    this.play(this.anim, true)
  }

  // 에셋 동작을 VRM 뼈대에 맞게 바꾼다 (T자 자세 기준으로 세계 회전 차이를 옮김)
  private vrmClip(name: string): THREE.AnimationClip | undefined {
    const vrm = this.vrm!
    const cached = this.vrmClips.get(name)
    if (cached) return cached
    const src = clipSync(name)
    if (!src) return undefined
    const rig = SkeletonUtils.clone(getSync('anims-1.glb').scene)
    const mx = new THREE.AnimationMixer(rig)
    mx.clipAction(src).play()
    const T = tpose()
    const nodes = new Map<string, THREE.Object3D>()
    rig.traverse(n => nodes.set(n.name, n))
    const isV0 = vrm.meta?.metaVersion === '0'
    const fps = 30
    const frames = Math.max(2, Math.ceil(src.duration * fps) + 1)
    const times = new Float32Array(frames)
    const used = Object.entries(VRM_MAP).filter(([s, v]) => nodes.has(s) && vrm.humanoid.getNormalizedBoneNode(v as any))
    const qv = new Map<string, Float32Array>(used.map(([, v]) => [v, new Float32Array(frames * 4)]))
    const hipsPos = new Float32Array(frames * 3)
    const vHips = vrm.humanoid.getNormalizedBoneNode('hips')!
    const vHipsY = vHips.getWorldPosition(new THREE.Vector3()).y - vrm.scene.position.y
    const sHipsY = T.get('pelvis')!.p.y
    const ratio = vHipsY / Math.max(0.01, sHipsY)
    const world = new Map<string, THREE.Quaternion>()
    const parentOf = (v: string): string | null => {
      let n = vrm.humanoid.getNormalizedBoneNode(v as any)?.parent
      while (n) {
        const hit = used.find(([, vv]) => vrm.humanoid.getNormalizedBoneNode(vv as any) === n)
        if (hit) return hit[1]
        n = n.parent
      }
      return null
    }
    const parents = new Map(used.map(([, v]) => [v, parentOf(v)]))
    for (let f = 0; f < frames; f++) {
      const t = Math.min(src.duration, f / fps)
      times[f] = t
      mx.setTime(t)
      rig.updateMatrixWorld(true)
      world.clear()
      for (const [s, v] of used) {
        const n = nodes.get(s)!
        const w = n.getWorldQuaternion(new THREE.Quaternion())
        const rest = T.get(s)!.q
        world.set(v, w.multiply(tmpQ.copy(rest).invert()))
      }
      for (const [, v] of used) {
        const w = world.get(v)!
        const p = parents.get(v)
        const local = p ? tmpQ.copy(world.get(p)!).invert().multiply(w) : w.clone()
        const arr = qv.get(v)!
        if (isV0) { local.x = -local.x; local.z = -local.z }
        arr.set([local.x, local.y, local.z, local.w], f * 4)
      }
      const pel = nodes.get('pelvis')!.getWorldPosition(tmpV)
      const px = (pel.x - T.get('pelvis')!.p.x) * ratio, pz = (pel.z - T.get('pelvis')!.p.z) * ratio
      hipsPos.set([isV0 ? -px : px, vHipsY + (pel.y - sHipsY) * ratio, isV0 ? -pz : pz], f * 3)
    }
    const tracks: THREE.KeyframeTrack[] = []
    for (const [v, arr] of qv) {
      const node = vrm.humanoid.getNormalizedBoneNode(v as any)!
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, arr))
    }
    tracks.push(new THREE.VectorKeyframeTrack(`${vHips.name}.position`, times, hipsPos))
    const clip = new THREE.AnimationClip(name, src.duration, tracks)
    this.vrmClips.set(name, clip)
    return clip
  }

  dispose() {
    this.mixer?.stopAllAction()
    this.root.removeFromParent()
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene)
  }
}
