import type { JobId, RaceId } from './data'

export interface Look {
  model: number // 기본 모델 번호
  hair: string // 머리 색
  skin: string // 피부 색조
  outfit: string // 옷 색조
  height: number
  body?: 'm' | 'f'
  style?: 'peasant' | 'ranger' // 옷 종류
  hairStyle?: number
  beard?: boolean
  // ── 자세한 꾸미기 (없으면 기본값) ──
  parts?: { top?: OutfitSrc; arms?: OutfitSrc; legs?: OutfitSrc; feet?: OutfitSrc }
  acc?: { hood?: boolean; pauldron?: boolean; belt?: boolean; bracer?: boolean; hat?: number; ear?: number; deco?: number; tie?: number }
  colors?: { top?: string; arms?: string; legs?: string; feet?: string; acc?: string }
  face?: Partial<Record<import('./char/face').FaceKey, number>>
  eye?: import('./char/face').EyeLook
  makeup?: import('./char/face').Makeup
  bodyS?: { build?: number; shoulder?: number; head?: number; leg?: number }
  brow?: string // 눈썹 색 (없으면 머리 색)
}
export type OutfitSrc = 'peasant' | 'ranger'

export interface SaveData {
  version: 1
  name: string
  job: JobId
  race: RaceId
  rerolls: number
  look: Look
  level: number
  xp: number
  quest: number // QUESTS 인덱스
  questCount: number
  potions: number
  weapon: 0 | 1
  weaponLook?: [number, number] // (옛 저장) 무기 모양 번호
  inv: Record<string, number> // 가진 물건 (아이디 → 개수)
  equip: [string, string] // 낀 무기 (무기 1, 무기 2)
  gold: number
  caveDay?: Record<string, string> // 굴 보물 상자를 연 날
  bestStreak?: number // 가장 긴 연속 사냥
  nightKills?: number // 밤에 잡은 몬스터 수
  moonKills?: number // 그믐달의 사냥감 처치 수
  stats?: Record<'str' | 'vit' | 'agi' | 'spi', number> // 분배한 능력치
  statPts?: number
  skillPts?: number
  learned?: string[] // 찍은 스킬 트리 노드
  adv1?: string // 1차 전직
  adv2?: string // 2차 혼합 전직
  flags?: Record<string, boolean>
  fog?: string // 지도 안개 (가 본 곳)
  kills?: Record<string, number> // 도감: 종류별 처치 수
  zones?: string[] // 가 본 지역
  waystones?: string[] // 깨운 이동 석판
  ach?: string[] // 이룬 업적
  title?: string // 이름 위에 다는 칭호 (업적 id)
  friends?: string[]
  guild?: string
  mail?: { from: string; text: string; t: number; read?: boolean; item?: string }[]
  mounts?: string[]
  mount?: string
  house?: [string, number, number, number][] // 가구 id, x, z, 회전
  life?: { gather: number; craft: number; cook: number; count: number; cooked: number }
  gear?: Partial<Record<'head' | 'body' | 'trinket', string>>
  food?: { id: string; until: number }
  side?: Record<string, { step: number; n: number }> // 진행 중인 서브 퀘스트
  sideDone?: string[]
  talkN?: Record<string, number> // 사람마다 말 건 횟수 (숨은 이야기)
  board?: { day: string; acc: Record<string, number>; done: string[] } // 오늘의 의뢰
  boardN?: number
  advGuild?: { rank: number; since: number } // 모험가 길드 등급 (0=F)
  merchant?: { joined: boolean; n: number; cargo?: { dest: string; pay: number; name: string }; cargos?: { dest: string; pay: number; name: string }[] }
  arenaBest?: number
  enh?: Record<string, number>
  fieldEvent?: { kind: 'rift' | 'caravan' | 'titan'; x: number; z: number; lv: number; name: string; t: number; tk?: string }
  depthBest?: number
  fishDex?: Record<string, { n: number; best: number }>
  codexClaim?: number[]
  fest?: { day?: string; days?: number; spent?: number; title?: boolean }
  festForce?: boolean
  pets?: { own: Record<string, number>; active?: string }
  aff?: Record<string, { pts: number; chat?: string; gift?: string }>
  affKnown?: Record<string, string[]>
  racing?: { best?: number; medal?: number; day?: string }
  weekly?: { week: string; tasks: { kind: 'kill' | 'elite' | 'gather' | 'trade' | 'event' | 'arena' | 'board' | 'craft' | 'bounty' | 'treasure' | 'depth'; need: number; text: string; got: number; done: boolean }[]; bonus: boolean }
  awk?: { lv: number; xp: number; pts: number; a: { atk: number; hp: number; crit: number; def: number } }
  hall?: { week: string; done: string[]; best: Record<string, number> }
  cards?: { day: string; plays: number; best: number; won?: number }
  rep?: Record<string, number>
  wander?: { slot: number; bought: number[]; met: boolean; found: number }
  daily?: { day: string; tasks: { kind: 'kill' | 'elite' | 'gather' | 'trade' | 'event' | 'arena' | 'board' | 'craft' | 'bounty' | 'treasure' | 'depth'; need: number; text: string; got: number; done: boolean }[]; bonus: boolean; streak: number; login: boolean }
  treasure?: { x: number; z: number; cx: number; cz: number; hint: string }
  bounty?: { active?: string; done: string[]; week: number } // 모험가 길드 현상 수배
  eggs?: string[] // 찾은 비밀
  pos: [number, number, number]
  settings: Settings
  hasVrm: boolean
}

export interface Settings {
  quality: 'potato' | 'low' | 'high'
  tutorial: boolean
  online: boolean
  hitFx: 'full' | 'calm'
  autoRes?: boolean
  showFps?: boolean
  sensitivity: number
  voice: boolean
  voiceMode: 'ptt' | 'vad'
  voiceVol: number
  hud: HudSettings
}

export interface HudSettings {
  compass: boolean
  minimap: boolean
  quest: boolean
  chat: boolean
  party: boolean
}

const KEY = 'otherworld-bond-save-v1'
const VRM_DB = 'otherworld-bond'

export const defaultSettings = (): Settings => ({
  quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high',
  tutorial: true,
  online: true,
  hitFx: 'full',
  sensitivity: 1,
  voice: false,
  voiceMode: 'ptt',
  voiceVol: 1,
  hud: { compass: true, minimap: true, quest: true, chat: true, party: true }
})

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as SaveData
    if (data.version !== 1) return null
    const d = defaultSettings()
    data.settings = { ...d, ...data.settings, hud: { ...d.hud, ...(data.settings?.hud ?? {}) } }
    return data
  } catch {
    return null
  }
}

export function writeSave(data: SaveData) {
  localStorage.setItem(KEY, JSON.stringify(data))
}

export function deleteSave() {
  localStorage.removeItem(KEY)
  localStorage.removeItem('otherworld-bond-settings')
  void storeVrm(null)
}

// VRM 파일은 크기가 커서 IndexedDB 에 따로 저장해요.
function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(VRM_DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function storeVrm(buf: ArrayBuffer | null) {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite')
    if (buf) tx.objectStore('files').put(buf, 'vrm')
    else tx.objectStore('files').delete('vrm')
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function loadVrm(): Promise<ArrayBuffer | null> {
  const db = await openDb()
  return new Promise((resolve) => {
    const req = db.transaction('files').objectStore('files').get('vrm')
    req.onsuccess = () => resolve((req.result as ArrayBuffer) ?? null)
    req.onerror = () => resolve(null)
  })
}

const SETTINGS_KEY = 'otherworld-bond-settings'

export function loadSettings(): Settings {
  const d = defaultSettings()
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    const s = raw ? (JSON.parse(raw) as Partial<Settings>) : loadSave()?.settings
    if (s) return { ...d, ...s, hud: { ...d.hud, ...(s.hud ?? {}) } }
  } catch { /* 기본값 사용 */ }
  return d
}

export function writeSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}
