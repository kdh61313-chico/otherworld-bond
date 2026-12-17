import { JOBS, JOB_ORDER, RACES, RARITY_COLOR, rollRace, type JobId, type RaceDef } from '../data'
import { WEAPON_LOOKS } from '../char/weapons'
import { MODEL_PRESETS, HAIR_COLORS, OUTFIT_COLORS, HAIR_STYLES, SKIN_TONES } from '../char/avatar'
import type { Look, Settings } from '../save'

export const h = (html: string) => {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild as HTMLElement
}
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

// ───── 타이틀 ─────
export function titleScreen(hasSave: boolean, cb: { start(): void; cont(): void; settings(): void }) {
  const el = h(`<div class="screen title-screen">
    <div class="logo">
      <div class="crest"></div>
      <h1>이계연</h1>
      <div class="hanja">異 界 緣</div>
      <div class="sub">두 세계를 잇는 인연의 이야기</div>
    </div>
    <nav class="menu-col">
      ${hasSave ? '<button class="tbtn primary" data-a="cont"><span>이어하기</span></button>' : ''}
      <button class="tbtn ${hasSave ? '' : 'primary'}" data-a="start"><span>새로운 여정</span></button>
      <button class="tbtn" data-a="settings"><span>설정</span></button>
    </nav>
    <div class="press">시즌 1 · 서쪽 왕국과 동쪽 제국</div>
    <div class="version">본편 0.2</div>
  </div>`)
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => cb[b.dataset.a as 'start']()))
  document.body.appendChild(el)
  return el
}

// ───── 캐릭터 만들기 ─────
export interface CreateResult { name: string; job: JobId; look: Look; vrm: ArrayBuffer | null; weaponLook: [number, number] }
export interface WeaponPick { show: 0 | 1; looks: [number, number] }

export function createScreen(onChange: (job: JobId, look: Look, vrm: ArrayBuffer | null, wp: WeaponPick) => void, onDone: (r: CreateResult) => void, onBack: () => void, onTurn?: (d: number) => void) {
  let job: JobId = 'swordsman'
  const p0 = MODEL_PRESETS[0]
  const look: Look = { model: 0, body: p0.body, style: p0.outfit, hairStyle: p0.hairStyle, hair: p0.hair, skin: SKIN_TONES[1], outfit: p0.outfitColor, height: 1, beard: false }
  let vrm: ArrayBuffer | null = null
  let tab: 'job' | 'look' | 'vrm' = 'job'
  const wp: WeaponPick = { show: 0, looks: [0, 0] }
  const el = h(`<div class="create">
    <div class="side panel ornate">
      <div class="ph"><h2>여정을 떠날 이</h2><small>캐릭터 만들기</small></div>
      <label class="field"><span>이름</span><input type="text" maxlength="12" placeholder="이름을 지어 주세요" data-k="name" /></label>
      <div class="seg" data-k="tabs"><button data-tab="job">직업</button><button data-tab="look">외형</button><button data-tab="vrm">VRM</button></div>
      <div class="tabbody" data-k="body"></div>
      <div class="row end"><button class="btn" data-k="back">뒤로</button><button class="btn primary" data-k="next">종족 뽑기로</button></div>
    </div>
    <div class="turn"><button class="btn round" data-turn="-1">◀</button><span>돌려 보기</span><button class="btn round" data-turn="1">▶</button></div>
  </div>`)
  const k = (n: string) => el.querySelector(`[data-k="${n}"]`) as HTMLElement
  const sw = (list: string[], cur: string, key: string) => `<div class="swatches">${list.map((c) => `<button class="swatch ${c === cur ? 'on' : ''}" style="--c:${c}" data-${key}="${c}"></button>`).join('')}</div>`
  const opt = (label: string, items: [string, string, boolean][]) => `<div class="grp"><h3>${label}</h3><div class="chips">${items.map(([v, t, on]) => `<button class="chip ${on ? 'on' : ''}" ${v}>${t}</button>`).join('')}</div></div>`
  const render = () => {
    el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab))
    if (tab === 'job') {
      const j = JOBS[job]
      k('body').innerHTML = `<div class="jobs">${JOB_ORDER.map((id) => `<button class="jcard ${id === job ? 'on' : ''}" data-job="${id}"><b>${JOBS[id].name}</b><small>${JOBS[id].line}</small><em>${JOBS[id].role}</em></button>`).join('')}</div>
        <div class="jobinfo">
        <div class="kv"><span>스킬</span><b>${j.skills.map((s) => s.name).join(' · ')}</b></div>
        <div class="kv"><span>궁극기</span><b class="gold">${j.ultimate.name}</b></div></div>
        <div class="kv"><span>무기</span><b>${j.weapons.map((w) => w.name).join(' · ')}</b></div>
        <p class="note">무기는 모험하면서 모양과 능력치가 다른 것을 얻어 바꿔 낄 수 있어요.</p>`
    } else if (tab === 'look') {
      k('body').innerHTML = `<div class="grp"><h3>추천 모습</h3><div class="chips">${MODEL_PRESETS.map((m, i) => `<button class="chip ${i === look.model ? 'on' : ''}" data-model="${i}">${m.name}</button>`).join('')}</div></div>`
        + opt('체형', [['data-body="m"', '남성', look.body === 'm'], ['data-body="f"', '여성', look.body === 'f']])
        + opt('옷차림', [['data-style="ranger"', '여행자 망토', look.style === 'ranger'], ['data-style="peasant"', '평상복', look.style === 'peasant']])
        + opt('머리 모양', HAIR_STYLES.map((n, i) => [`data-hs="${i}"`, n, i === look.hairStyle] as [string, string, boolean]).concat(look.body === 'm' ? [['data-beard="1"', look.beard ? '수염 있음' : '수염 없음', !!look.beard]] : []))
        + `<div class="grp"><h3>머리 색</h3>${sw(HAIR_COLORS, look.hair, 'hair')}</div>`
        + `<div class="grp"><h3>피부</h3>${sw(SKIN_TONES, look.skin, 'skin')}</div>`
        + `<div class="grp"><h3>옷 색</h3>${sw(OUTFIT_COLORS, look.outfit, 'outfit')}</div>`
        + `<div class="grp"><h3>키</h3><input type="range" min="0.92" max="1.08" step="0.01" value="${look.height}" data-k="height" /></div>`
    } else {
      k('body').innerHTML = `<p class="note">VRoid Studio 등에서 만든 <b>.vrm</b> 파일로 내 캐릭터를 쓸 수 있어요. 걷기, 공격 같은 동작은 자동으로 입혀져요. 종족 특징(귀, 꼬리 등)은 기본 모델에만 보여요.</p>
        <div class="row"><label class="btn" style="flex:1;text-align:center">VRM 파일 고르기<input type="file" accept=".vrm" data-k="vrm" hidden /></label><button class="btn" data-k="vrmclear">기본 모델로</button></div>
        <div class="note" data-k="vrmnote">${vrm ? 'VRM 모델을 쓰는 중이에요' : '지금은 기본 모델을 써요'}</div>`
      k('vrm').addEventListener('change', async (e) => {
        const f = (e.target as HTMLInputElement).files?.[0]
        if (!f) return
        if (f.size > 40 * 1024 * 1024) { k('vrmnote').textContent = '파일이 너무 커요 (40MB까지)'; return }
        vrm = await f.arrayBuffer()
        k('vrmnote').textContent = `불러온 모델: ${f.name} (${(f.size / 1024 / 1024).toFixed(1)}MB)` + (f.size > 12 * 1024 * 1024 ? ' · 12MB가 넘어서 다른 플레이어에게는 기본 모델로 보여요' : '')
        onChange(job, look, vrm, wp)
      })
      k('vrmclear').addEventListener('click', () => { vrm = null; k('vrmnote').textContent = '지금은 기본 모델을 써요'; onChange(job, look, vrm, wp) })
    }
    const hr = el.querySelector('[data-k="height"]')
    hr?.addEventListener('input', (e) => { look.height = Number((e.target as HTMLInputElement).value); onChange(job, look, vrm, wp) })
  }
  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
    if (!t) return
    const d = t.dataset
    if (d.turn) { onTurn?.(Number(d.turn)); return }
    if (d.tab) { tab = d.tab as typeof tab; render(); return }
    if (d.job) { job = d.job as JobId; wp.show = 0; wp.looks = [0, 0] }
    if (d.wshow) wp.show = Number(d.wshow) as 0 | 1
    if (d.wlook) { const [a, b] = d.wlook.split(':').map(Number); wp.looks[a] = b; wp.show = a as 0 | 1 }
    if (d.model) {
      look.model = Number(d.model)
      const p = MODEL_PRESETS[look.model]
      look.body = p.body; look.style = p.outfit; look.hairStyle = p.hairStyle; look.hair = p.hair; look.outfit = p.outfitColor; look.beard = false
    }
    if (d.body) { look.body = d.body as 'm' | 'f'; if (look.body === 'f') look.beard = false }
    if (d.style) look.style = d.style as 'peasant' | 'ranger'
    if (d.hs) look.hairStyle = Number(d.hs)
    if (d.beard) look.beard = !look.beard
    if (d.hair) look.hair = d.hair
    if (d.skin) look.skin = d.skin
    if (d.outfit) look.outfit = d.outfit
    if (d.job || d.wshow || d.wlook || d.model || d.body || d.style || d.hs || d.beard || d.hair || d.skin || d.outfit) { render(); onChange(job, look, vrm, wp) }
  })
  k('back').addEventListener('click', () => { el.remove(); onBack() })
  k('next').addEventListener('click', () => {
    const inp = k('name') as HTMLInputElement
    const name = inp.value.trim()
    if (!name) { inp.focus(); inp.placeholder = '이름을 적어 주세요!'; inp.parentElement!.classList.add('warn'); return }
    el.remove()
    onDone({ name, job, look: { ...look }, vrm, weaponLook: [...wp.looks] as [number, number] })
  })
  k('name').addEventListener('keydown', (e) => e.stopPropagation())
  document.body.appendChild(el)
  render()
  onChange(job, look, vrm, wp)
  return el
}

// ───── 종족 뽑기 ─────
export function gachaScreen(rerolls: number, onDone: (race: RaceDef, rerollsLeft: number) => void) {
  const el = h(`<div class="screen gacha">
    <button class="btn skip" data-k="skip">연출 건너뛰기</button>
    <div class="gate" data-k="gate"><div class="light"></div></div>
    <div class="result" data-k="result"></div>
    <div class="row" data-k="actions"></div>
  </div>`)
  const k = (n: string) => el.querySelector(`[data-k="${n}"]`) as HTMLElement
  let race: RaceDef = RACES[0]
  let left = rerolls
  let timers: number[] = []
  const show = () => {
    timers.forEach(clearTimeout)
    timers = []
    const gate = k('gate')
    gate.classList.add('open')
    k('result').innerHTML = `<div class="rarity" style="color:${RARITY_COLOR[race.rarity]}">${race.rarity}</div><div class="race" style="color:${RARITY_COLOR[race.rarity]}">${race.name}</div><div class="ability">${race.ability}</div>`
    k('result').classList.add('show')
    k('skip').classList.add('hidden')
    k('actions').innerHTML = `<button class="btn" data-a="re" ${left <= 0 ? 'disabled' : ''}>다시 뽑기 (${left}회 남음)</button><button class="btn primary" data-a="ok">이 종족으로 시작</button>`
  }
  const roll = () => {
    race = rollRace()
    const gate = k('gate')
    gate.classList.remove('open', 'legend')
    gate.style.setProperty('--glow', RARITY_COLOR[race.rarity])
    k('result').classList.remove('show')
    k('actions').innerHTML = ''
    k('skip').classList.remove('hidden')
    // 차원문이 열리며 빛의 색으로 등급을 알려줘요
    timers.push(window.setTimeout(() => gate.classList.add('open'), 500))
    if (race.rarity === '전설') timers.push(window.setTimeout(() => gate.classList.add('legend'), 1200))
    timers.push(window.setTimeout(show, race.rarity === '전설' ? 3000 : 2000))
  }
  k('skip').addEventListener('click', show)
  k('actions').addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a
    if (a === 're' && left > 0) { left--; roll() }
    if (a === 'ok') { el.remove(); onDone(race, left) }
  })
  document.body.appendChild(el)
  roll()
  return el
}

// ───── 대화창 ─────
export function dialogBox(lines: string[], onDone: () => void) {
  const el = h(`<div class="dialog panel"><div class="who"></div><div class="text"></div><div class="next">클릭 / F / Enter 로 넘기기</div></div>`)
  let i = 0
  const render = () => {
    const line = lines[i]
    const m = line.match(/^([^:()—]{1,8}):\s*(.*)$/)
    ;(el.querySelector('.who') as HTMLElement).textContent = m ? m[1] : ''
    ;(el.querySelector('.text') as HTMLElement).textContent = m ? m[2] : line
  }
  const next = () => {
    i++
    if (i >= lines.length) { el.remove(); removeEventListener('keydown', onKey); onDone() }
    else render()
  }
  const onKey = (e: KeyboardEvent) => {
    if (['KeyF', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); next() }
  }
  el.addEventListener('click', next)
  addEventListener('keydown', onKey, true)
  document.body.appendChild(el)
  render()
  return { el, next }
}

// ───── 메뉴 ─────
export interface MenuHooks {
  settings: Settings
  statsHtml(): string
  applySettings(reloadNeeded: boolean): void
  save(): void
  toTitle(): void
  wipe(): void
  close(): void
}

export function menuScreen(hooks: MenuHooks) {
  const el = h(`<div class="menu"><div class="win panel">
    <div class="tabs"><button data-t="char" class="on">캐릭터</button><button data-t="set">설정</button><button data-t="keys">조작법</button><button data-t="about">게임 정보</button></div>
    <div class="body" data-k="body"></div>
    <div class="foot"><button class="btn" data-a="save">저장</button><button class="btn" data-a="title">저장하고 타이틀로</button><button class="btn" data-a="wipe">데이터 지우기</button><button class="btn primary" data-a="close">계속하기</button></div>
  </div></div>`)
  const body = el.querySelector('[data-k="body"]') as HTMLElement
  const s = hooks.settings
  const tog = (key: string, on: boolean) => `<button class="toggle ${on ? 'on' : ''}" data-tog="${key}"></button>`
  const tabs: Record<string, () => string> = {
    char: () => hooks.statsHtml(),
    set: () => `
      <div class="opt"><span>그래픽 품질 <small class="note">(바꾸면 다시 불러와요)</small></span><select data-sel="quality"><option value="high" ${s.quality === 'high' ? 'selected' : ''}>높음</option><option value="low" ${s.quality === 'low' ? 'selected' : ''}>낮음 (폰 추천)</option></select></div>
      <div class="opt"><span>타격 연출</span><select data-sel="hitFx"><option value="full" ${s.hitFx === 'full' ? 'selected' : ''}>화려하게</option><option value="calm" ${s.hitFx === 'calm' ? 'selected' : ''}>절제되게</option></select></div>
      <div class="opt"><span>도움말 팝업</span>${tog('tutorial', s.tutorial)}</div>
      <div class="opt"><span>온라인 (주변 플레이어 보기) <small class="note">(바꾸면 다시 불러와요)</small></span>${tog('online', s.online)}</div>
      <h3>음성 채팅</h3>
      <div class="opt"><span>근접 음성 채팅 <small class="note">(마이크 사용, 온라인이 켜져 있어야 해요)</small></span>${tog('voice', s.voice)}</div>
      <div class="opt"><span>말하는 방식</span><select data-sel="voiceMode"><option value="ptt" ${s.voiceMode === 'ptt' ? 'selected' : ''}>누를 때만 (V 키 · 말하기 버튼)</option><option value="vad" ${s.voiceMode === 'vad' ? 'selected' : ''}>목소리 감지 (항상 켜기)</option></select></div>
      <div class="opt"><span>다른 사람 목소리 크기</span><input type="range" min="0" max="1.5" step="0.05" value="${s.voiceVol}" data-range="voiceVol" /></div>
      <p class="note">가까이 있는 사람일수록 크게 들리고, 멀어지면 작아져요. 파티원 목소리는 거리와 상관없이 들려요.</p>
      <h3>조작</h3>
      <div class="opt"><span>카메라 감도</span><input type="range" min="0.3" max="2" step="0.1" value="${s.sensitivity}" data-range="sensitivity" /></div>
      <h3 style="margin:16px 0 4px;color:var(--accent);font-size:14px">화면 표시 (HUD)</h3>
      <div class="opt"><span>나침반</span>${tog('hud.compass', s.hud.compass)}</div>
      <div class="opt"><span>미니맵</span>${tog('hud.minimap', s.hud.minimap)}</div>
      <div class="opt"><span>퀘스트</span>${tog('hud.quest', s.hud.quest)}</div>
      <div class="opt"><span>채팅창</span>${tog('hud.chat', s.hud.chat)}</div>
      <div class="opt"><span>파티 정보</span>${tog('hud.party', s.hud.party)}</div>`,
    keys: () => `<table>
      <tr><td>이동</td><td>WASD / 방향키 · 왼쪽 조이스틱</td></tr>
      <tr><td>카메라</td><td>화면 클릭 후 마우스 · 오른쪽 스틱 · 화면 오른쪽 드래그</td></tr>
      <tr><td>기본 공격</td><td>마우스 왼쪽 · 패드 X(□)</td></tr>
      <tr><td>회피</td><td>Shift / 마우스 오른쪽 · 패드 B(○)</td></tr>
      <tr><td>점프 · 경공</td><td>Space (공중에서 한 번 더, 누르고 있으면 활공) · 패드 A(✕)</td></tr>
      <tr><td>스킬</td><td>1·2·3 또는 Q·E·R · 패드 LB, RB, RT</td></tr>
      <tr><td>궁극기</td><td>4 또는 Z · 패드 LT</td></tr>
      <tr><td>무기 교체</td><td>Tab · 패드 Y(△)</td></tr>
      <tr><td>대화 · 상호작용</td><td>F · 패드 십자키 위</td></tr>
      <tr><td>회복약</td><td>H · 패드 십자키 아래</td></tr>
      <tr><td>채팅 · 파티</td><td>Enter · P</td></tr>
      <tr><td>음성 채팅 말하기</td><td>V (누르고 있는 동안) · 화면의 말하기 버튼</td></tr>
      <tr><td>메뉴</td><td>Esc · 패드 Start</td></tr></table>`,
    about: () => `<p><b>이계연(異界緣)</b> 본편 · 시즌 1 「서쪽 왕국과 동쪽 제국」</p>
      <p class="note">지금은 1장 「첫 번째 문」까지 할 수 있어요. 교역 도시, 서쪽 들판, 늑대 언덕, 고대 유적, 철갑 짐승의 굴이 열려 있고, 다음 장은 차례로 이어져요.</p>
      <p class="note">온라인은 서버 없이 기기끼리 직접 연결돼요. 근처 플레이어가 보이고 채팅, 파티, 근접 음성 채팅을 할 수 있어요. 몬스터와 퀘스트 진행은 각자 따로예요.</p>
      <p class="note">저장은 이 기기의 브라우저(앱) 안에만 돼요.</p>
      <h3>만든 이와 에셋</h3>
      <p class="note">3D 모델과 동작: Quaternius, KayKit(Kay Lousberg) — CC0 무료 에셋. 글씨체: 송명, 나눔명조, 고운바탕 — SIL Open Font License.</p>`
  }
  let tab = 'char'
  const render = () => {
    body.innerHTML = tabs[tab]()
    el.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab))
  }
  let reload = false
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const tabBtn = t.closest<HTMLButtonElement>('[data-t]')
    if (tabBtn) { tab = tabBtn.dataset.t!; render() }
    const tg = t.closest<HTMLButtonElement>('[data-tog]')
    if (tg) {
      const key = tg.dataset.tog!
      if (key.startsWith('hud.')) { const kk = key.slice(4) as keyof Settings['hud']; s.hud[kk] = !s.hud[kk] }
      else { const kk = key as 'tutorial' | 'online' | 'voice'; s[kk] = !s[kk]; if (kk === 'online') reload = true }
      render()
      hooks.applySettings(false)
    }
    const a = t.closest<HTMLButtonElement>('[data-a]')?.dataset.a
    if (a === 'save') { hooks.save(); (t as HTMLButtonElement).textContent = '저장했어요' }
    if (a === 'title') { el.remove(); hooks.save(); hooks.toTitle() }
    if (a === 'wipe' && confirm('저장 데이터를 모두 지울까요? 되돌릴 수 없어요.')) { el.remove(); hooks.wipe() }
    if (a === 'close' || t === el) { el.remove(); hooks.applySettings(reload); hooks.close() }
  })
  el.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement
    if (t.dataset.sel === 'quality') { s.quality = t.value as Settings['quality']; reload = true }
    if (t.dataset.sel === 'hitFx') s.hitFx = t.value as Settings['hitFx']
    if (t.dataset.sel === 'voiceMode') s.voiceMode = t.value as Settings['voiceMode']
    hooks.applySettings(false)
  })
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.range === 'sensitivity') { s.sensitivity = Number(t.value); hooks.applySettings(false) }
    if (t.dataset.range === 'voiceVol') { s.voiceVol = Number(t.value); hooks.applySettings(false) }
  })
  document.body.appendChild(el)
  render()
  return el
}

export function settingsOnly(settings: Settings, onClose: () => void) {
  return menuScreen({
    settings,
    statsHtml: () => '<p class="note">게임을 시작하면 캐릭터 정보가 여기에 보여요.</p>',
    applySettings: () => {},
    save: () => {},
    toTitle: onClose,
    wipe: () => { localStorage.clear(); indexedDB.deleteDatabase('otherworld-bond'); location.reload() },
    close: onClose
  })
}

export { esc }
