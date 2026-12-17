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
}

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
  pos: [number, number, number]
  settings: Settings
  hasVrm: boolean
}

export interface Settings {
  quality: 'low' | 'high'
  tutorial: boolean
  online: boolean
  hitFx: 'full' | 'calm'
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
