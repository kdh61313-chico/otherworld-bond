import * as THREE from 'three'
import { disposeSkeletons } from '../engine/dispose'
import { beastify, isBeast } from './beasts'
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getSync } from '../engine/assets'
import { src as kitSrc } from '../world/kit'
import { ENEMIES, ENEMY_LV, ENEMY_SHORT, BOSS_KINDS, type EnemyDef, type EnemyKind } from '../data'
const isBoss = (k: EnemyKind) => BOSS_KINDS.includes(k)
import { safeZoneAt } from '../world/terrain'
import type { World } from '../world/world'
import type { Effects } from './fx'
import { desertK, snowK, swampK, wasteK, volcanoK, jungleK, mushroomK, eastK } from '../world/continent'
import { PERF } from '../engine/perf'
import { buildHuman, isHuman, HUMAN_HEIGHT } from './humans'

/** 사냥 연구처럼 몬스터 종류에 따라 받는 피해를 바꾸는 곳 (game 이 채워요) */
export const dmgHooks = { mod: (_kind: string) => 1 }

export interface EnemyHost {
  bossEvent?(e: Enemy, kind: 'intro' | 'phase2' | 'phase3' | 'groggy' | 'perfect' | 'summon' | 'dead'): void
  bossCall?(text: string): void
  summon?(e: Enemy, kind: EnemyKind, n: number): void
  world: World
  fx: Effects
  playerPos: THREE.Vector3
  playerAlive(): boolean
  hurtPlayer(dmg: number, from: THREE.Vector3): void
  onKill(e: Enemy): void
  shake(amount: number): void
  isNight?(): boolean
}

type Shape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'sector'; x: number; z: number; r: number; yaw: number; arc: number }
  | { kind: 'rect'; x: number; z: number; yaw: number; len: number; w: number }

interface Attack { name: string; windup: number; shapes: Shape[]; dmg: number; decals: THREE.Mesh[]; t: number }

// 적 모델: 무료 에셋(늑대, 오크, 황소)에 색과 결정을 더해요
const MODEL: Record<EnemyKind, { file: string; height: number; tint?: number; clips: Record<string, string> }> = {
  wolf: { file: 'enemies/Wolf.glb', height: 1.15, clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack', heavy: 'Attack', hit: 'Idle_HitReact_Left', dead: 'Death', roar: 'Idle_2' } },
  mutant: { file: 'enemies/Orc.glb', height: 2.05, tint: 0xd2b4ff, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  boss: { file: 'enemies/Bull.glb', height: 3.4, tint: 0xb0b6c4, clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack_Headbutt', heavy: 'Attack_Kick', hit: 'Idle_HitReact_Left', dead: 'Death', roar: 'Idle_2' } },
  skeleton: { file: 'enemies/Skeleton_Minion.glb', height: 1.85, tint: 0xe6dccb, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '1H_Melee_Attack_Chop', heavy: '2H_Melee_Attack_Spin', hit: 'Hit_A', dead: 'Death_A', roar: 'Taunt' } },
  skknight: { file: 'enemies/Skeleton_Warrior.glb', height: 2.1, tint: 0xd8d0c4, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '1H_Melee_Attack_Chop', heavy: '2H_Melee_Attack_Spin', hit: 'Hit_A', dead: 'Death_A', roar: 'Taunt' } },
  yeti: { file: 'enemies/Orc.glb', height: 2.9, tint: 0xe8eef8, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  guardian: { file: 'enemies/Demon.glb', height: 4.6, tint: 0xd8bf86, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  // 3장: 검은 돛 밀수꾼들
  smuggler: { file: 'enemies/Henry.glb', height: 1.85, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Sword', heavy: 'Sword', hit: 'HitReact', dead: 'Death', roar: 'Jump' } },
  corsair: { file: 'enemies/Anne.glb', height: 1.78, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Sword', heavy: 'Sword', hit: 'HitReact', dead: 'Death', roar: 'Jump' } },
  captain: { file: 'enemies/Captain_Barbarossa.glb', height: 2.9, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Sword', heavy: 'Punch', hit: 'HitReact', dead: 'Death', roar: 'Jump' } },
  // ── 4장 ──
  cultist: { file: 'enemies/RPG_Mage.glb', height: 1.95, tint: 0x8e8aa6, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Spellcast_Shoot', heavy: 'Spellcast_Long', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  wraith: { file: 'enemies/Tribal.glb', height: 2.3, tint: 0xc4b8e8, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  morg: { file: 'enemies/Henry.glb', height: 2.7, tint: 0x5a5470, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', attack: 'Sword', heavy: 'Punch', hit: 'HitReact', dead: 'Death', roar: 'Jump' } },
  duelist: { file: 'enemies/RPG_Knight.glb', height: 1.95, tint: 0xd8e4ff, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', heavy: '1H_Melee_Attack_Stab', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  bandit: { file: 'enemies/RPG_Rogue.glb', height: 1.9, tint: 0x9a7a60, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Dualwield_Melee_Attack_Chop', heavy: 'Dualwield_Melee_Attack_Stab', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  banditchief: { file: 'enemies/RPG_Barbarian.glb', height: 2.9, tint: 0xa08a78, clips: { idle: '2H_Melee_Idle', walk: 'Walking_A', run: 'Running_A', attack: '2H_Melee_Attack_Chop', heavy: '2H_Melee_Attack_Spinning', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  assassin: { file: 'enemies/RPG_Rogue.glb', height: 1.88, tint: 0x707088, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Dualwield_Melee_Attack_Stab', heavy: 'Dualwield_Melee_Attack_Slice', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  colossus: { file: 'enemies/Orc.glb', height: 7.4, tint: 0x9a7ae6, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Walk', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  fox: { file: 'enemies/Fox.glb', height: 1.15, tint: 0xd07040, clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack', heavy: 'Attack', hit: 'Idle_HitReact_Left', dead: 'Death', roar: 'Idle_2' } },
  bison: { file: 'enemies/Bull.glb', height: 2.1, tint: 0xe0b080, clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', attack: 'Attack_Headbutt', heavy: 'Attack_Kick', hit: 'Idle_HitReact_Left', dead: 'Death', roar: 'Idle_2' } },
  skrogue: { file: 'enemies/Skeleton_Rogue.glb', height: 1.8, tint: 0xd8ccb8, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', hit: 'Hit_A', dead: 'Death_A', roar: 'Taunt', attack: '1H_Melee_Attack_Stab', heavy: '1H_Melee_Attack_Slice_Diagonal' } },
  skmage: { file: 'enemies/Skeleton_Mage.glb', height: 1.9, tint: 0xd0c8d8, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', hit: 'Hit_A', dead: 'Death_A', roar: 'Taunt', attack: 'Spellcast_Shoot', heavy: 'Spellcast_Raise' } },
  skullghost: { file: 'enemies/Ghost_Skull.glb', height: 2.1, tint: 0x9ab8a8, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  darkknight: { file: 'enemies/RPG_Knight.glb', height: 2.0, tint: 0x9090a4, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '1H_Melee_Attack_Chop', heavy: 'Block_Attack', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  greatknight: { file: 'enemies/RPG_Knight2H.glb', height: 2.1, tint: 0x8a7a90, clips: { idle: '2H_Melee_Idle', walk: 'Walking_A', run: 'Running_A', attack: '2H_Melee_Attack_Chop', heavy: '2H_Melee_Attack_Spin', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  berserker: { file: 'enemies/RPG_Barbarian.glb', height: 2.05, tint: 0xb8a890, clips: { idle: '2H_Melee_Idle', walk: 'Walking_A', run: 'Running_A', attack: '2H_Melee_Attack_Slice', heavy: '2H_Melee_Attack_Spinning', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  crossbowman: { file: 'enemies/RPG_Crossbow.glb', height: 1.85, tint: 0x8a7a6a, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: '2H_Ranged_Shoot', heavy: '2H_Ranged_Shoot', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  raider: { file: 'enemies/RPG_BarbarianDual.glb', height: 2.1, tint: 0x8ab070, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Dualwield_Melee_Attack_Chop', heavy: 'Dualwield_Melee_Attack_Slice', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  warlock: { file: 'enemies/RPG_Mage.glb', height: 1.95, tint: 0x6a4a8a, clips: { idle: 'Idle', walk: 'Walking_A', run: 'Running_A', attack: 'Spellcast_Shoot', heavy: 'Spellcast_Long', hit: 'Hit_A', dead: 'Death_A', roar: 'Cheer' } },
  devourer: { file: 'enemies/Demon.glb', height: 9.5, tint: 0x3a2a4a, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  tendril: { file: 'enemies/Squidle.glb', height: 4.4, tint: 0x4a2a5a, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  behemoth: { file: 'enemies/Dragon_Evolved.glb', height: 6.4, tint: 0x5a4a6a, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  frostgiant: { file: 'enemies/Yeti.glb', height: 7.2, clips: {} },
  sandwyrm: { file: 'enemies/Dragon_Evolved.glb', height: 7.4, tint: 0xc8a060, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  snowyeti: { file: 'enemies/Yeti.glb', height: 2.7, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Walk', attack: 'CharacterArmature|Bite_Front', heavy: 'CharacterArmature|Jump', hit: 'CharacterArmature|HitRecieve', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  sporeking: { file: 'enemies/Mushroom_King.glb', height: 2.6, tint: 0x9a7a9a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  fiend: { file: 'enemies/Blue_Demon.glb', height: 2.4, tint: 0xa05a6a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  golem: { file: 'enemies/Goleling.glb', height: 3.2, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  drake: { file: 'enemies/Dragon_Evolved.glb', height: 2.8, tint: 0x7a5a5a, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  orcbrute: { file: 'enemies/Orc_Enemy.glb', height: 2.3, tint: 0x8a9a6a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Walk', attack: 'CharacterArmature|Bite_Front', heavy: 'CharacterArmature|Jump', hit: 'CharacterArmature|HitRecieve', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  squid: { file: 'enemies/Squidle.glb', height: 2.1, tint: 0x6a7aa8, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  spikeblob: { file: 'enemies/Green_Spiky_Blob.glb', height: 1.5, tint: 0x9ad04a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Walk', attack: 'CharacterArmature|Bite_Front', heavy: 'CharacterArmature|Jump', hit: 'CharacterArmature|HitRecieve', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  toadman: { file: 'enemies/Frog.glb', height: 2.1, tint: 0x6a8a5a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Run', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Weapon', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  bat: { file: 'enemies/Glub.glb', height: 2.1, tint: 0x5a4a6a, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
  mushbrute: { file: 'enemies/Mushnub_Evolved.glb', height: 2.2, tint: 0xa07a7a, clips: { idle: 'CharacterArmature|Idle', walk: 'CharacterArmature|Walk', run: 'CharacterArmature|Walk', attack: 'CharacterArmature|Bite_Front', heavy: 'CharacterArmature|Jump', hit: 'CharacterArmature|HitRecieve', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Jump' } },
  phantom: { file: 'enemies/Ghost.glb', height: 2.2, tint: 0x9aa8c8, clips: { idle: 'CharacterArmature|Flying_Idle', walk: 'CharacterArmature|Flying_Idle', run: 'CharacterArmature|Fast_Flying', attack: 'CharacterArmature|Punch', heavy: 'CharacterArmature|Headbutt', hit: 'CharacterArmature|HitReact', dead: 'CharacterArmature|Death', roar: 'CharacterArmature|Headbutt' } },
}
for (const [k, h] of Object.entries(HUMAN_HEIGHT)) MODEL[k as EnemyKind].height = h!
const PIRATES: EnemyKind[] = ['smuggler', 'corsair', 'captain', 'morg']
// 회색 가면 (결사원과 부단장 얼굴에 씌워요)
function maskMesh(size: number) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 80
  const c = cv.getContext('2d')!
  c.fillStyle = '#b8b6bc'; c.beginPath(); c.ellipse(32, 40, 28, 37, 0, 0, Math.PI * 2); c.fill()
  c.fillStyle = '#121018'; c.beginPath(); c.ellipse(21, 34, 7, 4, 0.3, 0, Math.PI * 2); c.ellipse(43, 34, 7, 4, -0.3, 0, Math.PI * 2); c.fill()
  c.strokeStyle = '#6a3ab0'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(32, 6); c.lineTo(32, 24); c.stroke()
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
  const m = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.18, Math.PI * 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }))
  return m
}
const TAGS = new Map<string, THREE.Mesh>()
/** 체력바 위 이름표 (같은 이름은 한 번만 그려요) */
function nameTag(lv: string, name: string, rank: Rank = 'normal') {
  const key = lv + name + rank
  const hit = TAGS.get(key)
  if (hit) return hit.clone()
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64
  const c = cv.getContext('2d')!
  c.font = '600 34px "Nanum Myeongjo", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
  const txt = `${lv}  ${name}`
  c.lineWidth = 7; c.strokeStyle = 'rgba(10,6,4,0.85)'; c.strokeText(txt, 256, 34)
  const w = c.measureText(txt).width, lw = c.measureText(lv + '  ').width
  c.fillStyle = '#ffd88a'; c.textAlign = 'left'; c.fillText(lv, 256 - w / 2, 34)
  c.fillStyle = rank === 'rare' ? '#d8a8ff' : rank === 'elite' ? '#ffd060' : '#f4ece0'; c.fillText(name, 256 - w / 2 + lw, 34)
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }))
  m.renderOrder = 11
  TAGS.set(key, m)
  return m.clone()
}
type EAnim = 'idle' | 'walk' | 'run' | 'attack' | 'heavy' | 'hit' | 'dead' | 'roar'

// 몬스터 가장자리 빛: 어두운 배경에서도 윤곽이 또렷해요
function rimLight(m: THREE.MeshStandardMaterial, k: number) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += vec3(1.0, 0.92, 0.82) * rim * ${k.toFixed(2)}; }`)
  }
  m.customProgramCacheKey = () => 'rim' + k
}
// 바위 살갗: 세계 좌표 잡음으로 금이 가고, 금 사이가 빛나요
function rockSkin(m: THREE.MeshStandardMaterial) {
  const sc = (m.userData.rockScale = { value: 1 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRockS = sc
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nuniform float uRockS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockP = position * uRockS;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRockP;
        float rk_h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float rk_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(rk_h(i), rk_h(i+vec3(1,0,0)), f.x), mix(rk_h(i+vec3(0,1,0)), rk_h(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(rk_h(i+vec3(0,0,1)), rk_h(i+vec3(1,0,1)), f.x), mix(rk_h(i+vec3(0,1,1)), rk_h(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rk = rk_n(vRockP * 3.0) * 0.6 + rk_n(vRockP * 9.0) * 0.4;
        diffuseColor.rgb *= 0.65 + rk * 0.6;
        float crack = 1.0 - smoothstep(0.0, 0.05, abs(rk_n(vRockP * 4.5) - 0.5));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= crack * 0.9;')
  }
  m.customProgramCacheKey = () => 'rock'
}

// 변이 핏줄: 살갗 위로 맥박치듯 빛나는 보랏빛 핏줄이 퍼져 있어요
const veinTime = { value: 0 }
export function tickEnemyFx(t: number) { veinTime.value = t }
function veinSkin(m: THREE.MeshStandardMaterial, color: number, k: number, gray = false) {
  const sc = (m.userData.rockScale = { value: 1 })
  m.emissive = new THREE.Color(color); m.emissiveIntensity = 1
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRockS = sc; sh.uniforms.uT = veinTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\nuniform float uRockS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockP = position * uRockS;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRockP; uniform float uT;
        float vn_h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float vn_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(vn_h(i), vn_h(i+vec3(1,0,0)), f.x), mix(vn_h(i+vec3(0,1,0)), vn_h(i+vec3(1,1,0)), f.x), f.y),
                     mix(mix(vn_h(i+vec3(0,0,1)), vn_h(i+vec3(1,0,1)), f.x), mix(vn_h(i+vec3(0,1,1)), vn_h(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${gray ? 'diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * 1.45 * vec3(0.8, 0.86, 0.96);' : ''}
        float vn = vn_n(vRockP * 5.0) * 0.65 + vn_n(vRockP * 13.0) * 0.35;
        float vein = 1.0 - smoothstep(0.0, 0.045, abs(vn - 0.5));
        diffuseColor.rgb *= 0.75 + vn_n(vRockP * 2.0) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.35, vein);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float pulse = 0.55 + 0.45 * sin(uT * 3.0 + vRockP.y * 4.0);
          float rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance = totalEmissiveRadiance * vein * pulse * ${k.toFixed(2)} + vec3(0.6, 0.45, 0.9) * rim * 0.3; }`)
  }
  m.customProgramCacheKey = () => 'vein' + color + k + gray
}
// 무서운 눈: 흰자는 검붉게, 눈동자는 빛나게
const EYES: Partial<Record<EnemyKind, number>> = { behemoth: 0xff40c0, orcbrute: 0xff5020, squid: 0x40ffd0, spikeblob: 0xd0ff30, toadman: 0xffd030, bat: 0xff3060, mushbrute: 0xff6a30, phantom: 0x80c0ff, fiend: 0xff3020, sporeking: 0xd0ff40, golem: 0xffa030, snowyeti: 0x6ad8ff, fox: 0xffc040, skullghost: 0x60ffa0, skmage: 0xc060ff, skrogue: 0x50ffd0, drake: 0xff6020, mutant: 0xff3a5a, yeti: 0x6ad8ff, wolf: 0xffb020, colossus: 0xff40ff, guardian: 0xffc040, wraith: 0xb070ff, skeleton: 0x50ffd0, skknight: 0x60b0ff, boss: 0xff5020 }
const VEINS: Partial<Record<EnemyKind, [number, number, number]>> = { behemoth: [0xc050ff, 2.6, 0x4a4058], mutant: [0xb050ff, 2.2, 0x5a4a68], yeti: [0x60c8ff, 1.8, 0xd8e0ee], boss: [0xff6a30, 1.4, 0x8a8a96] }

// 새 보스는 비슷한 보스의 공격 패턴을 빌려 써요 (이름표와 기술 이름은 따로)
const PATTERN: Partial<Record<EnemyKind, EnemyKind>> = { frostgiant: 'colossus', sandwyrm: 'behemoth' }

export function buildModel(kind: EnemyKind) {
  const spec = MODEL[kind]
  if (isHuman(kind)) return buildHuman(kind, spec.height)
  const gltf = getSync(spec.file)
  const model = SkeletonUtils.clone(gltf.scene)
  const mats: THREE.MeshStandardMaterial[] = []
  model.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true
    m.receiveShadow = true
    m.frustumCulled = false
    const cl = (mt: THREE.Material) => {
      const c = (mt as THREE.MeshStandardMaterial).clone()
      if (spec.tint && !/Eye|Teeth|Tongue|Mouth/.test(c.name)) c.color.multiply(new THREE.Color(spec.tint))
      // 환경맵이 없어서 금속 재질은 까맣게 보여요: 금속감은 조금만
      c.metalness = Math.min(c.metalness, isBoss(kind) && /Main/.test(c.name) ? 0.25 : 0.1)
      c.roughness = Math.max(c.roughness, 0.5)
      // 거신: 살갗을 금 간 바위로, 틈새로 보랏빛 결정 기운이 새어 나와요
      const eye = EYES[kind]
      if (eye !== undefined && /Eye_White/.test(c.name)) { c.color.set(0x14060a); c.roughness = 0.3; c.emissive = new THREE.Color(eye).multiplyScalar(0.25); c.emissiveIntensity = 1 }
      else if (eye !== undefined && /Eye_Black|Eyes_Black/.test(c.name)) { c.color.set(eye); c.emissive = new THREE.Color(eye); c.emissiveIntensity = 3.5 }
      else if (eye !== undefined && /^Glow$/.test(c.name)) { c.color.set(eye); c.emissive = new THREE.Color(eye); c.emissiveIntensity = 3 }
      else if (kind === 'golem' && /Main|Secondary/.test(c.name)) { c.color.set(/Main/.test(c.name) ? 0x7a7268 : 0x4a443e); c.roughness = 0.95; c.metalness = 0; c.emissive = new THREE.Color(0xff7a20); c.emissiveIntensity = 0.6; rockSkin(c) }
      else if (kind === 'colossus' && !/Eye/.test(c.name)) { c.color.set(0x6a625a); c.roughness = 0.95; c.metalness = 0; c.emissive = new THREE.Color(0x9a4aff); c.emissiveIntensity = 1; rockSkin(c) }
      else if (VEINS[kind] && /Hair/.test(c.name)) c.color.set(kind === 'yeti' ? 0xdfe6f0 : 0x1a1420)
      else if (VEINS[kind] && /Main|Secondary/.test(c.name)) { const [vc, vk, base] = VEINS[kind]!; if (kind === 'yeti') c.color.set(0xffffff); else c.color.multiply(new THREE.Color(base)); veinSkin(c, vc, vk, kind === 'yeti') }
      else if (kind === 'wolf' && /Main/.test(c.name)) { c.color.multiplyScalar(0.55); rimLight(c, 0.25) }
      else rimLight(c, isBoss(kind) ? 0.55 : 0.35)
      mats.push(c)
      return c
    }
    m.material = Array.isArray(m.material) ? m.material.map(cl) : cl(m.material)
  })
  // 키에 맞춰 크기를 맞춰요
  // 뼈대에 붙은 모델은 뼈 변환까지 적용해서 실제 크기를 재요
  model.updateMatrixWorld(true)
  const box = new THREE.Box3()
  model.traverse((o) => {
    const sm = o as THREE.SkinnedMesh
    if (!sm.isSkinnedMesh) { if ((o as THREE.Mesh).isMesh) box.expandByObject(o); return }
    sm.skeleton.update()
    sm.computeBoundingBox()
    box.union(sm.boundingBox!.clone().applyMatrix4(sm.matrixWorld))
  })
  const h = box.max.y - box.min.y
  const g = new THREE.Group()
  const k = spec.height / Math.max(0.01, h)
  model.scale.multiplyScalar(k)
  {
    model.updateMatrixWorld(true)
    model.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return
      let ws = me.getWorldScale(new THREE.Vector3()).x
      if (kind !== 'colossus') { me.geometry.computeBoundingBox(); const gh = me.geometry.boundingBox!.max.y - me.geometry.boundingBox!.min.y; ws = spec.height / Math.max(0.001, gh) }
      for (const mt of [me.material].flat() as THREE.MeshStandardMaterial[]) if (mt.userData.rockScale) mt.userData.rockScale.value = ws
    })
  }
  model.position.y = -box.min.y * k
  g.add(model)
  if (isBeast(kind)) beastify(kind, model, spec.height)
  // 차원문 기운을 받은 적은 몸에 보랏빛 결정이 돋아요
  if (kind === 'guardian') {
    // 수호자: 몸에 금빛 룬이 떠 있어요
    const rune = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 2.2, roughness: 0.3 })
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 20), rune)
      const a = (i / 6) * Math.PI * 2
      c.position.set(Math.cos(a) * 1.2, spec.height * 0.62 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.2)
      c.userData.orbit = a
      g.add(c)
    }
  } else if (PIRATES.includes(kind)) {
    // 오른손에 해적 칼 (손가락 뼈의 부모가 손이에요)
    let hand: THREE.Object3D | null = null
    model.traverse((o) => { if (!hand && /Middle1\.R|Index1\.R/.test(o.name)) hand = o.parent })
    if (hand) {
      const h = hand as THREE.Object3D
      const blade = kitSrc('harbor.glb', kind === 'captain' || kind === 'morg' ? 'Weapon_Sword_2' : 'Weapon_Cutlass').clone(true)
      const bb = new THREE.Box3().setFromObject(blade)
      const size = bb.getSize(new THREE.Vector3())
      const len = Math.max(size.x, size.y, size.z)
      g.updateMatrixWorld(true)
      const ws = h.getWorldScale(new THREE.Vector3()).x
      const want = kind === 'captain' || kind === 'morg' || kind === 'banditchief' ? 1.6 : 0.95
      blade.scale.setScalar(want / Math.max(0.01, len * ws))
      // 칼자루가 손에, 칼날은 손등 쪽 앞을 향하게
      blade.rotation.set(Math.PI / 2, 0, 0)
      blade.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; (o as THREE.Mesh).frustumCulled = false } })
      h.add(blade)
    }
    // 가면 결사: 머리뼈에 회색 가면을 씌워요
    if (kind === 'cultist' || kind === 'morg' || kind === 'assassin') {
      let head: THREE.Object3D | null = null
      model.traverse((o) => { if (!head && /^Head$|Head$/i.test(o.name) && !/Top|End/.test(o.name)) head = o })
      if (head) {
        const hd = head as THREE.Object3D
        const ws = hd.getWorldScale(new THREE.Vector3()).x || 1
        const mk = maskMesh(0.17 / ws)
        mk.position.set(0, 0.12 / ws, 0.06 / ws)
        hd.add(mk)
      }
    }
  } else if (kind === 'mutant' || kind === 'yeti') {
    // 변이체·설인: 등뼈와 어깨, 팔을 뚫고 결정 가시가 돋아요 (뼈에 붙어서 같이 움직여요)
    const crystal = new THREE.MeshStandardMaterial({ color: kind === 'yeti' ? 0xa8e4ff : 0xc58cff, emissive: kind === 'yeti' ? 0x2a8ad0 : 0x7a2fd0, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.1, flatShading: true })
    const bones: THREE.Object3D[] = []
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o) })
    const find = (re: RegExp) => bones.find((b) => re.test(b.name))
    model.updateMatrixWorld(true)
    const spike = (bone: THREE.Object3D | undefined, n: number, len: number, dir: THREE.Vector3, spread: number) => {
      if (!bone) return
      const ws = bone.getWorldScale(new THREE.Vector3()).x || 1
      for (let i = 0; i < n; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(len * 0.22 / ws, len / ws, 5), crystal)
        c.geometry.translate(0, len / ws / 2, 0)
        const d = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.5, (Math.random() - 0.5) * spread)).normalize()
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
        c.position.set((Math.random() - 0.5) * 0.12 / ws, (i / n) * 0.18 / ws, (Math.random() - 0.5) * 0.1 / ws)
        c.scale.multiplyScalar(0.7 + Math.random() * 0.6)
        c.castShadow = true; c.frustumCulled = false
        bone.add(c)
      }
    }
    const big = kind === 'yeti' ? 2.2 : 1.6
    spike(find(/Spine2|Chest|UpperChest/i) ?? find(/Spine1/i), 5, 0.38 * big, new THREE.Vector3(0, 0.4, -1), 0.9)
    spike(find(/^Spine$|Spine1/i), 3, 0.28 * big, new THREE.Vector3(0, 0.2, -1), 0.8)
    spike(find(/Shoulder\.?L|UpperArm\.?L|Arm\.?L/i), 2, 0.3 * big, new THREE.Vector3(0, 1, -0.3), 0.7)
    spike(find(/Shoulder\.?R|UpperArm\.?R|Arm\.?R/i), 2, 0.3 * big, new THREE.Vector3(0, 1, -0.3), 0.7)
    spike(find(/LowerArm\.?L|Forearm\.?L/i), 2, 0.2 * big, new THREE.Vector3(0, 0.3, -1), 0.8)
    spike(find(/LowerArm\.?R|Forearm\.?R/i), 2, 0.2 * big, new THREE.Vector3(0, 0.3, -1), 0.8)
    spike(find(/^Head$|Head$/i), 2, 0.22 * big, new THREE.Vector3(0, 1, -0.5), 0.6)
  } else if (kind === 'boss' || kind === 'colossus' || kind === 'behemoth' || kind === 'devourer') {
    const crystal = new THREE.MeshStandardMaterial({ color: 0xc58cff, emissive: 0x7a2fd0, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.1 })
    const n = kind === 'boss' ? 7 : kind === 'behemoth' || kind === 'devourer' ? 16 : 9
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(kind === 'boss' ? 0.22 : kind === 'colossus' ? 0.4 : kind === 'behemoth' || kind === 'devourer' ? 0.7 : 0.1, 0), crystal)
      const a = (i / n) * Math.PI - Math.PI / 2
      if (kind === 'boss') c.position.set(Math.sin(a) * 0.35, spec.height * 0.92 + Math.cos(a) * 0.12, -0.9 + i * 0.28)
      else if (kind === 'behemoth' || kind === 'devourer') { c.position.set(Math.sin(a) * 1.1, spec.height * (0.55 + (i % 4) * 0.08), -0.9 - (i % 3) * 0.35); c.scale.set(1, 1.8 + (i % 3) * 0.5, 1); c.rotation.x = -0.5 }
      else if (kind === 'colossus') c.position.set(Math.sin(a) * 1.3, spec.height * 0.74 + Math.cos(a) * 0.5, -0.7 - Math.abs(Math.cos(a)) * 0.2)
      else c.position.set(Math.sin(a) * 0.32, spec.height * 0.78 + Math.cos(i) * 0.08, -0.18)
      c.scale.y = 2.4
      c.rotation.set((Math.random() - 0.5) * 0.6, 0, Math.sin(a) * 0.5)
      c.castShadow = true
      g.add(c)
    }
  }
  // 거신: 어깨와 팔, 등에 큰 바윗덩이가 붙어 있어요
  if (kind === 'colossus') {
    const rockM = new THREE.MeshStandardMaterial({ color: 0x5a544e, roughness: 1, flatShading: true })
    const glow = new THREE.MeshStandardMaterial({ color: 0xc58cff, emissive: 0x8a3aff, emissiveIntensity: 2, roughness: 0.2 })
    const bones: Record<string, THREE.Object3D> = {}
    model.traverse((o) => { if ((o as THREE.Bone).isBone) bones[o.name] = o })
    const find = (re: RegExp) => Object.values(bones).find((b) => re.test(b.name))
    const stick = (bone: THREE.Object3D | undefined, size: number, off: THREE.Vector3, gem = false) => {
      if (!bone) return
      const ws = bone.getWorldScale(new THREE.Vector3()).x || 1
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(size / ws, 0), rockM)
      r.position.copy(off).divideScalar(ws); r.rotation.set(Math.random() * 3, Math.random() * 3, 0); r.scale.y = 0.8
      r.castShadow = true; r.frustumCulled = false
      bone.add(r)
      if (gem) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.5 / ws, 0), glow); c.scale.y = 2.6; c.position.copy(r.position).add(new THREE.Vector3(0, size * 0.7 / ws, 0)); c.frustumCulled = false; bone.add(c) }
    }
    model.updateMatrixWorld(true)
    stick(find(/Shoulder\.?L|UpperArm\.?L|LeftShoulder|Arm\.?L/i), 0.9, new THREE.Vector3(0, 0.3, 0), true)
    stick(find(/Shoulder\.?R|UpperArm\.?R|RightShoulder|Arm\.?R/i), 0.9, new THREE.Vector3(0, 0.3, 0), true)
    stick(find(/LowerArm\.?L|Forearm\.?L|LeftForeArm/i), 0.7, new THREE.Vector3(0, 0.2, 0))
    stick(find(/LowerArm\.?R|Forearm\.?R|RightForeArm/i), 0.7, new THREE.Vector3(0, 0.2, 0))
    stick(find(/Spine2|Chest|Spine1/i), 1.1, new THREE.Vector3(0, 0.2, -0.5), true)
    stick(find(/^Head$|Head$/i), 0.55, new THREE.Vector3(0, 0.35, 0), true)
  }
  const mixer = new THREE.AnimationMixer(model)
  const actions = new Map<EAnim, THREE.AnimationAction>()
  for (const [key, name] of Object.entries(spec.clips)) {
    const clip = gltf.animations.find((c) => c.name === name)
    if (clip) actions.set(key as EAnim, mixer.clipAction(clip))
  }
  return { g, mats, mixer, actions }
}

// 보스가 큰 기술을 쓸 때 화면에 뜨는 기술 이름
const CALL: Record<string, Record<string, string>> = {
  any: { quake: '대지 진동', crystals: '결정 폭우', charge: '돌진', slam: '내려찍기', runes: '균열' },
  boss: { charge: '뿔 돌진', rocks: '바위 비' },
  guardian: { breath: '태양의 숨결', runes: '룬 기둥', slam: '수호자의 심판', charge: '날개 돌격' },
  captain: { tentacle: '심해의 손', cannon: '함포 사격', spin: '폭풍 칼날', charge: '돌격' },
  morg: { masks: '가면 무도회', hex: '저주 문양', cross: '십자 베기', charge: '그림자 돌진' },
  colossus: { crystals: '결정 비', rocks: '바위 던지기', quake: '대지 진동', slam: '거신의 주먹' },
  banditchief: { leap: '도약 내려찍기', spin: '회오리 도끼', call: '두목의 호령', cleave: '두 동강' },
  behemoth: { runes: '결정 균열', crystals: '결정 감옥', quake: '포효', charge: '성벽 부수기' },
  frostgiant: { crystals: '얼음 창 비', rocks: '빙산 던지기', quake: '눈사태', slam: '빙하 내려찍기' },
  sandwyrm: { runes: '모래 소용돌이', crystals: '모래 감옥', quake: '땅울림', charge: '모래 밑 돌진' },
  devourer: { crystals: '삼키기', breath: '공허의 숨결', tentacle: '촉수 소환', runes: '차원 균열' },
}
const telegraphMat = () => new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })

// ───── 야생 몬스터 변종: 사는 곳에 따라 이름·색·능력이 달라요. 가끔 정예와 희귀 몬스터가 섞여 나와요 ─────
type Variant = { pre: string; tint: number; glow?: number; hp: number; atk: number; spd: number }
const VARIANTS: Record<string, Variant> = {
  snow: { pre: '서리', tint: 0xd8ecff, glow: 0x4aa8ff, hp: 1.15, atk: 1, spd: 0.95 },
  desert: { pre: '모래바람', tint: 0xf0d8a8, hp: 1, atk: 1.12, spd: 1.08 },
  swamp: { pre: '늪지', tint: 0x8aa070, glow: 0x50e070, hp: 1.2, atk: 0.95, spd: 0.92 },
  volcano: { pre: '잿불', tint: 0xff9a78, glow: 0xff4a10, hp: 1.1, atk: 1.25, spd: 1 },
  jungle: { pre: '맹독', tint: 0xa8e088, glow: 0x9aff30, hp: 1, atk: 1.15, spd: 1.12 },
  waste: { pre: '결정', tint: 0xc8a8ff, glow: 0xa050ff, hp: 1.25, atk: 1.1, spd: 1 },
  mushroom: { pre: '포자', tint: 0xe0b0d0, glow: 0xff60d0, hp: 1.1, atk: 1.05, spd: 0.95 },
  east: { pre: '흑풍', tint: 0x9a90a0, hp: 1.05, atk: 1.1, spd: 1.05 },
}
const RARE_TITLES = ['외눈박이', '피눈물', '천 년 묵은', '잿빛 군주', '폭풍을 부르는', '굶주린', '저주받은', '은빛 갈기', '부러진 뿔', '검은 심장', '달을 삼킨', '백 번 죽은']
function biomeTag(x: number, z: number): string | null {
  if (volcanoK(x, z) > 0.5) return 'volcano'
  if (jungleK(x, z) > 0.5) return 'jungle'
  if (mushroomK(x, z) > 0.5) return 'mushroom'
  if (wasteK(x, z) > 0.4) return 'waste'
  if (desertK(x, z) > 0.5) return 'desert'
  if (snowK(x, z) > 0.5) return 'snow'
  if (swampK(x, z) > 0.5) return 'swamp'
  if (eastK(x, z) > 0.5) return 'east'
  return null
}
export type Rank = 'normal' | 'elite' | 'rare'

export class Enemy {
  lodAcc = 0
  def: EnemyDef
  root = new THREE.Group()
  private model: THREE.Group
  private mixer: THREE.AnimationMixer
  private actions: Map<EAnim, THREE.AnimationAction>
  private cur: EAnim | null = null
  hp: number
  maxHp: number
  pos: THREE.Vector3
  home: THREE.Vector3
  homeSafe = false
  yaw = 0
  state: 'idle' | 'chase' | 'windup' | 'recover' | 'charge' | 'dead' | 'roar' | 'groggy' = 'idle'
  private timer = 0
  private wanderTarget = new THREE.Vector3()
  private attack: Attack | null = null
  private phase = 0
  private flash = 0
  private bar: THREE.Group
  private barFill: THREE.Mesh
  lv = 1
  private hurtT = 0
  slow = 0
  stun = 0
  private stunFx: THREE.Object3D | null = null
  dead = false
  removeT = 0
  phase2 = false
  phase3 = false
  // 그로기 게이지: 보스를 계속 때리거나 완벽 회피하면 차올라요. 가득 차면 잠시 쓰러져요
  stagger = 0
  groggyT = 0
  introDone = false
  get isBoss() { return isBoss(this.def.kind) }
  // 페이즈가 오를수록 공격이 빨라져요
  tempo() { return this.phase3 ? 0.62 : this.phase2 ? 0.8 : 1 }
  addStagger(n: number) {
    if (!isBoss(this.def.kind) || this.dead || this.groggyT > 0) return
    this.stagger = Math.min(100, this.stagger + n)
    if (this.stagger >= 100) {
      this.clearAttack(); this.chain.length = 0
      this.state = 'groggy'
      this.groggyT = 5
      this.anim('hit')
      this.host.fx.ring(this.pos, 0xffe070, 8, 0.6)
      this.host.shake(0.4)
      this.host.bossEvent?.(this, 'groggy')
    }
  }
  private chargeDir = new THREE.Vector3()
  private chargeHit = false
  private mats: THREE.MeshStandardMaterial[] = []
  knock = new THREE.Vector3()
  id: number
  static nextId = 1

  rank: Rank = 'normal'
  /** 밤에 나타난 몬스터: 더 사납고 보상도 커요 */
  night = false
  /** 그믐달 사냥감: 밤에만 나오는 희귀 몬스터 */
  moon = false
  // 한꺼번에 덤비지 않게: 동시에 공격 준비할 수 있는 일반 적 수를 제한해요
  static windups = 0
  private holdsToken = false
  private reactT = 0 // 맞고 움찔하는 동안
  private glint = false // 공격 직전 번뜩임을 보였는지
  private strafeDir = Math.random() < 0.5 ? 1 : -1
  private strafeT = 0
  private breakHits = 0 // 정예는 두 번 끊어야 공격이 멈춰요
  private fling = 0 // 쓰러질 때 날아가는 시간
  // 보스 연속 공격: 한 공격이 끝나면 곧바로 이어지는 다음 공격들
  private chain: (() => void)[] = []
  private chainCalled = false
  private combo(steps: (() => void)[]) { this.chain = steps.slice(1); steps[0]() }
  /** 플레이어를 쫓아가며 차례로 터지는 폭격 */
  private barrage(name: string, n: number, gap: number, dmg: number, r: number, first = 1.0) {
    const one = (w: number) => () => { const p = this.host.playerPos; this.startAttack(name, w, dmg, [{ kind: 'circle', x: p.x, z: p.z, r }]) }
    this.combo([one(first), ...Array.from({ length: n - 1 }, () => one(gap))])
  }
  private aura: THREE.Mesh | null = null
  /** 현상 수배 몬스터면 그 수배 id */
  bounty?: string
  constructor(kind: EnemyKind, pos: THREE.Vector3, private host: EnemyHost, level = 1, wild = false, named?: Named) {
    this.id = Enemy.nextId++
    this.def = { ...ENEMIES[kind] }
    let variant: Variant | null = null, grow = 1
    if (wild && !isBoss(kind)) {
      const tag = biomeTag(pos.x, pos.z)
      variant = tag ? VARIANTS[tag] : null
      const short = ENEMY_SHORT[kind] ?? this.def.name
      if (variant) { this.def.name = `${variant.pre} ${short}`; this.def.hp *= variant.hp; this.def.atk *= variant.atk; this.def.speed *= variant.spd }
      const night = !!host.isNight?.()
      this.night = night
      if (night) { this.def.hp *= 1.15; this.def.atk *= 1.12; this.def.xp *= 1.3 }
      const roll = Math.random()
      if (night && roll < 0.006) {
        this.rank = 'rare'; this.moon = true; grow = 1.5
        this.def.name = `그믐달의 ${short}`
        this.def.hp *= 6.5; this.def.atk *= 1.7; this.def.xp *= 12; this.def.scale *= grow
      } else if (roll < (night ? 0.02 : 0.012)) {
        this.rank = 'rare'; grow = 1.45
        this.def.name = `${RARE_TITLES[(Math.random() * RARE_TITLES.length) | 0]} ${short}`
        this.def.hp *= 6; this.def.atk *= 1.6; this.def.xp *= 10; this.def.scale *= grow
      } else if (roll < (night ? 0.11 : 0.08)) {
        this.rank = 'elite'; grow = 1.25
        this.def.name = `정예 ${this.def.name}`
        this.def.hp *= 3.2; this.def.atk *= 1.35; this.def.xp *= 4; this.def.scale *= grow
      }
      this.def.hp = Math.round(this.def.hp); this.def.atk = Math.round(this.def.atk); this.def.xp = Math.round(this.def.xp)
    }
    if (named) {
      this.rank = 'rare'; grow = named.grow ?? 1.55; this.bounty = named.id
      this.def.name = named.name; this.def.hp = Math.round(this.def.hp * named.hp); this.def.atk = Math.round(this.def.atk * named.atk); this.def.xp *= 14; this.def.scale *= grow
    }
    // 들판 몬스터는 원래 레벨 기준 체력을 지역 레벨에 맞춰 늘리거나 줄여요 (너무 오래 때리지 않게)
    const lvMul = wild && !isBoss(kind) ? Math.max(0.5, (1 + (level - 1) * 0.12) / (1 + ((ENEMY_LV[kind] ?? 1) - 1) * 0.12)) : 1 + (level - 1) * 0.15
    this.maxHp = this.hp = Math.round(this.def.hp * lvMul)
    this.pos = pos.clone()
    this.home = pos.clone()
    this.homeSafe = !!safeZoneAt(pos.x, pos.z)
    const { g, mats, mixer, actions } = buildModel(kind)
    this.model = g
    this.mats = mats
    this.mixer = mixer
    this.actions = actions
    if (variant) for (const m of mats) {
      if (/Eye/.test(m.name)) continue
      m.color.lerp(m.color.clone().multiply(new THREE.Color(variant.tint)), 0.7)
      if (variant.glow && m.emissive.getHex() === 0) { m.emissive.set(variant.glow); m.emissiveIntensity = 0.12 }
    }
    if (grow !== 1) {
      g.scale.multiplyScalar(grow)
      // 정예는 금빛, 희귀는 보랏빛 기운이 발밑에서 피어올라요
      const col = this.moon ? 0x8ad0ff : this.rank === 'rare' ? 0xb060ff : 0xffc040
      this.aura = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.25, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
      this.aura.rotation.x = -Math.PI / 2; this.aura.position.y = 0.06; this.aura.scale.setScalar(this.def.scale * 1.2)
      this.root.add(this.aura)
      for (const m of mats) if (!/Eye/.test(m.name)) { m.emissive.lerp(new THREE.Color(col), 0.5); m.emissiveIntensity = Math.max(m.emissiveIntensity, 0.18) }
    }
    // 밤의 몬스터는 눈이 푸르게 빛나요
    if (this.night) for (const m of mats) if (/Eye/.test(m.name)) { m.emissive = new THREE.Color(this.moon ? 0x9ae0ff : 0x5aa8ff); m.emissiveIntensity = this.moon ? 4 : 2.2 }
    this.root.add(g)
    for (const m of mats) m.userData.baseEm = m.emissive.clone()
    this.anim('idle')
    mixer.update(Math.random() * 2)
    // 머리 위 체력바
    this.bar = new THREE.Group()
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.12), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthTest: false }))
    this.barFill = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.08), new THREE.MeshBasicMaterial({ color: 0xe2483b, depthTest: false }))
    this.barFill.position.z = 0.001
    bg.renderOrder = this.barFill.renderOrder = 10
    this.bar.add(bg, this.barFill)
    // 이름표: 레벨과 이름
    this.lv = Math.max(level, ENEMY_LV[kind] ?? 1)
    const tag = nameTag(`Lv.${this.lv}`, this.def.name, this.rank)
    tag.position.y = 0.24
    this.bar.add(tag)
    this.bar.position.y = MODEL[kind].height * grow + 0.35
    this.bar.visible = false
    if (!isBoss(kind)) this.root.add(this.bar)
    this.root.position.copy(this.pos)
    host.world.group.parent?.add(this.root)
    this.wanderTarget.copy(this.home)
  }

  // 동작 바꾸기 (한 번만 하는 동작은 마지막 자세에서 멈춰요)
  private anim(a: EAnim, dur = 0) {
    const act = this.actions.get(a)
    if (!act) return
    const once = a === 'attack' || a === 'heavy' || a === 'dead' || a === 'hit'
    if (this.cur === a && !once) return
    const prev = this.cur ? this.actions.get(this.cur) : null
    act.reset()
    act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    act.clampWhenFinished = once
    act.timeScale = dur > 0 ? act.getClip().duration / dur : 1
    act.play()
    if (prev && prev !== act) act.crossFadeFrom(prev, a === 'dead' ? 0.1 : 0.2, false)
    this.cur = a
  }

  get radius() { return 0.6 * this.def.scale }
  get alive() { return !this.dead }

  takeDamage(dmg: number, from: THREE.Vector3, knock = 1) {
    if (this.dead) return
    dmg *= dmgHooks.mod(this.def.kind)
    if (this.groggyT > 0) dmg *= 1.6
    this.hp -= dmg
    if (isBoss(this.def.kind)) this.addStagger(1.2 + (dmg / this.maxHp) * 180)
    this.flash = 0.12
    this.hurtT = 8
    if (!isBoss(this.def.kind)) {
      const d = this.pos.clone().sub(from).setY(0).normalize().multiplyScalar(4 * knock)
      this.knock.add(d)
      if (this.hp > 0 && this.state === 'windup' && knock >= 1.4 && this.rank !== 'rare') {
        // 마무리 일격이나 큰 기술은 공격 준비를 끊어요 (정예는 두 번)
        if (++this.breakHits >= (this.rank === 'elite' ? 2 : 1)) {
          this.breakHits = 0
          this.clearAttack(); this.state = 'recover'; this.timer = 0.9; this.model.position.z = 0
          this.anim('hit', 0.45); this.reactT = 0.45
          this.host.fx.number(this.pos.clone().setY(this.pos.y + 2.3 * this.def.scale), '끊김!', 'info')
          this.host.fx.ring(this.pos, 0xfff0c0, 1.6, 0.3)
        }
      } else if (this.hp > 0 && this.state !== 'windup' && this.state !== 'charge' && this.reactT <= 0.1) {
        this.anim('hit', 0.32); this.reactT = 0.32
      }
    }
    if (this.state === 'idle') this.state = 'chase'
    if (this.hp <= 0) this.die()
    else if (isBoss(this.def.kind) && !this.phase2 && this.hp < this.maxHp / 2) {
      this.phase2 = true
      this.clearAttack(); this.chain.length = 0
      this.state = 'roar'
      this.timer = 1.6
      this.host.fx.ring(this.pos, 0xff5a3a, 14, 0.8)
      this.host.shake(0.6)
      this.host.bossEvent?.(this, 'phase2')
    } else if (isBoss(this.def.kind) && !this.phase3 && this.hp < this.maxHp / 4) {
      // 광폭화: 몸이 붉게 달아오르고 훨씬 빨라져요
      this.phase3 = true
      if (this.groggyT <= 0) { this.clearAttack(); this.chain.length = 0; this.state = 'roar'; this.timer = 1.4 }
      this.def.speed *= 1.3
      for (const m of this.mats) { m.emissive?.setHex(0xff2010); m.userData.baseEm = m.emissive.clone(); m.emissiveIntensity = Math.max(m.emissiveIntensity, 0.35) }
      this.host.fx.pillar(this.pos, 0xff3018, 12, 2.2, 0.9)
      this.host.fx.ring(this.pos, 0xff2010, 18, 1)
      this.host.shake(0.9)
      this.host.bossEvent?.(this, 'phase3')
    }
  }

  private die() {
    this.chain.length = 0
    if (isBoss(this.def.kind)) this.host.bossEvent?.(this, 'dead')
    this.dead = true
    this.state = 'dead'
    this.clearAttack()
    this.removeT = 2.8
    this.anim('dead')
    this.bar.visible = false
    if (!isBoss(this.def.kind)) { this.fling = Math.min(0.55, 0.2 + this.knock.length() * 0.03); this.knock.multiplyScalar(1.6) }
    this.host.fx.burst(this.pos.clone().setY(this.pos.y + 1), this.def.kind === 'wolf' ? 0xd9a0ff : 0xc07aff, 1.6 * this.def.scale)
    this.host.onKill(this)
  }

  private clearAttack() {
    if (this.attack) for (const d of this.attack.decals) { d.removeFromParent(); d.geometry.dispose() }
    this.attack = null
    if (this.holdsToken) { this.holdsToken = false; Enemy.windups = Math.max(0, Enemy.windups - 1) }
  }

  private startAttack(name: string, windup: number, dmg: number, shapes: Shape[]) {
    const decals: THREE.Mesh[] = []
    for (const s of shapes) {
      let geo: THREE.BufferGeometry
      if (s.kind === 'circle') geo = new THREE.CircleGeometry(s.r, 32)
      else if (s.kind === 'sector') geo = new THREE.CircleGeometry(s.r, 24, s.yaw - Math.PI / 2 - s.arc / 2, s.arc)
      else { geo = new THREE.PlaneGeometry(s.w, s.len); geo.translate(0, s.len / 2, 0) }
      const m = new THREE.Mesh(geo, telegraphMat())
      m.rotation.order = 'YXZ'
      if (s.kind === 'rect') m.rotation.set(-Math.PI / 2, s.yaw + Math.PI, 0)
      else m.rotation.set(-Math.PI / 2, 0, 0)
      m.position.set(s.x, this.host.world.groundAt(s.x, s.z) + 0.08, s.z)
      m.renderOrder = 2
      this.host.world.group.parent?.add(m)
      decals.push(m)
    }
    this.attack = { name, windup, shapes, dmg, decals, t: 0 }
    this.state = 'windup'
    if (isBoss(this.def.kind) && windup >= 0.9 && !this.chainCalled) { const c = CALL[this.def.kind]?.[name] ?? CALL.any[name]; if (c) this.host.bossCall?.(c) }
    this.chainCalled = this.chain.length > 0
    this.glint = false
    if (!isBoss(this.def.kind) && !this.holdsToken) { this.holdsToken = true; Enemy.windups++ }
    // 내려치기나 돌 던지기는 큰 동작, 나머지는 기본 공격 동작
    this.anim(/slam|rock|stomp|heavy|smash|quake|crystals|masks|cross|dive/.test(name) ? 'heavy' : 'attack', windup + 0.35)
  }

  private inShape(s: Shape, p: THREE.Vector3) {
    const dx = p.x - s.x, dz = p.z - s.z
    if (s.kind === 'circle') return dx * dx + dz * dz < s.r * s.r
    if (s.kind === 'sector') {
      if (dx * dx + dz * dz > s.r * s.r) return false
      const a = Math.atan2(dx, dz)
      let diff = a - s.yaw
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      return Math.abs(diff) < s.arc / 2
    }
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw)
    const along = dx * fx + dz * fz
    const side = Math.abs(dx * fz - dz * fx)
    return along > 0 && along < s.len && side < s.w / 2
  }

  private chooseAttack(dist: number) {
    const p = this.host.playerPos
    const yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z)
    this.yaw = yaw
    const k = PATTERN[this.def.kind] ?? this.def.kind
    const atk = this.def.atk
    // 광폭화한 보스의 공통 필살기: 몸 둘레 대폭발, 또는 발밑을 쫓아오는 연속 폭격
    if (this.phase3 && Math.random() < 0.22) {
      if (Math.random() < 0.5) return this.startAttack('quake', 1.5, atk * 1.6, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 10 + this.def.scale }])
      const shapes: Shape[] = []
      if (Math.random() < 0.6) return this.barrage('crystals', 6, 0.42, atk * 0.9, 3.2, 0.9)
      for (let i = 0; i < 7; i++) { const a = Math.random() * Math.PI * 2, d = i < 2 ? i * 1.5 : 2 + Math.random() * 7; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.4 }) }
      return this.startAttack('crystals', 1.0, atk * 1.3, shapes)
    }
    if (k === 'wolf') return this.startAttack('bite', 0.55, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.4 }])
    if (k === 'mutant') return this.startAttack('smash', 0.8, atk, [{ kind: 'circle', x: this.pos.x + Math.sin(yaw) * 1.6, z: this.pos.z + Math.cos(yaw) * 1.6, r: 2.4 }])
    const fx = (d: number) => this.pos.x + Math.sin(yaw) * d, fz = (d: number) => this.pos.z + Math.cos(yaw) * d
    if (k === 'skeleton') return this.startAttack('chop', 0.6, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 2.9, yaw, arc: 1.3 }])
    if (k === 'skknight') return Math.random() < 0.35
      ? this.startAttack('spin', 0.95, atk * 1.25, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 3.6 }])
      : this.startAttack('chop', 0.65, atk, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 4, w: 1.8 }])
    if (k === 'yeti') return Math.random() < 0.4
      ? this.startAttack('leap', 1.0, atk * 1.3, [{ kind: 'circle', x: p.x, z: p.z, r: 3.4 }])
      : this.startAttack('bite', 0.7, atk, [{ kind: 'circle', x: fx(1.8), z: fz(1.8), r: 2.6 }])
    if (k === 'smuggler') return Math.random() < 0.3
      ? this.startAttack('lunge', 0.7, atk * 1.2, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 5, w: 1.6 }])
      : this.startAttack('slash', 0.55, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.5 }])
    if (k === 'corsair') return Math.random() < 0.35
      ? this.startAttack('spin', 0.8, atk * 1.15, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 3.4 }])
      : this.startAttack('slash', 0.5, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.3 }])
    if (k === 'cultist') return Math.random() < 0.32
      ? this.startAttack('hex', 0.95, atk * 1.15, [{ kind: 'circle', x: p.x, z: p.z, r: 2.6 }])
      : this.startAttack('slash', 0.55, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.4 }])
    if (k === 'wraith') return Math.random() < 0.35
      ? this.startAttack('dive', 0.8, atk * 1.2, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 8, w: 2 }])
      : this.startAttack('claw', 0.6, atk, [{ kind: 'circle', x: fx(1.6), z: fz(1.6), r: 2.4 }])
    if (k === 'morg') {
      const sp = this.tempo()
      const r = Math.random()
      if (this.phase2 && r < 0.3) {
        // 가면 소환: 땅에서 가면 문양이 여러 개 떠올라 터져요
        const shapes: Shape[] = []
        for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.random(), d = i === 0 ? 0 : 4 + Math.random() * 4; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.3 }) }
        return this.startAttack('masks', 1.15 * sp, atk * 1.1, shapes)
      }
      if (dist > 8 || r < 0.22) return this.startAttack('charge', 0.9 * sp, atk * 1.25, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 18, w: 3.2 }])
      if (r < 0.55) return this.startAttack('cleave', 0.75 * sp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 5.5, yaw, arc: 2.1 }])
      if (r < 0.8 && this.phase2) {
        return this.combo([
          () => this.startAttack('cross', 0.9 * sp, atk * 1.15, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 11, w: 2.2 }, { kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: yaw + Math.PI / 2, len: 11, w: 2.2 }, { kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: yaw - Math.PI / 2, len: 11, w: 2.2 }]),
          () => { const q2 = this.host.playerPos; this.startAttack('hex', 0.55 * sp, atk * 1.2, [{ kind: 'circle', x: q2.x, z: q2.z, r: 3.4 }]) },
        ])
      }
      if (r < 0.8) return this.startAttack('cross', 0.9 * sp, atk * 1.15, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 11, w: 2.2 }, { kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: yaw + Math.PI / 2, len: 9, w: 2.2 }, { kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: yaw - Math.PI / 2, len: 9, w: 2.2 }])
      return this.startAttack('hex', 1.1 * sp, atk * 1.3, [{ kind: 'circle', x: p.x, z: p.z, r: 3.8 }])
    }
    if (k === 'behemoth') {
      // 요새를 삼키는 자 그롬: 돌진으로 성벽을 부수고, 땅을 갈라 결정을 솟게 해요
      const sp = this.tempo()
      const r = Math.random()
      if (this.phase2 && r < 0.25) {
        // 결정 균열: 그롬에서 플레이어 쪽으로 땅이 세 갈래로 갈라져요
        return this.startAttack('runes', 1.2 * sp, atk * 1.2, [-0.45, 0, 0.45].map((d) => ({ kind: 'rect' as const, x: this.pos.x, z: this.pos.z, yaw: yaw + d, len: 28, w: 3.2 })))
      }
      if (this.phase2 && r < 0.42) {
        // 결정 감옥: 플레이어 둘레에 원이 둥글게, 가운데만 안전
        const shapes: Shape[] = []
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * 5.5, z: p.z + Math.sin(a) * 5.5, r: 2.6 }) }
        return this.startAttack('crystals', 1.1 * sp, atk * 1.3, shapes)
      }
      if (dist > 10 || r < 0.18) return this.startAttack('charge', 1.0 * sp, atk * 1.4, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 30, w: 6.5 }])
      if (r < 0.45) return this.combo([() => this.startAttack('swipe', 0.85 * sp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 9, yaw, arc: 2.4 }]), () => this.startAttack('swipe', 0.5 * sp, atk * 1.1, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 10, yaw: this.yaw + Math.PI, arc: 3 }])])
      if (r < 0.62) {
        // 꼬리 휩쓸기: 뒤쪽 반원
        return this.startAttack('swipe', 0.9 * sp, atk * 1.1, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 10, yaw: yaw + Math.PI, arc: 3 }])
      }
      if (r < 0.82) return this.startAttack('slam', 1.15 * sp, atk * 1.45, [{ kind: 'circle', x: fx(4), z: fz(4), r: 6.5 }])
      // 포효: 몸 둘레 큰 원 → 멀리 떨어지거나 완벽 회피
      return this.startAttack('quake', 1.35 * sp, atk * 1.25, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 12 }])
    }
    if (k === 'colossus') {
      const sp = this.tempo()
      const r = Math.random()
      if (this.phase2 && r < 0.32) {
        // 결정 비: 하늘에서 보랏빛 결정이 쏟아져요
        const shapes: Shape[] = []
        for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 10; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.8 }) }
        return this.startAttack('crystals', 1.3 * sp, atk * 1.15, shapes)
      }
      if (this.phase2 && r < 0.46) {
        // 결정 고리: 몸 바깥으로 결정 기둥이 둥글게 솟아요 (몸 가까이가 안전)
        const shapes: Shape[] = []
        for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; shapes.push({ kind: 'circle', x: this.pos.x + Math.cos(a) * 12, z: this.pos.z + Math.sin(a) * 12, r: 3.4 }) }
        return this.startAttack('crystals', 1.4 * sp, atk * 1.2, shapes)
      }
      if (dist > 11 && r < 0.45) {
        // 바위 던지기: 플레이어 쪽으로 부채꼴 세 줄
        return this.startAttack('rocks', 1.15 * sp, atk * 1.1, [-0.32, 0, 0.32].map((d) => ({ kind: 'rect' as const, x: this.pos.x, z: this.pos.z, yaw: yaw + d, len: 30, w: 3 })))
      }
      if (dist > 11 || r < 0.2) return this.startAttack('charge', 1.1 * sp, atk * 1.3, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 26, w: 6 }])
      if (r < 0.3) {
        // 두 주먹 내려찍기: 왼쪽, 오른쪽
        const side = (d: number) => ({ kind: 'circle' as const, x: this.pos.x + Math.sin(yaw + d) * 5, z: this.pos.z + Math.cos(yaw + d) * 5, r: 4.2 })
        return this.combo([() => this.startAttack('slam', 1.05 * sp, atk * 1.25, [side(0.6)]), () => this.startAttack('slam', 0.45 * sp, atk * 1.25, [side(-0.6)]), ...(this.phase2 ? [() => this.startAttack('slam', 0.55 * sp, atk * 1.4, [side(0)])] : [])])
      }
      if (r < 0.5) return this.startAttack('swipe', 0.95 * sp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 10, yaw, arc: 2 }])
      if (r < 0.75) return this.startAttack('slam', 1.25 * sp, atk * 1.4, [{ kind: 'circle', x: fx(4), z: fz(4), r: 7 }])
      // 지진: 몸 둘레와 바깥 고리가 차례로
      return this.startAttack('quake', 1.4 * sp, atk * 1.2, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 11 }])
    }
    if (k === 'captain') {
      const sp = this.tempo()
      const r = Math.random()
      if (this.phase2 && r < 0.3) {
        // 촉수 소환: 바닷속에서 촉수가 튀어나와요
        const shapes: Shape[] = []
        for (let i = 0; i < 5; i++) { const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 7; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.4 }) }
        return this.startAttack('tentacle', 1.25 * sp, atk * 1.15, shapes)
      }
      if (dist > 8 || r < 0.22) return this.startAttack('charge', 0.95 * sp, atk * 1.25, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 18, w: 3.4 }])
      if (r < 0.55) {
        // 세 번 베기: 왼쪽, 오른쪽, 그리고 회전 베기
        const cut = (off: number, w: number) => () => { const q = this.host.playerPos; const y = Math.atan2(q.x - this.pos.x, q.z - this.pos.z); this.yaw = y; this.startAttack('cleave', w, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 5.5, yaw: y + off, arc: 1.7 }]) }
        return this.combo([cut(0.35, 0.75 * sp), cut(-0.35, 0.45 * sp), ...(this.phase2 ? [() => this.startAttack('spin', 0.6 * sp, atk * 1.2, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 5.5 }])] : [])])
      }
      if (r < 0.78) return this.startAttack('spin', 1.0 * sp, atk * 1.2, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 5.5 }])
      return this.barrage('cannon', this.phase2 ? 5 : 3, 0.5 * sp, atk * 1.1, 3.4, 1.2 * sp)
    }
    if (k === 'guardian') {
      const sp = this.tempo()
      const r = Math.random()
      if (this.phase2 && r < 0.3) {
        // 룬 기둥: 플레이어 주변에 빛기둥이 연달아 떨어져요
        const shapes: Shape[] = []
        for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 8; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.6 }) }
        return this.startAttack('runes', 1.2 * sp, atk * 1.1, shapes)
      }
      if (dist > 10 || r < 0.22) return this.startAttack('breath', 1.1 * sp, atk * 1.2, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 16, yaw, arc: 0.75 }])
      if (r < 0.55) return this.combo([() => this.startAttack('wing', 0.85 * sp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 8, yaw, arc: 2.6 }]), ...(this.phase2 ? [() => { const q = this.host.playerPos; const y = Math.atan2(q.x - this.pos.x, q.z - this.pos.z); this.yaw = y; this.startAttack('breath', 0.7 * sp, atk * 1.2, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 16, yaw: y, arc: 0.75 }]) }] : [])])
      if (r < 0.75) return this.startAttack('charge', 1.0 * sp, atk * 1.3, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 26, w: 5 }])
      return this.startAttack('slam', 1.2 * sp, atk * 1.4, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 9 }])
    }
    // ── RPG 사람형 적 ──
    const sc = this.def.scale
    if (k === 'crossbowman' || k === 'warlock') {
      // 멀리서 쏘고, 가까이 오면 뒤로 물러나요
      if (dist < 4.5 && Math.random() < 0.5) return this.startAttack('kick', 0.5, atk * 0.8, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3, yaw, arc: 1.6 }])
      if (k === 'warlock' && Math.random() < 0.4) return this.startAttack('hex', 1.0, atk * 1.2, [{ kind: 'circle', x: p.x, z: p.z, r: 2.8 }])
      if (k === 'warlock') return this.startAttack('bolt', 0.8, atk, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 16, w: 1.4 }])
      return Math.random() < 0.3
        ? this.startAttack('volley', 1.0, atk * 0.8, [-0.25, 0, 0.25].map((d) => ({ kind: 'rect' as const, x: this.pos.x, z: this.pos.z, yaw: yaw + d, len: 16, w: 1.1 })))
        : this.startAttack('bolt', 0.75, atk, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 17, w: 1.2 }])
    }
    if (k === 'darkknight') {
      const r = Math.random()
      if (r < 0.25) return this.startAttack('lunge', 0.8, atk * 1.25, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 7, w: 2 }])
      if (r < 0.45) return this.startAttack('heavy', 0.95, atk * 1.35, [{ kind: 'circle', x: fx(1.8), z: fz(1.8), r: 2.4 }])
      return this.startAttack('chop', 0.6, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3.2, yaw, arc: 1.4 }])
    }
    if (k === 'banditchief') {
      const sp = this.tempo(), r = Math.random()
      if (this.phase2 && r < 0.18 && this.host.summon) {
        // 두목의 호령: 부하 둘을 불러요
        this.host.summon(this, 'bandit', 2)
        return this.startAttack('call', 1.0 * sp, atk * 0.8, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 4.5 }])
      }
      if (dist > 6 && r < 0.6) return this.startAttack('leap', 1.0 * sp, atk * 1.35, [{ kind: 'circle', x: p.x, z: p.z, r: 3.6 }])
      if (r < 0.45) {
        const chop = (w: number, m: number) => () => { const q = this.host.playerPos; const y = Math.atan2(q.x - this.pos.x, q.z - this.pos.z); this.yaw = y; this.startAttack('cleave', w, atk * m, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: y, len: 6, w: 2.6 }]) }
        return this.combo([chop(0.8 * sp, 1), chop(0.45 * sp, 1), chop(0.7 * sp, 1.5)])
      }
      if (r < 0.7) return this.startAttack('spin', 1.0 * sp, atk * 1.2, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 4.6 }])
      return this.startAttack('slash', 0.65 * sp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 4.2, yaw, arc: 2 }])
    }
    if (k === 'greatknight' || k === 'berserker') {
      const r = Math.random()
      if (r < 0.3) return this.startAttack('spin', 1.0, atk * 1.2, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 3.6 * sc }])
      if (r < 0.5 && dist > 4) return this.startAttack('leap', 1.0, atk * 1.3, [{ kind: 'circle', x: p.x, z: p.z, r: 3 }])
      if (r < 0.7) return this.startAttack('cleave', 0.85, atk * 1.15, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 5.5 * sc, w: 2.4 }])
      return this.startAttack('slash', 0.65, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 3.4 * sc, yaw, arc: 2 }])
    }
    if (k === 'bandit' || k === 'assassin' || k === 'raider' || k === 'skrogue' || k === 'duelist') {
      const r = Math.random()
      if (r < 0.28) return this.startAttack('lunge', 0.6, atk * 1.2, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 6, w: 1.6 }])
      if (r < 0.42) return this.startAttack('spin', 0.75, atk * 1.1, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 3 }])
      return this.startAttack('slash', 0.5, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 2.9 * sc, yaw, arc: 1.5 }])
    }
    if (k === 'tendril') {
      // 촉수: 제자리에서 내리치거나 휩쓸어요
      return Math.random() < 0.5
        ? this.startAttack('slam', 1.0, atk, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 7, w: 2.2 }])
        : this.startAttack('swipe', 1.1, atk * 0.9, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 5.5, yaw, arc: 2.6 }])
    }
    if (k === 'devourer') {
      const sp = this.tempo()
      const r = Math.random()
      if (r < 0.16) { this.host.bossEvent?.(this, 'summon'); return this.startAttack('quake', 1.3 * sp, atk * 0.9, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 9 }]) }
      if (this.phase2 && r < 0.34) {
        // 삼키기: 넓은 원 안에서 가운데만 빼고 전부 (고리 모양 안전지대)
        const shapes: Shape[] = []
        for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; shapes.push({ kind: 'circle', x: this.pos.x + Math.cos(a) * 14, z: this.pos.z + Math.sin(a) * 14, r: 4 }) }
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3; shapes.push({ kind: 'circle', x: this.pos.x + Math.cos(a) * 6.5, z: this.pos.z + Math.sin(a) * 6.5, r: 3 }) }
        return this.startAttack('crystals', 1.4 * sp, atk * 1.4, shapes)
      }
      if (r < 0.5) return this.startAttack('runes', 1.2 * sp, atk * 1.2, [-0.6, -0.2, 0.2, 0.6].map((d) => ({ kind: 'rect' as const, x: this.pos.x, z: this.pos.z, yaw: yaw + d, len: 32, w: 3 })))
      if (r < 0.68) {
        const shapes: Shape[] = []
        for (let i = 0; i < 9; i++) { const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 9; shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 2.6 }) }
        return this.startAttack('tentacle', 1.15 * sp, atk * 1.1, shapes)
      }
      if (r < 0.84) return this.startAttack('breath', 1.25 * sp, atk * 1.3, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 24, yaw, arc: 0.9 }])
      return this.startAttack('slam', 1.1 * sp, atk * 1.5, [{ kind: 'circle', x: fx(5), z: fz(5), r: 8 }])
    }
    // ── 보스가 아닌 그 밖의 몬스터: 몸집에 맞는 작은 공격 ──
    if (!isBoss(k)) {
      const r = Math.random()
      const reach = Math.max(2.4, this.def.range + 0.4)
      if (r < 0.2) return this.startAttack('heavy', 0.95, atk * 1.35, [{ kind: 'circle', x: fx(reach * 0.6), z: fz(reach * 0.6), r: 1.6 + sc }])
      if (r < 0.34 && dist > 3) return this.startAttack('lunge', 0.7, atk * 1.15, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 4 + sc * 2, w: 1.4 + sc * 0.5 }])
      return this.startAttack('bite', 0.55, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: reach, yaw, arc: 1.5 }])
    }
    // 보스
    const speedUp = this.tempo()
    const r = Math.random()
    if (this.phase2 && r < 0.3) {
      const shapes: Shape[] = []
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 3 + Math.random() * 7
        shapes.push({ kind: 'circle', x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, r: 3 })
      }
      if (Math.random() < 0.5) return this.barrage('rocks', 4, 0.5 * speedUp, atk * 1.1, 3.2, 1.1 * speedUp)
      return this.startAttack('rocks', 1.3 * speedUp, atk * 1.2, shapes)
    }
    if (dist > 9 || r < 0.25) return this.startAttack('charge', 1.0 * speedUp, atk * 1.3, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw, len: 24, w: 4.5 }])
    if (r < 0.6) return this.combo([() => this.startAttack('swipe', 0.8 * speedUp, atk, [{ kind: 'sector', x: this.pos.x, z: this.pos.z, r: 7.5, yaw, arc: 1.9 }]), ...(this.phase2 ? [() => { const q = this.host.playerPos; const y = Math.atan2(q.x - this.pos.x, q.z - this.pos.z); this.yaw = y; this.startAttack('charge', 0.6 * speedUp, atk * 1.3, [{ kind: 'rect', x: this.pos.x, z: this.pos.z, yaw: y, len: 24, w: 4.5 }]) }] : [])])
    return this.startAttack('slam', 1.15 * speedUp, atk * 1.4, [{ kind: 'circle', x: this.pos.x, z: this.pos.z, r: 8.5 }])
  }

  private resolveAttack() {
    const a = this.attack!
    const p = this.host.playerPos
    if (a.name === 'charge') {
      this.state = 'charge'
      this.timer = 0.5
      this.chargeDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
      this.chargeHit = false
      this.clearAttack()
      return
    }
    if (a.name === 'leap' && a.shapes[0]?.kind === 'circle') { const s0 = a.shapes[0]; this.pos.x = s0.x; this.pos.z = s0.z; this.host.fx.burst(new THREE.Vector3(s0.x, this.host.world.groundAt(s0.x, s0.z) + 0.3, s0.z), 0xb09070, 1.4) }
    let hit = false
    for (const s of a.shapes) if (this.inShape(s, p)) hit = true
    if (hit && this.host.playerAlive()) this.host.hurtPlayer(a.dmg, this.pos)
    const big = isBoss(this.def.kind)
    for (const s of a.shapes) {
      const c = new THREE.Vector3(s.x, this.host.world.groundAt(s.x, s.z), s.z)
      const gold = this.def.kind === 'guardian'
      if (s.kind === 'circle') { this.host.fx.ring(c, gold ? 0xffd27a : big ? 0xffa060 : 0xd9a0ff, s.r * 1.1); if (big) this.host.fx.burst(c.setY(c.y + 0.5), gold ? 0xffe0a0 : 0xb09070, 1.5) }
      else this.host.fx.slash(c.setY(c.y + 1), this.yaw, gold ? (a.name === 'breath' ? 0xffb050 : 0xffe0a0) : 0xff8a6a, s.kind === 'sector' ? s.r : 3)
    }
    if (a.name === 'tentacle') for (const sh of a.shapes) if (sh.kind === 'circle') this.tentacle(sh.x, sh.z)
    if (big) this.host.shake(['slam', 'rocks', 'runes', 'tentacle', 'cannon', 'crystals', 'quake', 'masks'].includes(a.name) ? 0.5 : 0.25)
    this.clearAttack()
    this.state = 'recover'
    this.timer = this.chain.length ? 0.1 : big ? 1.1 * this.tempo() : 0.8
  }

  // 땅에서 촉수가 솟았다가 가라앉아요
  private tentacle(x: number, z: number) {
    const t = getSync('enemies/Enemy_Tentacle.glb').scene.clone(true)
    const box = new THREE.Box3().setFromObject(t)
    const k = 3.2 / Math.max(0.01, box.max.y - box.min.y)
    t.scale.setScalar(k)
    t.rotation.y = Math.random() * Math.PI * 2
    const y = this.host.world.groundAt(x, z)
    t.position.set(x, y - 3.2, z)
    this.host.world.group.parent?.add(t)
    const t0 = performance.now()
    const tick = () => {
      const e = (performance.now() - t0) / 1000
      const up = e < 0.25 ? e / 0.25 : e < 1.1 ? 1 : Math.max(0, 1 - (e - 1.1) / 0.5)
      t.position.y = y - 3.2 + up * 3.2
      t.rotation.z = Math.sin(e * 9) * 0.12
      if (e < 1.6) requestAnimationFrame(tick); else t.removeFromParent()
    }
    tick()
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    this.phase += dt
    if (this.flash > 0) {
      this.flash -= dt
      const on = this.flash > 0
      for (const m of this.mats) {
        if (!m.userData.baseEm) m.userData.baseEm = m.emissive.clone()
        if (on) m.emissive.setRGB(0.8, 0.7, 0.7); else m.emissive.copy(m.userData.baseEm)
      }
    }
    this.mixer.update(dt)
    for (const c of this.model.children) if (c.userData.orbit !== undefined) { c.userData.orbit += dt * 0.8; const a = c.userData.orbit as number; c.position.x = Math.cos(a) * 1.3; c.position.z = Math.sin(a) * 1.3; c.rotation.y = -a }
    if (this.dead) {
      this.removeT -= dt
      if (this.fling > 0) {
        // 큰 한 방에 쓰러지면 뒤로 날아가며 쓰러져요
        this.fling -= dt
        this.pos.addScaledVector(this.knock, dt); this.knock.multiplyScalar(Math.max(0, 1 - dt * 5))
        this.host.world.resolve(this.pos, this.radius)
        this.pos.y = this.host.world.groundAt(this.pos.x, this.pos.z)
        this.root.position.copy(this.pos)
      }
      // 쓰러진 뒤 땅속으로 천천히 가라앉아요
      if (this.removeT < 1) this.model.position.y = -(1 - this.removeT) * MODEL[this.def.kind].height * 0.6
      return
    }
    const host = this.host
    const p = host.playerPos
    const toP = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z)
    const dist = toP.length()
    const sameZone = host.world.inDungeon(p.x) === host.world.inDungeon(this.pos.x)
    const aggro = isBoss(this.def.kind) ? 40 : 15
    let moveSpeed = 0
    const slowMul = this.slow > 0 ? 0.5 : 1
    this.slow = Math.max(0, this.slow - dt)
    if (this.stun > 0) {
      this.stun -= dt
      if (!this.stunFx) {
        // 머리 위에 도는 별
        const g = new THREE.Group()
        for (let i = 0; i < 3; i++) {
          const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }))
          s.position.set(Math.cos(i * 2.1) * 0.35, 0, Math.sin(i * 2.1) * 0.35)
          g.add(s)
        }
        g.position.y = MODEL[this.def.kind].height * this.def.scale + 0.3
        this.root.add(g)
        this.stunFx = g
      }
      this.stunFx.rotation.y += dt * 5
      if (this.state === 'windup' && this.attack) { this.clearAttack(); this.state = 'chase' }
      if (this.stun <= 0) { this.stunFx.removeFromParent(); this.stunFx = null }
    }
    if (this.stun > 0 && !isBoss(this.def.kind)) { /* 기절: 아무것도 못 해요 */ } else
    switch (this.state) {
      case 'idle': {
        this.timer -= dt
        if (this.timer <= 0) {
          this.timer = 2 + Math.random() * 3
          this.wanderTarget.set(this.home.x + (Math.random() - 0.5) * 12, 0, this.home.z + (Math.random() - 0.5) * 12)
        }
        const d = this.wanderTarget.clone().sub(this.pos).setY(0)
        if (d.length() > 0.5 && !isBoss(this.def.kind)) {
          d.normalize()
          this.pos.addScaledVector(d, this.def.speed * 0.3 * dt)
          this.yaw = Math.atan2(d.x, d.z)
          moveSpeed = this.def.speed * 0.3
        }
        if (sameZone && host.playerAlive() && dist < aggro && (this.homeSafe || !safeZoneAt(p.x, p.z))) {
          this.state = 'chase'
          if (isBoss(this.def.kind) && !this.introDone) { this.introDone = true; this.state = 'roar'; this.timer = 2.2; this.anim('roar'); this.host.shake(0.5); this.host.bossEvent?.(this, 'intro') }
        }
        break
      }
      case 'chase': {
        const fromHome = this.pos.distanceTo(this.home)
        if (!host.playerAlive() || !sameZone || (fromHome > 40 && !isBoss(this.def.kind))) {
          this.state = 'idle'
          this.hp = this.maxHp
          this.wanderTarget.copy(this.home)
          break
        }
        const inRange = dist < this.def.range + (isBoss(this.def.kind) ? 2.5 : 0.5)
        if (inRange && !isBoss(this.def.kind) && Enemy.windups >= 2 && this.def.range < 6) {
          // 둘레 돌기: 거리를 조금 두고 옆걸음으로 틈을 노려요
          this.strafeT -= dt
          if (this.strafeT <= 0) { this.strafeT = 1.2 + Math.random() * 1.5; if (Math.random() < 0.4) this.strafeDir *= -1 }
          toP.normalize()
          const side = new THREE.Vector3(-toP.z * this.strafeDir, 0, toP.x * this.strafeDir)
          const back = dist < this.def.range + 1.2 ? -0.6 : 0.2
          this.pos.addScaledVector(side.addScaledVector(toP, back).normalize(), this.def.speed * 0.45 * slowMul * dt)
          this.yaw = Math.atan2(toP.x, toP.z)
          moveSpeed = this.def.speed * 0.45
          break
        }
        if (inRange || (isBoss(this.def.kind) && dist > 12 && Math.random() < dt * 0.8)) {
          this.chooseAttack(dist)
          break
        }
        toP.normalize()
        this.yaw = Math.atan2(toP.x, toP.z)
        this.pos.addScaledVector(toP, this.def.speed * slowMul * dt)
        moveSpeed = this.def.speed
        break
      }
      case 'windup': {
        const a = this.attack!
        a.t += dt
        const k = Math.min(1, a.t / a.windup)
        for (const d of a.decals) (d.material as THREE.MeshBasicMaterial).opacity = 0.15 + k * 0.35
        if (!this.glint && a.windup - a.t < 0.3) {
          // 피할 때: 무기가 붉게 번뜩이고 장판이 붉어져요
          this.glint = true
          const at = this.pos.clone().setY(this.pos.y + MODEL[this.def.kind].height * this.def.scale * 0.75)
          at.x += Math.sin(this.yaw) * 0.5 * this.def.scale; at.z += Math.cos(this.yaw) * 0.5 * this.def.scale
          this.host.fx.spark(at, 0xff5a3a, isBoss(this.def.kind) ? 14 : 6, isBoss(this.def.kind) ? 1.6 : 0.8)
          for (const d of a.decals) (d.material as THREE.MeshBasicMaterial).color.setHex(0xff3a20)
        }
        this.model.position.z = -k * 0.12
        if (k >= 1) { this.model.position.z = 0; this.resolveAttack() }
        break
      }
      case 'charge': {
        this.timer -= dt
        this.pos.addScaledVector(this.chargeDir, 46 * dt)
        moveSpeed = 20
        if (!this.chargeHit && this.pos.distanceTo(p) < 3.5 && host.playerAlive()) {
          this.chargeHit = true
          host.hurtPlayer(this.def.atk * 1.3, this.pos)
        }
        if (this.timer <= 0) { this.state = 'recover'; this.timer = this.chain.length ? 0.15 : 1; host.shake(0.3) }
        break
      }
      case 'recover':
        this.timer -= dt
        if (this.timer <= 0) {
          const next = this.chain.shift()
          if (next && host.playerAlive() && sameZone) next(); else { this.chain.length = 0; this.state = 'chase' }
        }
        break
      case 'groggy':
        this.groggyT -= dt
        this.model.rotation.z = Math.sin(this.groggyT * 6) * 0.06
        if (this.groggyT <= 0) { this.groggyT = 0; this.stagger = 0; this.model.rotation.z = 0; this.state = 'chase' }
        break
      case 'roar':
        this.timer -= dt
        this.model.position.y = Math.sin(this.timer * 30) * 0.05
        if (this.timer <= 0) { this.model.position.y = 0; this.state = 'chase' }
        break
    }
    // 밀려남
    if (this.knock.lengthSq() > 0.01) {
      this.pos.addScaledVector(this.knock, dt)
      this.knock.multiplyScalar(Math.max(0, 1 - dt * 8))
    }
    // 마을 안으로는 못 들어가요 (원래 마을 안에서 나온 적은 예외: 대련 상대, 자객 등)
    if (!this.homeSafe) {
      const z = safeZoneAt(this.pos.x, this.pos.z)
      if (z) {
        const dx = this.pos.x - z.x, dz = this.pos.z - z.z, l = Math.hypot(dx, dz) || 1
        this.pos.x = z.x + (dx / l) * z.r; this.pos.z = z.z + (dz / l) * z.r
        if (this.state === 'chase' && safeZoneAt(host.playerPos.x, host.playerPos.z)) { this.state = 'idle'; this.wanderTarget.copy(this.home); this.timer = 3 }
      }
    }
    host.world.resolve(this.pos, this.radius)
    this.pos.y = host.world.groundAt(this.pos.x, this.pos.z)
    this.root.position.copy(this.pos)
    const cur = this.root.rotation.y
    let diff = this.yaw - cur
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    this.root.rotation.y = cur + diff * Math.min(1, dt * 10)
    // 동작 고르기
    this.reactT -= dt
    if (this.reactT > 0) { /* 움찔하는 중 */ } else
    if (this.state === 'charge') this.anim('run')
    else if (this.state === 'roar') this.anim('roar')
    else if (this.state === 'idle' || this.state === 'chase') {
      if (moveSpeed > this.def.speed * 0.5) this.anim('run')
      else if (moveSpeed > 0) this.anim('walk')
      else this.anim('idle')
    } else if (this.state === 'recover' && this.cur !== 'attack' && this.cur !== 'heavy') this.anim('idle')
    void t
    this.hurtT = Math.max(0, this.hurtT - dt)
    if (this.aura) { this.aura.rotation.z += dt * 0.8; (this.aura.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(t * 3) * 0.15; this.aura.visible = !this.dead }
    const near = this.host.playerPos.distanceToSquared(this.pos) < 22 * 22
    this.bar.visible = !this.dead && (near || this.hurtT > 0)
    if (this.bar.visible) {
      this.bar.lookAt(camera.position)
      const k = Math.max(0, this.hp / this.maxHp)
      this.barFill.scale.x = k
      this.barFill.position.x = -(1 - k) * 0.58
    }
  }

  dispose() {
    this.clearAttack()
    this.root.removeFromParent()
    disposeSkeletons(this.root)
    // 몬스터마다 따로 만든 몸 모양을 비워요 (같이 쓰는 모양이면 다음에 그릴 때 다시 올라가요)
    this.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) g.dispose() })
  }
}

export interface Named { id: string; name: string; hp: number; atk: number; grow?: number }
interface Spawn { kind: EnemyKind; pos: THREE.Vector3; enemy: Enemy | null; timer: number; respawn: boolean; level: number; every: number; wild?: boolean; named?: Named }

export class EnemyManager {
  enemies: Enemy[] = []
  private spawns: Spawn[] = []

  constructor(private host: EnemyHost) { Enemy.windups = 0 }

  addSpawn(kind: EnemyKind, x: number, z: number, respawn = true, level = 1, every = 18, wild = false) {
    const s: Spawn = { kind, pos: new THREE.Vector3(x, 0, z), enemy: null, timer: 0, respawn, level, every, wild }
    this.spawns.push(s)
    return s
  }

  /** 대륙 조각이 치워질 때 그 자리 몬스터도 함께 치워요 */
  /** 이름 붙은 현상 수배 몬스터 (다시 나오지 않아요) */
  addNamed(kind: EnemyKind, x: number, z: number, level: number, named: Named) {
    const s: Spawn = { kind, pos: new THREE.Vector3(x, 0, z), enemy: null, timer: 0, respawn: false, level, every: 18, named }
    this.spawns.push(s)
    return s
  }
  removeSpawn(s0: unknown) {
    const s = s0 as Spawn
    const i = this.spawns.indexOf(s)
    if (i < 0) return
    this.spawns.splice(i, 1)
    if (s.enemy) { const k = this.enemies.indexOf(s.enemy); if (k >= 0) this.enemies.splice(k, 1); s.enemy.dispose(); s.enemy = null }
  }

  removeSpawnsOf(kind: EnemyKind) {
    for (const s of this.spawns) if (s.kind === kind) { s.enemy?.dispose(); s.enemy = null }
    this.spawns = this.spawns.filter((s) => s.kind !== kind)
    this.enemies = this.enemies.filter((e) => e.def.kind !== kind)
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    for (const s of this.spawns) {
      if (!s.enemy) {
        s.timer -= dt
        if (s.timer <= 0) {
          s.pos.y = this.host.world.groundAt(s.pos.x, s.pos.z)
          s.enemy = new Enemy(s.kind, s.pos, this.host, s.level, s.wild, s.named)
          this.enemies.push(s.enemy)
        }
      } else if (s.enemy.dead && s.enemy.removeT <= 0) {
        s.enemy.dispose()
        this.enemies.splice(this.enemies.indexOf(s.enemy), 1)
        s.enemy = null
        s.timer = s.respawn ? s.every : Infinity
      }
    }
    // 멀리 있고 가만히 있는 몬스터는 잠재워요 (대륙이 넓어 수가 많아요)
    const pp = this.host.playerPos
    for (const e of this.enemies) {
      const far = !e.dead && e.state === 'idle' && Math.abs(e.pos.x - pp.x) + Math.abs(e.pos.z - pp.z) > PERF.sleepR
      e.root.visible = !far
      if (far) continue
      // 중간 거리의 한가한 몬스터는 몇 프레임에 한 번만 움직여요 (렉 줄이기)
      const md = Math.abs(e.pos.x - pp.x) + Math.abs(e.pos.z - pp.z)
      if (!e.dead && e.state === 'idle' && md > 70) {
        e.lodAcc = (e.lodAcc ?? 0) + dt
        if (e.lodAcc < (md > 120 ? 0.2 : 0.1)) continue
        const d2 = e.lodAcc; e.lodAcc = 0
        e.update(d2, t, camera)
        continue
      }
      e.update(dt, t, camera)
    }
  }

  boss() { return this.enemies.find((e) => isBoss(e.def.kind) && !e.dead) ?? null }

  nearest(p: THREE.Vector3, maxDist: number) {
    let best: Enemy | null = null, bd = maxDist
    for (const e of this.enemies) {
      if (e.dead) continue
      const d = e.pos.distanceTo(p)
      if (d < bd) { bd = d; best = e }
    }
    return best
  }
}
