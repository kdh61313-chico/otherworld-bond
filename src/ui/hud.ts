import { className, ultName } from '../classes'
import { itemIcon } from './icons'
import { QUESTS, CHAPTERS } from '../data'
import { CORE as BOUNDS, WORLD, CTOWNS, LANDMARKS } from '../world/continent'
import { paintMap, MAP_W, MAP_H } from './mapart'
import { paintWorld, drawTown, drawTownLabel, WW, WH, MapTiles, TILE } from './worldmap'
import { masterOf, trialSpot } from '../game/masters'
import { titleName, awkNeed } from '../content'
import type { Game } from '../game/game'
import { caveAt } from '../world/caves'

const h = (html: string) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild as HTMLElement
}

export class Hud {
  private bossLag = 1
  // 보스 등장 이름표 (화면 가운데 크게)
  // 보스 기술 이름: 체력바 아래에 잠깐
  bossCall(text: string) {
    const el = this.el.bosscall
    if (!el) return
    el.textContent = `「${text}」`
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on')
  }
  bossCard(title: string, name: string) {
    this.el.bctitle.textContent = title
    this.el.bcname.textContent = name
    const c = this.el.bosscard
    c.classList.remove('hidden', 'show'); void c.offsetWidth; c.classList.add('show')
    clearTimeout(this.bcT); this.bcT = window.setTimeout(() => c.classList.add('hidden'), 3200)
  }
  private bcT = 0
  // 완벽 회피: 화면 가장자리가 푸르게 번쩍여요
  // 연격 수: 10, 30, 50, 100 마다 등급이 올라요
  chain(n: number, broke = false) {
    const el = this.el.chain
    if (!el) return
    if (n <= 1) {
      if (broke) { el.classList.add('broke'); setTimeout(() => el.classList.remove('show', 'broke'), 600) }
      else el.classList.remove('show')
      return
    }
    const g = n >= 100 ? ['SSS', '무쌍'] : n >= 50 ? ['S', '난무'] : n >= 30 ? ['A', '맹공'] : n >= 10 ? ['B', '연타'] : ['', '']
    el.innerHTML = `<b>${n}</b><i>연격</i>${g[0] ? `<em data-g="${g[0]}">${g[0]} · ${g[1]}</em>` : ''}<span>피해 +${Math.min(30, n)}%</span>`
    el.classList.add('show'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop')
  }
  perfectFlash() {
    const f = this.el.pdflash
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on')
  }
  root: HTMLElement
  private el: Record<string, HTMLElement> = {}
  private mapCtx: CanvasRenderingContext2D
  private mapBg: HTMLCanvasElement
  private worldBg: HTMLCanvasElement | null = null
  private tiles = new MapTiles()
  /** 보이는 범위의 자세한 지도 조각을 그려요 (없으면 그리기를 예약해요) */
  private drawTiles(x: CanvasRenderingContext2D, x0: number, z0: number, x1: number, z1: number, X: (v: number) => number, Z: (v: number) => number, sc: number, budget = 4) {
    const t0 = Math.floor(x0 / TILE), t1 = Math.floor(x1 / TILE), u0 = Math.floor(z0 / TILE), u1 = Math.floor(z1 / TILE)
    for (let tz = u0; tz <= u1; tz++) for (let tx = t0; tx <= t1; tx++) {
      if ((tx + 1) * TILE < WORLD.minX || tx * TILE > WORLD.maxX || (tz + 1) * TILE < WORLD.minZ || tz * TILE > WORLD.maxZ) continue
      const c = this.tiles.get(tx, tz)
      if (c) x.drawImage(c, X(tx * TILE), Z(tz * TILE), TILE * sc + 0.5, TILE * sc + 0.5)
    }
    this.tiles.trim(24)
    this.tiles.pump(budget)
  }
  private toastT = 0
  private hintT = 0
  private shownHints = new Set<string>()
  chatInput: HTMLInputElement
  private chatMode: HTMLSelectElement

  constructor(private game: Game) {
    this.root = h(`<div id="hud">
      <div class="pframe panel" data-k="pframe">
        <div class="name"><b data-k="pname"></b><span data-k="plv"></span></div>
        <div class="bar hp"><i data-k="hp"></i><b data-k="hpt"></b></div>
        <div class="bar mp" data-k="mpbar"><i data-k="mp"></i><b data-k="mpt"></b></div>
        <div class="bar xp"><i data-k="xp"></i></div>
        <div class="buffs" data-k="buffs"></div>
      </div>
      <div class="party" data-k="party"></div>
      <div class="compass panel" data-k="compass"><div class="strip" data-k="strip"></div></div>
      <div class="clock" data-k="clock"></div>
      <div class="streak" data-k="streak"><b></b><span class="sb"><i></i></span><small></small></div>
      <div class="bossbar panel hidden" data-k="boss"><div class="bossrow"><span class="bphase" data-k="bossphase"></span><span data-k="bossname"></span></div><div class="bar hp"><b data-k="bosslag"></b><i data-k="bosshp"></i><u class="tick t50"></u><u class="tick t25"></u></div><div class="bar stag"><i data-k="bossstag"></i></div><div class="bosscall" data-k="bosscall"></div></div>
      <div class="bosscard hidden" data-k="bosscard"><small data-k="bctitle"></small><h2 data-k="bcname"></h2><span class="bcline"></span></div>
      <div class="pdflash" data-k="pdflash"></div>
      <div class="chain" data-k="chain"></div>
      <div class="minimap panel" data-k="minimap"><canvas width="340" height="340" data-k="map"></canvas></div>
      <div class="zone" data-k="zone"></div>
      <div class="quest panel" data-k="quest"><div class="t" data-k="qt"></div><div class="g" data-k="qg"></div></div>
      <div class="top-btns" data-k="topbtns">
        <button class="btn" data-k="bmenu">메뉴</button>
        <button class="btn" data-k="bchat">채팅</button>
        <button class="btn" data-k="bparty">파티</button>
      </div>
      <div class="chat panel" data-k="chat">
        <div class="log" data-k="log"></div>
        <div class="input"><select data-k="mode"><option value="all">전체</option><option value="party">파티</option></select><input data-k="cin" maxlength="120" placeholder="Enter로 채팅" /></div>
      </div>
      <div class="skills" data-k="skills"></div>
      <div class="prompt panel hidden" data-k="prompt"></div>
      <div class="toast" data-k="toast"></div>
      <div class="loot" data-k="loot"></div>
      <div class="hint panel hidden" data-k="hint"></div>
      <div class="invite panel hidden" data-k="invite"></div>
      <div class="mic hidden" data-k="mic"><i></i><span data-k="mict">마이크</span></div>
      <div class="zone-banner" data-k="zbanner"><div class="zn" data-k="zbn"></div><div class="zl"><span class="zs" data-k="zbs"></span></div></div>
      <div class="dead hidden" data-k="dead">쓰러졌어요… 잠시 뒤 교역 도시에서 깨어나요</div>
    </div>`)
    this.root.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.el[e.dataset.k!] = e))
    document.body.appendChild(this.root)
    this.mapCtx = (this.el.map as HTMLCanvasElement).getContext('2d')!
    this.mapBg = this.drawMapBg()
    // 대륙 지도는 조금 뒤에 그려 둬요 (처음 화면이 늦게 뜨지 않게)
    setTimeout(() => { this.worldBg = paintWorld() }, 2500)
    this.chatInput = this.el.cin as HTMLInputElement
    this.chatMode = this.el.mode as HTMLSelectElement
    this.buildSkills()
    this.buildCompass()

    this.chatInput.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Enter') {
        const t = this.chatInput.value.trim()
        if (t) game.sendChat(t, this.chatMode.value === 'party')
        this.chatInput.value = ''
        this.chatInput.blur()
        this.el.chat.classList.remove('open')
      }
      if (e.key === 'Escape') this.chatInput.blur()
    })
    this.chatInput.addEventListener('focus', () => (game.input.enabled = false))
    this.chatInput.addEventListener('blur', () => (game.input.enabled = true))
    this.el.bmenu.addEventListener('click', () => game.openMenu())
    this.el.bchat.addEventListener('click', () => this.focusChat())
    this.el.bparty.addEventListener('click', () => game.partyAction())
    this.el.prompt.addEventListener('click', () => game.input.press('interact'))
    this.applyHudSettings()
  }

  applyHudSettings() {
    const s = this.game.save.settings.hud
    this.el.compass.classList.toggle('hidden', !s.compass)
    this.el.minimap.classList.toggle('hidden', !s.minimap)
    this.el.zone.classList.toggle('hidden', !s.minimap)
    this.el.quest.classList.toggle('hidden', !s.quest)
    this.el.chat.classList.toggle('hidden', !s.chat)
    this.el.party.classList.toggle('hidden', !s.party)
  }

  focusChat() {
    this.el.chat.classList.remove('hidden')
    this.el.chat.classList.add('open')
    this.chatInput.focus()
  }

  buildSkills() {
    const g = this.game
    const job = g.player.job
    const slots = [
      { k: '좌클릭', name: '공격', id: 'atk' },
      { k: '1', name: job.skills[0].name, id: 's0' },
      { k: '2', name: job.skills[1].name, id: 's1' },
      { k: '3', name: job.skills[2].name, id: 's2' },
      { k: '4', name: ultName(job.ultimate.name, g.save.adv1, g.save.adv2), id: 'ult' },
      { k: 'H', name: '회복약', id: 'pot' },
      { k: 'Tab', name: '무기', id: 'wpn' }
    ]
    this.el.skills.innerHTML = ''
    for (const s of slots) {
      const cls = s.id === 'ult' ? 'slot panel ult' : s.id === 'pot' || s.id === 'wpn' ? 'slot panel small' : 'slot panel'
      const e = h(`<div class="${cls}">${s.id === 'ult' ? '<div class="fill"></div>' : ''}<span class="key">${s.k}</span><span class="lbl">${s.name}</span><div class="cd" style="transform:scaleY(0)"></div><div class="cdn"></div></div>`)
      e.dataset.id = s.id
      this.el.skills.appendChild(e)
      this.el['slot_' + s.id] = e
    }
  }

  private buildCompass() {
    const strip = this.el.strip
    const names: Record<number, string> = { 0: '북', 90: '동', 180: '남', 270: '서' }
    for (let d = 0; d < 360; d += 15) {
      const t = document.createElement('div')
      t.className = 'tick' + (names[d] ? ' cardinal' : '')
      t.textContent = names[d] ?? (d % 45 === 0 ? '◆' : '·')
      t.dataset.deg = String(d)
      strip.appendChild(t)
    }
    const m = document.createElement('div')
    m.className = 'marker'
    m.textContent = '◆'
    const dist = document.createElement('div')
    dist.className = 'dist'
    strip.append(m, dist)
    this.el.cmarker = m
    this.el.cdist = dist
  }

  private drawMapBg() { return paintMap() }

  // 화면 위쪽 큰 글씨 (지역 이름, 업적)
  banner(title: string, sub: string) {
    this.el.zbn.textContent = title
    this.el.zbs.textContent = sub
    const b = this.el.zbanner
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on')
    this.bannerT = 3.6
  }

  // 오른쪽에 쌓이는 획득 알림
  loot(text: string, color: string, icon = '') {
    const d = document.createElement('div')
    d.className = 'li'
    d.style.setProperty('--c', color)
    d.textContent = '+ ' + text
    if (icon) d.insertAdjacentHTML('afterbegin', icon)
    this.el.loot.appendChild(d)
    while (this.el.loot.children.length > 6) this.el.loot.firstElementChild!.remove()
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 500) }, 3200)
  }

  toast(msg: string) {
    this.el.toast.textContent = msg
    this.el.toast.style.opacity = '1'
    this.toastT = 2.2
  }

  hint(id: string, msg: string) {
    if (!this.game.save.settings.tutorial || this.shownHints.has(id)) return
    this.shownHints.add(id)
    this.el.hint.innerHTML = `💡 ${msg}<span class="x">(설정에서 도움말을 끌 수 있어요)</span>`
    this.el.hint.classList.remove('hidden')
    this.hintT = 7
  }

  log(text: string, cls = '') {
    const d = document.createElement('div')
    if (cls) d.className = cls
    d.textContent = text
    this.el.log.appendChild(d)
    while (this.el.log.children.length > 60) this.el.log.firstChild!.remove()
    this.el.log.scrollTop = 1e9
  }

  showInvite(name: string, accept: () => void) {
    const e = this.el.invite
    e.innerHTML = `<div><b>${name.replace(/[<>&]/g, '')}</b> 님이 파티에 초대했어요</div><div class="row"><button class="btn primary">수락</button><button class="btn">거절</button></div>`
    e.classList.remove('hidden')
    const [ok, no] = e.querySelectorAll('button')
    ok.onclick = () => { accept(); e.classList.add('hidden') }
    no.onclick = () => e.classList.add('hidden')
  }

  setMic(active: boolean, talking: boolean) {
    this.el.mic.classList.toggle('hidden', !active)
    this.el.mic.classList.toggle('on', talking)
    this.el.mict.textContent = talking ? '말하는 중' : this.game.save.settings.voiceMode === 'ptt' ? 'V 키로 말하기' : '듣는 중'
  }
  setDead(on: boolean) { this.el.dead.classList.toggle('hidden', !on) }

  private streakPct = 0
  /** 연속 사냥 표시: n=0이면 숨겨요. pct<0이면 보너스 글씨는 그대로 둬요 */
  setStreak(n: number, left: number, pct: number) {
    const el = this.el.streak as HTMLElement | undefined
    if (!el) return
    if (n < 3) { el.classList.remove('on'); return }
    el.classList.add('on')
    if (pct >= 0) {
      this.streakPct = pct
      el.querySelector('b')!.textContent = `연속 ${n}`
      el.querySelector('small')!.textContent = pct ? `경험치 +${pct}%` : `10에서 보너스`
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop')
    }
    ;(el.querySelector('i') as HTMLElement).style.width = `${Math.round(left * 100)}%`
  }
  setClock(t: string) { if (this.el.clock && this.el.clock.textContent !== t) this.el.clock.textContent = t }

  setPrompt(text: string | null) {
    if (!text) { this.el.prompt.classList.add('hidden'); return }
    this.el.prompt.classList.remove('hidden')
    const key = this.game.input.usingGamepad ? '↑' : document.body.classList.contains('is-touch') ? '탭' : 'F'
    this.el.prompt.innerHTML = `<kbd>${key}</kbd>${text}`
  }

  renderParty() {
    const net = this.game.net
    this.el.party.innerHTML = ''
    if (!net) return
    for (const id of net.party) {
      const r = net.remotes.get(id)
      if (!r?.state) continue
      const k = Math.max(0, r.state.hp / r.state.mhp)
      this.el.party.appendChild(h(`<div class="m panel">${r.state.n.replace(/[<>&]/g, '')} <small>Lv.${r.state.lv}</small><div class="bar hp"><i style="transform:scaleX(${k})"></i></div></div>`))
    }
  }

  private partyT = 0
  private lastZone = ''
  private bannerT = 0
  update(dt: number) {
    const g = this.game
    const p = g.player
    this.el.pname.textContent = g.save.name
    this.el.plv.textContent = `Lv.${g.save.level} ${className(p.job.name, g.save.adv1, g.save.adv2)} · ${p.race.name}`
    this.el.hp.style.transform = `scaleX(${p.hp / p.maxHp})`
    this.el.hpt.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`
    this.el.mp.style.transform = `scaleX(${p.mp / p.maxMp})`
    this.el.mpt.textContent = `${p.job.resource} ${Math.floor(p.mp)}`
    this.el.mpbar.classList.toggle('ki', p.job.resource === '기')
    const lv = g.save.level
    const xpTable = g.xpTable
    const aw = g.save.awk
    const k = lv >= xpTable.length ? (aw ? aw.xp / awkNeed(aw.lv) : 0) : (g.save.xp - xpTable[lv - 1]) / (xpTable[lv] - xpTable[lv - 1])
    this.el.xp.classList.toggle('awk', lv >= xpTable.length)
    this.el.xp.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`

    // 스킬 칸
    const cds: Record<string, [number, number]> = {
      s0: [p.skillCd[0], p.job.skills[0].cooldown],
      s1: [p.skillCd[1], p.job.skills[1].cooldown],
      s2: [p.skillCd[2], p.job.skills[2].cooldown],
      pot: [p.potionCd, 4]
    }
    for (const [id, [cd, max]] of Object.entries(cds)) {
      const e = this.el['slot_' + id]
      ;(e.querySelector('.cd') as HTMLElement).style.transform = `scaleY(${cd > 0 ? cd / max : 0})`
      ;(e.querySelector('.cdn') as HTMLElement).textContent = cd > 0 ? Math.ceil(cd).toString() : ''
    }
    this.el.slot_pot.querySelector('.lbl')!.textContent = `회복약 ×${g.save.potions}`
    this.el.slot_wpn.querySelector('.lbl')!.textContent = p.weapon.name
    const ult = this.el.slot_ult
    ;(ult.querySelector('.fill') as HTMLElement).style.height = `${p.ult}%`
    ult.classList.toggle('ready', p.ult >= 100)

    // 퀘스트
    const q = QUESTS[g.save.quest]
    if (q) {
      this.el.qt.textContent = q.title
      this.el.qg.textContent = q.goal + (((q.kind === 'kill' || q.kind === 'event') && q.count) ? ` (${g.save.questCount}/${q.count})` : '')
    } else {
      const last = QUESTS[QUESTS.length - 1].chapter ?? 1
      this.el.qt.textContent = `${CHAPTERS[last] ?? last + '장'} 완료`
      this.el.qg.textContent = '다음 장은 업데이트로 이어져요. 자유롭게 돌아다녀 보세요'
    }

    // 나침반 (카메라가 보는 방향 기준)
    const heading = ((Math.atan2(-Math.sin(p.camYaw), Math.cos(p.camYaw)) * 180) / Math.PI + 360) % 360
    const w = this.el.compass.clientWidth
    const toX = (deg: number) => {
      let d = deg - heading
      d = ((d + 540) % 360) - 180
      return w / 2 + (d / 90) * (w / 2)
    }
    this.el.strip.querySelectorAll<HTMLElement>('.tick').forEach((t) => {
      const x = toX(Number(t.dataset.deg))
      t.style.left = x + 'px'
      t.style.display = x < -10 || x > w + 10 ? 'none' : 'block'
    })
    const marker = g.questMarker()
    if (marker) {
      const dx = marker.x - p.pos.x, dz = marker.y - p.pos.z
      const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360
      const x = Math.max(6, Math.min(w - 6, toX(deg)))
      this.el.cmarker.style.left = this.el.cdist.style.left = x + 'px'
      this.el.cmarker.style.display = this.el.cdist.style.display = 'block'
      this.el.cdist.textContent = Math.round(Math.hypot(dx, dz)) + 'm'
    } else this.el.cmarker.style.display = this.el.cdist.style.display = 'none'

    // 보스 체력
    const boss = g.enemies.boss()
    if (boss && boss.state !== 'idle') {
      this.el.boss.classList.remove('hidden')
      this.el.bossname.textContent = boss.def.name
      this.el.bossphase.textContent = boss.groggyT > 0 ? '그로기' : boss.phase3 ? '광폭' : boss.phase2 ? '분노' : ''
      this.el.boss.classList.toggle('enraged', boss.phase3)
      const f = Math.max(0, boss.hp / boss.maxHp)
      this.bossLag = this.bossLag < f ? f : this.bossLag + (f - this.bossLag) * Math.min(1, 0.05)
      this.el.bosshp.style.transform = `scaleX(${f})`
      this.el.bosslag.style.transform = `scaleX(${this.bossLag})`
      this.el.bossstag.style.transform = `scaleX(${boss.groggyT > 0 ? boss.groggyT / 5 : boss.stagger / 100})`
      this.el.bossstag.parentElement!.classList.toggle('full', boss.groggyT > 0)
    } else this.el.boss.classList.add('hidden')

    // 버프
    const buffs: string[] = []
    if (p.guardT > 0) buffs.push(p.job.id === 'taoist' ? '보호 결계' : '방패 막기')
    if (p.buffT > 0) buffs.push('불굴')
    if (g.save.food && g.save.food.until > Date.now()) buffs.push('음식')
    if (g.save.title) buffs.push(`「${titleName(g.save)}」`)
    this.el.buffs.innerHTML = buffs.map((b) => `<span>${b}</span>`).join('')

    const zi = g.zoneInfo()
    this.el.zone.textContent = zi.name
    if (zi.name !== this.lastZone) {
      this.lastZone = zi.name
      g.onZone(zi.name)
      this.banner(zi.name, zi.sub)
    }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) this.el.zbanner.classList.remove('on') }
    this.drawMinimap()

    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.el.toast.style.opacity = '0' }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.el.hint.classList.add('hidden') }
    this.partyT -= dt
    if (this.partyT <= 0) { this.partyT = 0.5; this.renderParty() }
  }

  private drawMinimap() {
    if (!this.game.save.settings.hud.minimap) return
    const g = this.game, p = g.player
    const x = this.mapCtx
    const S = 340, scale = 2.2 // 1m = 2.2px
    x.save()
    x.fillStyle = '#1a1a22'
    x.fillRect(0, 0, S, S)
    x.translate(S / 2, S / 2)
    const cave = g.world.inDungeon(p.pos.x) ? caveAt(p.pos.x) : null
    if (cave) {
      // 굴 안: 방과 통로를 그려요
      const X = (v: number) => (v - p.pos.x) * scale, Z = (v: number) => (v - p.pos.z) * scale
      x.strokeStyle = '#5c5248'; x.lineCap = 'round'
      for (const hl of cave.halls) { x.lineWidth = hl.w * scale; x.beginPath(); x.moveTo(X(hl.ax), Z(hl.az)); x.lineTo(X(hl.bx), Z(hl.bz)); x.stroke() }
      x.fillStyle = '#5c5248'
      for (const r of cave.rooms) { x.beginPath(); x.arc(X(r.x), Z(r.z), r.r * scale, 0, Math.PI * 2); x.fill() }
      x.fillStyle = '#7ad88a'; x.beginPath(); x.arc(X(cave.exit.x), Z(cave.exit.z), 6, 0, Math.PI * 2); x.fill()
      x.fillStyle = '#ffd76a'; x.font = 'bold 16px sans-serif'; x.textAlign = 'center'; x.fillText('★', X(cave.chest.x), Z(cave.chest.z) + 5)
    } else if (g.world.inDungeon(p.pos.x)) {
      x.fillStyle = '#4a443e'
      x.beginPath(); x.arc((g.world.dungeonCenter.x - p.pos.x) * scale, (g.world.dungeonCenter.z - p.pos.z) * scale, 30 * scale, 0, Math.PI * 2); x.fill()
    } else {
      if (this.worldBg) { x.imageSmoothingEnabled = true; x.drawImage(this.worldBg, (WORLD.minX - p.pos.x) * scale, (WORLD.minZ - p.pos.z) * scale, WW * scale, WH * scale) }
      else { x.fillStyle = '#d8c8a0'; x.fillRect(-S / 2, -S / 2, S, S) }
      { const half = S / 2 / scale; this.drawTiles(x, p.pos.x - half, p.pos.z - half, p.pos.x + half, p.pos.z + half, (v) => (v - p.pos.x) * scale, (v) => (v - p.pos.z) * scale, scale) }
      if (Math.abs(p.pos.x) < 1200 && Math.abs(p.pos.z) < 1200) x.drawImage(this.mapBg, (BOUNDS.minX - p.pos.x) * scale, (BOUNDS.minZ - p.pos.z) * scale, MAP_W * scale, MAP_H * scale)
      // 가까운 마을 그림과 이름
      for (const t of CTOWNS) {
        const dx = (t.x - p.pos.x) * scale, dz = (t.z - p.pos.z) * scale
        if (Math.abs(dx) > S / 2 + 60 || Math.abs(dz) > S / 2 + 60) continue
        x.save(); x.beginPath(); x.arc(dx, dz, t.r * scale, 0, 7); x.fillStyle = 'rgba(200,160,110,0.45)'; x.fill(); x.restore()
        drawTownLabel(x, t, dx, dz - 10, 1.2)
      }
    }
    const dot = (wx: number, wz: number, color: string, r = 4) => {
      x.fillStyle = color
      x.beginPath(); x.arc((wx - p.pos.x) * scale, (wz - p.pos.z) * scale, r, 0, Math.PI * 2); x.fill()
    }
    for (const e of g.enemies.enemies) if (!e.dead) dot(e.pos.x, e.pos.z, '#e2483b', e.def.kind === 'boss' ? 8 : 4)
    for (const n of g.npcs) dot(n.pos.x, n.pos.z, '#e8c77a', 5)
    if (g.net) for (const r of g.net.remotes.values()) if (r.avatar) dot(r.avatar.root.position.x, r.avatar.root.position.z, g.net.party.has(r.peerId) ? '#7fd7ff' : '#ffffff', 4)
    for (const sm of g.sideMarkers()) {
      const mx = Math.max(-S / 2 + 10, Math.min(S / 2 - 10, (sm.x - p.pos.x) * scale)), mz = Math.max(-S / 2 + 10, Math.min(S / 2 - 10, (sm.z - p.pos.z) * scale))
      x.fillStyle = sm.c; x.font = 'bold 18px sans-serif'; x.textAlign = 'center'; x.fillText('◆', mx, mz + 6)
    }
    const m = g.questMarker()
    if (m) {
      const mx = Math.max(-S / 2 + 10, Math.min(S / 2 - 10, (m.x - p.pos.x) * scale))
      const mz = Math.max(-S / 2 + 10, Math.min(S / 2 - 10, (m.y - p.pos.z) * scale))
      x.fillStyle = '#ffd23a'
      x.font = 'bold 22px sans-serif'
      x.textAlign = 'center'
      x.fillText('◆', mx, mz + 8)
    }
    // 나 (화살표)
    x.rotate(-p.yaw + Math.PI)
    x.fillStyle = '#7aff9a'
    x.beginPath(); x.moveTo(0, -10); x.lineTo(7, 8); x.lineTo(-7, 8); x.closePath(); x.fill()
    x.restore()
  }

  // ───── 큰 지도 (M · J) ─────
  openMap(onClose: () => void) {
    const g = this.game
    const bg = this.mapBg
    const wrap = document.createElement('div')
    wrap.className = 'bigmap'
    wrap.innerHTML = `<div class="bm-frame"><canvas></canvas><div class="bm-title">이계연 대륙</div>
      <div class="bm-legend"><span><i style="background:#3fd46a"></i>나</span><span><i style="background:#ffd23a"></i>목표</span><span><i style="background:#e8c77a"></i>사람</span><span><i style="background:#7fd7ff"></i>파티</span></div>
      <div class="bm-help">휠·두 손가락으로 확대 · 끌어서 움직이기 · M / Esc로 닫기</div><button class="btn bm-x">닫기</button></div>`
    const cv = wrap.querySelector('canvas')!
    const x = cv.getContext('2d')!
    const p = g.player
    let zoom = 7, cx = g.world.inDungeon(p.pos.x) ? 0 : p.pos.x, cz = g.world.inDungeon(p.pos.x) ? 0 : p.pos.z
    const fit = () => {
      const r = cv.getBoundingClientRect()
      cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio
    }
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const W = cv.width, H = cv.height
      const base = Math.min(W / WW, H / WH) * 0.98
      const sc = base * zoom
      cx = Math.max(WORLD.minX, Math.min(WORLD.maxX, cx)); cz = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, cz))
      const X = (wx: number) => W / 2 + (wx - cx) * sc, Z = (wz: number) => H / 2 + (wz - cz) * sc
      x.fillStyle = '#2a2018'; x.fillRect(0, 0, W, H)
      x.imageSmoothingEnabled = true
      const wb = this.worldBg ?? (this.worldBg = paintWorld())
      x.drawImage(wb, X(WORLD.minX), Z(WORLD.minZ), WW * sc, WH * sc)
      if (sc > 0.22) this.drawTiles(x, cx - W / 2 / sc, cz - H / 2 / sc, cx + W / 2 / sc, cz + H / 2 / sc, X, Z, sc, 14)
      x.drawImage(bg, X(BOUNDS.minX), Z(BOUNDS.minZ), MAP_W * sc, MAP_H * sc)
      // 도시와 마을 (가 본 곳만)
      const k = Math.max(0.6, Math.min(2.2, sc / devicePixelRatio * 6)) * devicePixelRatio
      for (const t of CTOWNS) {
        if (!g.fog.seen(t.x, t.z)) continue
        drawTown(x, t, X(t.x), Z(t.z), k)
        if (t.kind === 'capital' || t.kind === 'town' || t.kind === 'port' || zoom > 3) drawTownLabel(x, t, X(t.x), Z(t.z), k * 0.9)
        if (g.save.waystones?.includes(t.id)) { x.fillStyle = '#4ab8ff'; x.font = `${12 * k}px serif`; x.textAlign = 'center'; x.fillText('◈', X(t.x) - 14 * k, Z(t.z) - 8 * k) }
      }
      for (const l of LANDMARKS) if (g.fog.seen(l.x, l.z) && zoom > 2) { x.fillStyle = '#5a2a7a'; x.font = `${11 * k}px 'Song Myung', serif`; x.textAlign = 'center'; x.fillText('✦ ' + l.name, X(l.x), Z(l.z)) }
      // 받은 전직 시험의 시험터
      for (const id of Object.keys(g.save.side ?? {})) {
        if (!id.startsWith('t_')) continue
        const m = masterOf(id.slice(2)); if (!m) continue
        const [tx, tz] = trialSpot(m)
        x.fillStyle = '#ffd23a'; x.font = `bold ${18 * devicePixelRatio}px serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✦', X(tx), Z(tz))
      }
      // 안 가 본 곳은 검은 안개
      x.drawImage(g.fog.canvas(), X(WORLD.minX), Z(WORLD.minZ), WW * sc, WH * sc)
      const dot = (wx: number, wz: number, c: string, r: number) => { x.fillStyle = c; x.strokeStyle = '#1a1008'; x.lineWidth = 2 * devicePixelRatio; x.beginPath(); x.arc(X(wx), Z(wz), r * devicePixelRatio, 0, 7); x.fill(); x.stroke() }
      for (const n of g.npcs) if (g.fog.seen(n.pos.x, n.pos.z)) dot(n.pos.x, n.pos.z, '#e8c77a', 5)
      if (g.net) for (const r of g.net.remotes.values()) if (r.avatar && g.net.party.has(r.peerId)) dot(r.avatar.root.position.x, r.avatar.root.position.z, '#7fd7ff', 5)
      for (const sm of g.sideMarkers()) { x.fillStyle = sm.c; x.font = `bold ${20 * devicePixelRatio}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('◆', X(sm.x), Z(sm.z)) }
      const m = g.questMarker() ?? (g.world.inDungeon(p.pos.x) ? null : null)
      if (m) {
        const t = performance.now() / 300
        x.strokeStyle = '#ffd23a'; x.lineWidth = 3 * devicePixelRatio
        x.beginPath(); x.arc(X(m.x), Z(m.y), (12 + Math.sin(t) * 3) * devicePixelRatio, 0, 7); x.stroke()
        x.fillStyle = '#ffd23a'; x.font = `bold ${22 * devicePixelRatio}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('◆', X(m.x), Z(m.y))
      }
      if (!g.world.inDungeon(p.pos.x)) {
        x.save(); x.translate(X(p.pos.x), Z(p.pos.z)); x.rotate(-p.yaw + Math.PI)
        const k = devicePixelRatio
        x.fillStyle = '#3fd46a'; x.strokeStyle = '#0b2a14'; x.lineWidth = 2 * k
        x.beginPath(); x.moveTo(0, -13 * k); x.lineTo(9 * k, 10 * k); x.lineTo(0, 5 * k); x.lineTo(-9 * k, 10 * k); x.closePath(); x.fill(); x.stroke()
        x.restore()
      }
    }
    let drag: { x: number; y: number } | null = null
    const pts = new Map<number, { x: number; y: number }>()
    let pinch = 0
    cv.style.cursor = 'grab'
    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY } })
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) zoom = Math.max(0.9, Math.min(60, zoom * d / pinch))
        pinch = d
        return
      }
      if (!drag) return
      const sc = Math.min(cv.width / WW, cv.height / WH) * zoom / devicePixelRatio
      cx -= (e.clientX - drag.x) / sc; cz -= (e.clientY - drag.y) / sc
      drag = { x: e.clientX, y: e.clientY }
    })
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; drag = null }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up)
    cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.9, Math.min(60, zoom * (e.deltaY < 0 ? 1.18 : 0.85))) }, { passive: false })
    const close = () => { cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); removeEventListener('resize', fit); wrap.remove(); onClose() }
    const onKey = (e: KeyboardEvent) => { if (e.code === 'KeyJ' || e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); close() } }
    wrap.querySelector('.bm-x')!.addEventListener('click', close)
    addEventListener('keydown', onKey, true)
    addEventListener('resize', fit)
    document.body.appendChild(wrap)
    fit(); draw()
  }

  destroy() { this.root.remove() }
}
