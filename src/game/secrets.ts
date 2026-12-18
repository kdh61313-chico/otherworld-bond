// 숨겨진 비밀 (이스터에그): 표시도 힌트도 없어요. 도감에는 찾은 개수만 ??? 로 보여요
import * as THREE from 'three'
import { PLACES, BOUNDS, ISLE } from '../world/terrain'
import { SPOTS } from '../world/city'
import type { SaveData } from '../save'

export interface Egg { id: string; name: string; desc: string }
export const EGGS: Egg[] = [
  { id: 'e_isle', name: '수평선 너머', desc: '물 밑에 숨은 징검돌을 건너 바다 위 작은 섬에 닿았어요.' },
  { id: 'e_moon', name: '자정의 연못', desc: '자정 무렵 물빛 공원 연못가에 서자 물 위에 달이 두 개 떠올랐어요.' },
  { id: 'e_bow', name: '옛 용에게 올리는 절', desc: '용의 무덤 앞에서 절을 올리자 어디선가 낮은 숨소리가 들렸어요.' },
  { id: 'e_edge', name: '세상의 끝', desc: '대륙 북서쪽 맨 끝, 더는 걸어갈 수 없는 곳까지 갔어요.' },
  { id: 'e_regular', name: '단골의 단골', desc: '광장 상인에게 서른 번 넘게 말을 걸었어요. 상인이 당신 이름을 외웠어요.' },
  { id: 'e_owl', name: '밤을 지새운 길잡이', desc: '새벽 2시와 4시 사이, 꾸벅꾸벅 조는 오르반에게 말을 걸었어요.' },
  { id: 'e_sunset', name: '노을의 끝자락', desc: '해 질 녘 항구 동쪽 잔교 끝에 앉아 노을을 봤어요.' },
  { id: 'e_echo', name: '메아리', desc: '아주 높은 곳에서 「야호」를 외치자 산이 대답했어요.' },
]

export interface SecretHost {
  save: SaveData
  hour(): number
  playerPos(): THREE.Vector3
  emote(): string | null
  found(e: Egg): void
}

/** 0.5초마다 위치와 시간으로 찾을 수 있는 비밀을 확인해요 */
export function checkSecrets(h: SecretHost) {
  const s = h.save
  const have = new Set(s.eggs ?? [])
  const p = h.playerPos()
  const hr = h.hour()
  const em = h.emote()
  const hit = (id: string) => { if (!have.has(id)) h.found(EGGS.find((e) => e.id === id)!) }
  if (Math.hypot(p.x - ISLE.x, p.z - ISLE.z) < ISLE.r - 0.5) hit('e_isle')
  if (hr < 1 && Math.hypot(p.x - SPOTS.park.x, p.z - SPOTS.park.z) < 7.5) hit('e_moon')
  if (em === 'interact' && Math.hypot(p.x - PLACES.dragon.x, p.z - PLACES.dragon.y) < 16) hit('e_bow')
  if (p.x < BOUNDS.minX + 14 && p.z < BOUNDS.minZ + 14) hit('e_edge')
  if (em === 'sit' && hr >= 17 && hr < 19 && Math.hypot(p.x - 58, p.z - 92) < 5) hit('e_sunset')
}
