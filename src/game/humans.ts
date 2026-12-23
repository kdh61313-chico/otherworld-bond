// 사람 적: 기사·산적·사교도·해적을 주인공과 같은 사람 비율 몸으로 만들어요
// (옷·투구·망토·무기를 적마다 다르게 입혀요)
import * as THREE from 'three'
import { Avatar, type Anim } from '../char/avatar'
import type { EnemyKind, WeaponDef, WeaponKind } from '../data'
import type { Look } from '../save'

type EAnim = 'idle' | 'walk' | 'run' | 'attack' | 'heavy' | 'hit' | 'dead' | 'roar'

interface HumanSpec {
  body: 'm' | 'f'
  style: 'peasant' | 'ranger'
  weapon: WeaponKind
  look?: number // 무기 모양 번호
  hat: number // 9 기사 투구, 10 복면 두건, 11 뿔 투구, 12 가면 두건, 3 마법사 모자 ...
  top: string; legs: string; feet: string; acc: string
  deco?: number // 5 기사 망토, 2 짧은 망토, 4 어깨 두름
  pauldron?: boolean
  beard?: boolean
  skin?: string
  hair?: string
  hairStyle?: number
  attack?: Anim
  heavy?: Anim
}

const S: Partial<Record<EnemyKind, HumanSpec>> = {
  // 기사 계열
  duelist: { body: 'm', style: 'ranger', weapon: 'light', look: 2, hat: 0, top: '#d8dce8', legs: '#4a4a5a', feet: '#2a2420', acc: '#3a5aa8', deco: 2, hairStyle: 2 },
  darkknight: { body: 'm', style: 'ranger', weapon: 'shield', look: 1, hat: 9, top: '#4a4a56', legs: '#2a2a32', feet: '#1a1a1e', acc: '#7a1a24', deco: 5, pauldron: true },
  greatknight: { body: 'm', style: 'ranger', weapon: 'heavy', look: 1, hat: 9, top: '#5a5060', legs: '#2a2630', feet: '#1a1a1e', acc: '#4a2a6a', deco: 5, pauldron: true },
  // 산적 계열
  bandit: { body: 'm', style: 'peasant', weapon: 'light', look: 0, hat: 10, top: '#7a6048', legs: '#4a3a2a', feet: '#3a2a1a', acc: '#5a3a24', beard: true, deco: 4 },
  banditchief: { body: 'm', style: 'ranger', weapon: 'heavy', look: 0, hat: 11, top: '#6a4a34', legs: '#3a2a20', feet: '#2a1e16', acc: '#8a2a1a', beard: true, deco: 4, pauldron: true, hairStyle: 0, attack: 'attack2', heavy: 'slam' },
  crossbowman: { body: 'm', style: 'ranger', weapon: 'crossbow', look: 0, hat: 10, top: '#6a5a44', legs: '#3a3026', feet: '#2a2016', acc: '#4a3a2a', attack: 'cast', heavy: 'cast' },
  berserker: { body: 'm', style: 'peasant', weapon: 'heavy', look: 2, hat: 11, top: '#9a7a5a', legs: '#4a3020', feet: '#2a1e16', acc: '#a03a2a', beard: true, skin: '#e8c8a8', hair: '#8a3a1a', deco: 4, attack: 'attack3', heavy: 'spin' },
  raider: { body: 'm', style: 'ranger', weapon: 'dual', look: 1, hat: 11, top: '#5a6a44', legs: '#3a3a26', feet: '#2a2416', acc: '#6a8a3a', beard: true, skin: '#b5876a', heavy: 'spin' },
  assassin: { body: 'f', style: 'ranger', weapon: 'dual', look: 0, hat: 12, top: '#2a2a36', legs: '#1e1e28', feet: '#141418', acc: '#2a2a3a', heavy: 'dash' },
  // 사교도
  cultist: { body: 'm', style: 'peasant', weapon: 'book', look: 1, hat: 12, top: '#4a3a5a', legs: '#2a2234', feet: '#1a1620', acc: '#3a2a4a', deco: 2, attack: 'cast', heavy: 'cast2' },
  warlock: { body: 'f', style: 'peasant', weapon: 'staff', look: 2, hat: 3, top: '#3a2050', legs: '#24142e', feet: '#18101e', acc: '#6a2a9a', deco: 2, attack: 'cast', heavy: 'cast2' },
  // 해적
  smuggler: { body: 'm', style: 'peasant', weapon: 'light', look: 1, hat: 10, top: '#e0d8c8', legs: '#3a3a4a', feet: '#2a2016', acc: '#2a2a2a', beard: true, hairStyle: 3 },
  corsair: { body: 'f', style: 'ranger', weapon: 'light', look: 3, hat: 4, top: '#8a2a2a', legs: '#2a2a34', feet: '#2a1e16', acc: '#c8a040', hairStyle: 0, hair: '#1a1410' },
  captain: { body: 'm', style: 'ranger', weapon: 'heavy', look: 3, hat: 7, top: '#2a2a4a', legs: '#1e1e28', feet: '#1a1410', acc: '#c8a040', beard: true, deco: 5, pauldron: true, hair: '#1a1410', attack: 'attack2', heavy: 'slam' },
  morg: { body: 'm', style: 'ranger', weapon: 'heavy', look: 4, hat: 12, top: '#3a3448', legs: '#1e1a26', feet: '#141018', acc: '#5a2a8a', deco: 5, pauldron: true, attack: 'attack2', heavy: 'slam' },
}

/** 사람 비율로 바꾼 적 (보스는 키를 덜 키워요) */
export const HUMAN_HEIGHT: Partial<Record<EnemyKind, number>> = { banditchief: 2.25, captain: 2.3, morg: 2.35, greatknight: 2.0, berserker: 1.98 }
export const isHuman = (k: EnemyKind) => !!S[k]

export function buildHuman(kind: EnemyKind, height: number) {
  const s = S[kind]!
  const look: Look = {
    model: 0, body: s.body, style: s.style, hairStyle: s.hairStyle ?? (s.body === 'f' ? 1 : 3), beard: !!s.beard,
    hair: s.hair ?? '#2a221d', skin: s.skin ?? '#f2d2bc', outfit: s.top, height: height / 1.78 / (s.body === 'f' ? 0.95 : 1),
    acc: { hat: s.hat, deco: s.deco ?? 0, pauldron: !!s.pauldron, belt: true, bracer: s.style === 'ranger' },
    colors: { top: s.top, arms: s.top, legs: s.legs, feet: s.feet, acc: s.acc },
  }
  const av = new Avatar(look, 'human')
  const w: WeaponDef = { name: '', kind: s.weapon, range: 2, speed: 1, power: 1 }
  av.setWeapon(w, s.look ?? 0)
  const map: Record<EAnim, Anim> = { idle: 'combat', walk: 'walk', run: 'run', attack: s.attack ?? 'attack1', heavy: s.heavy ?? 'heavy', hit: 'hit', dead: 'dead', roar: 'cheer' }
  const { mixer, actions } = av.rig(map)
  const mats: THREE.MeshStandardMaterial[] = []
  av.root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true; m.frustumCulled = false
    const cl = (mt: THREE.Material) => { const c = (mt as THREE.MeshStandardMaterial).clone(); if (c.isMeshStandardMaterial) mats.push(c); return c }
    m.material = Array.isArray(m.material) ? m.material.map(cl) : cl(m.material)
  })
  const g = new THREE.Group()
  g.add(av.root)
  return { g, mats, mixer, actions: actions as Map<EAnim, THREE.AnimationAction> }
}
