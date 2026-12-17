import './styles.css'
import * as THREE from 'three'
import { Renderer } from './engine/renderer'
import { World, CITY_SPAWN } from './world/world'
import { Avatar } from './char/avatar'
import { JOBS, type JobId } from './data'
import { loadSave, writeSave, loadSettings, writeSettings, storeVrm, loadVrm, type SaveData, type Look } from './save'
import { titleScreen, createScreen, gachaScreen, settingsOnly } from './ui/screens'
import { Game } from './game/game'

const app = document.getElementById('app')!
const loading = document.createElement('div')
loading.className = 'loading'
loading.textContent = '불러오는 중'
document.body.appendChild(loading)

const settings = loadSettings()
const renderer = new Renderer(app, settings.quality)
const world = new World(settings.quality)
renderer.scene.add(world.group)

let mode: 'title' | 'create' | 'game' = 'title'
let game: Game | null = null
let preview: Avatar | null = null
let t = 0

// 타이틀 화면에서는 카메라가 도시 위를 천천히 돌아요
function titleCamera(dt: number) {
  t += dt * 0.05
  const cam = renderer.camera
  cam.position.set(Math.cos(t) * 70, 32, Math.sin(t) * 70)
  cam.lookAt(-20, 4, 0)
  renderer.followSun(new THREE.Vector3(0, 0, 0))
}

const PREVIEW_POS = new THREE.Vector3(8, 0, 8)
function createCamera() {
  const cam = renderer.camera
  const h = preview?.height ?? 1.8
  cam.position.set(PREVIEW_POS.x + 1.3, h * 0.7, PREVIEW_POS.z + 4.2)
  cam.lookAt(PREVIEW_POS.x + 0.9, h * 0.55, PREVIEW_POS.z)
  renderer.followSun(PREVIEW_POS)
}

function setPreview(job: JobId, look: Look, vrm: ArrayBuffer | null) {
  preview?.dispose()
  preview = new Avatar(look, 'human')
  preview.setWeapon(JOBS[job].weapons[0])
  preview.root.position.copy(PREVIEW_POS)
  preview.root.rotation.y = 0.3
  renderer.scene.add(preview.root)
  if (vrm) {
    const p = preview
    p.loadVrm(vrm).catch(() => alert('VRM 파일을 읽지 못했어요. 다른 파일을 골라 주세요.'))
  }
}

function showTitle() {
  mode = 'title'
  const save = loadSave()
  const el = titleScreen(!!save, {
    start: () => { el.remove(); startCreate() },
    cont: () => { el.remove(); void startGame(save!) },
    settings: () => {
      const before = JSON.stringify([settings.quality, settings.online])
      settingsOnly(settings, () => {
        writeSettings(settings)
        if (before !== JSON.stringify([settings.quality, settings.online])) location.reload()
      })
    }
  })
}

function startCreate() {
  mode = 'create'
  let chosen: { job: JobId; look: Look; vrm: ArrayBuffer | null } = { job: 'swordsman', look: { model: 0, hair: '', skin: '', outfit: '', height: 1 }, vrm: null }
  createScreen(
    (job, look, vrm) => {
      const changed = job !== chosen.job || vrm !== chosen.vrm || JSON.stringify(look) !== JSON.stringify(chosen.look) || !preview
      chosen = { job, look: { ...look }, vrm }
      if (changed) setPreview(job, look, vrm)
    },
    (r) => {
      gachaScreen(3, async (race, left) => {
        preview?.dispose()
        preview = null
        const save: SaveData = {
          version: 1,
          name: r.name,
          job: r.job,
          race: race.id,
          rerolls: left,
          look: r.look,
          level: 1,
          xp: 0,
          quest: 0,
          questCount: 0,
          potions: 3,
          weapon: 0,
          pos: [CITY_SPAWN.x, 0, CITY_SPAWN.z],
          settings,
          hasVrm: !!r.vrm
        }
        await storeVrm(r.vrm).catch(() => {})
        writeSave(save)
        intro(() => void startGame(save))
      })
    },
    () => { preview?.dispose(); preview = null; showTitle() }
  )
}

function intro(next: () => void) {
  const f = document.createElement('div')
  f.className = 'fade on'
  f.innerHTML = '덜컹이던 마차가 멈춰 섰다.<br><br>대륙 한가운데, 서쪽 왕국과 동쪽 제국 사이의 교역 도시.<br>새로운 모험가의 첫날이 시작된다.'
  document.body.appendChild(f)
  setTimeout(() => { next(); f.classList.remove('on'); setTimeout(() => f.remove(), 900) }, 4200)
}

async function startGame(save: SaveData) {
  save.settings = settings
  const vrm = save.hasVrm ? await loadVrm().catch(() => null) : null
  game = new Game(renderer, world, save, vrm, () => {
    game?.destroy()
    location.reload()
  })
  mode = 'game'
  if (location.search.includes('debug')) (globalThis as unknown as { __game: Game }).__game = game
}

let last = performance.now()
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (mode === 'game' && game) game.update(dt)
  else if (mode === 'create') { preview?.update(dt, 0); createCamera() }
  else titleCamera(dt)
  renderer.render()
  requestAnimationFrame(frame)
}

// 첫 화면을 그린 뒤 로딩 표시를 지워요
renderer.render()
loading.remove()
showTitle()
requestAnimationFrame(frame)
addEventListener('beforeunload', () => game?.persist())
