import { JOBS, RACES, RARITY_COLOR, rollRace, type JobId, type RaceDef } from '../data'
import { MODEL_PRESETS, HAIR_COLORS, OUTFIT_COLORS } from '../char/avatar'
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
    <div class="logo"><h1>이계연</h1><div class="hanja">異界緣</div><div class="sub">체험판 · 1장 첫 번째 문</div></div>
    <div class="menu-col">
      ${hasSave ? '<button class="btn primary" data-a="cont">이어하기</button>' : ''}
      <button class="btn ${hasSave ? '' : 'primary'}" data-a="start">새로 시작</button>
      <button class="btn" data-a="settings">설정</button>
    </div>
    <div class="version">체험판 0.1</div>
  </div>`)
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => cb[b.dataset.a as 'start'](), { once: false }))
  document.body.appendChild(el)
  return el
}

// ───── 캐릭터 만들기 ─────
export interface CreateResult { name: string; job: JobId; look: Look; vrm: ArrayBuffer | null }

export function createScreen(onChange: (job: JobId, look: Look, vrm: ArrayBuffer | null) => void, onDone: (r: CreateResult) => void, onBack: () => void) {
  let job: JobId = 'swordsman'
  const look: Look = { model: 0, hair: MODEL_PRESETS[0].hair, skin: MODEL_PRESETS[0].skin, outfit: MODEL_PRESETS[0].outfit, height: 1 }
  let vrm: ArrayBuffer | null = null
  const el = h(`<div class="create">
    <div class="side panel">
      <h2>캐릭터 만들기</h2>
      <h3>이름</h3>
      <input type="text" maxlength="12" placeholder="이름 (최대 12자)" data-k="name" />
      <h3>직업</h3>
      <div class="cards" data-k="jobs"></div>
      <div class="jobdesc" data-k="jobdesc"></div>
      <h3>기본 모델</h3>
      <div class="cards" data-k="models"></div>
      <h3>머리 색</h3>
      <div class="swatches" data-k="hair"></div>
      <h3>옷 색</h3>
      <div class="swatches" data-k="outfit"></div>
      <h3>키</h3>
      <input type="range" min="0.9" max="1.1" step="0.01" value="1" data-k="height" style="width:100%" />
      <h3>VRM 모델 불러오기 (선택)</h3>
      <div class="row"><label class="btn" style="flex:1;text-align:center">VRM 파일 고르기<input type="file" accept=".vrm" data-k="vrm" hidden /></label><button class="btn" data-k="vrmclear">기본으로</button></div>
      <div class="note" data-k="vrmnote">VRoid Studio 등에서 만든 .vrm 파일을 쓸 수 있어요. 종족 특징(귀, 꼬리 등)은 기본 모델에만 보여요.</div>
      <div class="row end"><button class="btn" data-k="back">뒤로</button><button class="btn primary" data-k="next">종족 뽑기로</button></div>
    </div>
  </div>`)
  const k = (n: string) => el.querySelector(`[data-k="${n}"]`) as HTMLElement
  const refresh = () => {
    k('jobs').innerHTML = (Object.keys(JOBS) as JobId[]).map((id) => `<button class="card ${id === job ? 'on' : ''}" data-job="${id}"><b>${JOBS[id].name}</b><small>${JOBS[id].line} · ${JOBS[id].role}</small></button>`).join('')
    const j = JOBS[job]
    k('jobdesc').innerHTML = `무기: ${j.weapons.map((w) => w.name).join(' / ')}<br>스킬: ${j.skills.map((s) => s.name).join(', ')}<br>궁극기: ${j.ultimate.name}`
    k('models').innerHTML = MODEL_PRESETS.map((m, i) => `<button class="card ${i === look.model ? 'on' : ''}" data-model="${i}"><b>${m.name.slice(-1)}</b><small>${m.long ? '긴 머리' : '짧은 머리'}</small></button>`).join('')
    k('hair').innerHTML = HAIR_COLORS.map((c) => `<button class="swatch ${c === look.hair ? 'on' : ''}" style="background:${c}" data-hair="${c}"></button>`).join('')
    k('outfit').innerHTML = OUTFIT_COLORS.map((c) => `<button class="swatch ${c === look.outfit ? 'on' : ''}" style="background:${c}" data-outfit="${c}"></button>`).join('')
    onChange(job, look, vrm)
  }
  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
    if (!t) return
    if (t.dataset.job) job = t.dataset.job as JobId
    if (t.dataset.model) {
      look.model = Number(t.dataset.model)
      const p = MODEL_PRESETS[look.model]
      look.hair = p.hair; look.skin = p.skin; look.outfit = p.outfit
    }
    if (t.dataset.hair) look.hair = t.dataset.hair
    if (t.dataset.outfit) look.outfit = t.dataset.outfit
    if (t.dataset.job || t.dataset.model || t.dataset.hair || t.dataset.outfit) refresh()
  })
  k('height').addEventListener('input', (e) => { look.height = Number((e.target as HTMLInputElement).value); onChange(job, look, vrm) })
  k('vrm').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0]
    if (!f) return
    if (f.size > 40 * 1024 * 1024) { k('vrmnote').textContent = '파일이 너무 커요 (40MB까지)'; return }
    vrm = await f.arrayBuffer()
    k('vrmnote').textContent = `불러온 모델: ${f.name} (${(f.size / 1024 / 1024).toFixed(1)}MB)` + (f.size > 12 * 1024 * 1024 ? ' · 12MB가 넘어서 다른 플레이어에게는 기본 모델로 보여요' : '')
    onChange(job, look, vrm)
  })
  k('vrmclear').addEventListener('click', () => { vrm = null; k('vrmnote').textContent = '기본 모델을 써요'; onChange(job, look, vrm) })
  k('back').addEventListener('click', () => { el.remove(); onBack() })
  k('next').addEventListener('click', () => {
    const name = (k('name') as HTMLInputElement).value.trim()
    if (!name) { (k('name') as HTMLInputElement).focus(); (k('name') as HTMLInputElement).placeholder = '이름을 적어 주세요!'; return }
    el.remove()
    onDone({ name, job, look: { ...look }, vrm })
  })
  k('name').addEventListener('keydown', (e) => e.stopPropagation())
  document.body.appendChild(el)
  refresh()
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
    <div class="tabs"><button data-t="char" class="on">캐릭터</button><button data-t="set">설정</button><button data-t="keys">조작법</button><button data-t="about">체험판</button></div>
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
      <tr><td>메뉴</td><td>Esc · 패드 Start</td></tr></table>`,
    about: () => `<p><b>이계연 체험판</b> — 1장 「첫 번째 문」</p>
      <p class="note">체험판에는 교역 도시, 서쪽 들판 일부, 고대 유적, 철갑 짐승의 굴과 직업 3개(전사·검객·마법사)가 들어 있어요.</p>
      <p class="note">온라인은 서버 없이 기기끼리 직접 연결돼요. 같은 체험판을 켠 사람이 근처에 보이고, 채팅과 파티 초대를 할 수 있어요. 몬스터와 퀘스트 진행은 각자 따로예요.</p>
      <p class="note">저장은 이 기기의 브라우저(앱) 안에만 돼요.</p>`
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
      else { const kk = key as 'tutorial' | 'online'; s[kk] = !s[kk]; if (kk === 'online') reload = true }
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
    hooks.applySettings(false)
  })
  el.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (t.dataset.range === 'sensitivity') { s.sensitivity = Number(t.value); hooks.applySettings(false) }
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
