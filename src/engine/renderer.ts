import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { PERF } from './perf'
import { atmos, installRim, WATER_MATS } from './atmos'

// 애니메이션 풍 툰 셰이딩에 쓰는 3단계 명암 텍스처
let gradient: THREE.DataTexture | null = null
export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient
  const data = new Uint8Array([70, 70, 70, 255, 165, 165, 165, 255, 255, 255, 255, 255])
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  gradient.minFilter = THREE.NearestFilter
  gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}

export function toon(color: number | string, opts: Partial<THREE.MeshToonMaterialParameters> = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts })
}

// 뒤집은 껍데기로 그리는 외곽선
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x15141c, side: THREE.BackSide })
export function addOutline(mesh: THREE.Mesh, thickness = 0.04) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat)
  o.scale.setScalar(1 + thickness)
  o.castShadow = false
  o.userData.outline = true
  mesh.add(o)
  return o
}

const _v = new THREE.Vector3(), _moon = new THREE.Vector3()
const _rp = new THREE.Vector3(), _rn = new THREE.Vector3(0, 1, 0), _rc = new THREE.Vector3(), _rm = new THREE.Matrix4(), _look = new THREE.Vector3(), _tgt = new THREE.Vector3()
const _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4()

export class Renderer {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  composer: EffectComposer | null = null
  bloom: UnrealBloomPass | null = null
  sky: THREE.Mesh
  sunDir = new THREE.Vector3(0.45, 0.8, 0.3).normalize()
  rays: ShaderPass | null = null
  grade: ShaderPass | null = null
  private clock = 0
  quality: 'low' | 'high'
  private reflRT: THREE.WebGLRenderTarget | null = null
  private reflCam = new THREE.PerspectiveCamera()
  private reflFrame = 0
  /** 자동 해상도: 버벅이면 화면 해상도를 조금씩 낮추고, 여유가 생기면 다시 올려요 */
  autoRes = true
  fps = 60
  resScale = 1
  private baseRatio = 1
  private fpsT = 0
  private fpsN = 0
  private lastT = 0
  private reflAuto = true
  private warmT = 0
  /** 순간이동처럼 한꺼번에 불러올 때 잠깐 재지 않게 */
  pauseMeasure(ms = 5000) { this.warmT = performance.now() + ms; this.fpsT = 0; this.fpsN = 0 }

  constructor(container: HTMLElement, quality: 'low' | 'high') {
    this.quality = quality
    // 높음 품질: 고급 재질 효과를 켜요 (재질이 처음 그려지기 전에 정해야 해요)
    if (quality === 'high' && !PERF.potato) { PERF.hq = true; installRim() }
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.baseRatio = Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25) * PERF.scale
    this.renderer.setPixelRatio(this.baseRatio)
    this.renderer.setSize(innerWidth, innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = !PERF.potato
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900)
    this.scene.fog = new THREE.Fog(0xbfd8ee, 80, 380)

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5b6b45, 1.4)
    this.scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.6)
    this.sun.castShadow = !PERF.potato
    const s = quality === 'high' ? 2048 : 1024
    this.sun.shadow.mapSize.set(s, s)
    const c = this.sun.shadow.camera
    const R = quality === 'high' ? 70 : 50
    c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 260
    this.sun.shadow.normalBias = 0.04
    this.sun.shadow.bias = -0.0005
    // 부드러운 그림자: 그림자 가장자리를 여러 점으로 흐리게 (해가 낮을수록 길고 부드럽게)
    if (PERF.hq) this.sun.shadow.radius = 3.2
    this.scene.add(this.sun, this.sun.target)

    // 은은한 주변 반사광 (금속과 돌 질감이 살아나요)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.35
    pmrem.dispose()

    this.sky = this.makeSky()
    this.scene.add(this.sky)

    if (quality === 'high') this.setupPost()
    if (PERF.hq) { this.reflRT = new THREE.WebGLRenderTarget(Math.round(innerWidth * 0.45), Math.round(innerHeight * 0.45), { type: THREE.HalfFloatType }); atmos.refl.value = this.reflRT.texture }
    addEventListener('resize', () => this.resize())
  }

  private makeSky() {
    const geo = new THREE.SphereGeometry(800, 48, 24)
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x4b86d6) },
        mid: { value: new THREE.Color(0xa9d0f2) },
        bottom: { value: new THREE.Color(0xf3e3c8) },
        sunDir: { value: this.sunDir },
        sunCol: { value: new THREE.Color(0xfff1d6) },
        night: { value: 0 },
        dusk: { value: 0 },
        time: { value: 0 },
        cloudy: { value: 1 },
      },
      vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol;
        uniform float night; uniform float dusk; uniform float time; uniform float cloudy; varying vec3 vPos;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * n2(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vPos); float h = d.y;
          vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bottom, smoothstep(0.0, -0.2, h));
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          // 해 (원반 + 번짐 + 노을 띠)
          float day = 1.0 - night;
          c += sunCol * (pow(sd, 900.0) * 6.0 + pow(sd, 40.0) * 0.45 + pow(sd, 6.0) * 0.18) * day;
          c += vec3(1.0, 0.55, 0.3) * dusk * pow(sd, 3.0) * smoothstep(0.35, -0.05, h) * 0.8;
          // 달 (해 반대편)
          float md = max(dot(d, -normalize(sunDir)), 0.0);
          c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.9993, 0.9996, md) * 1.6 + pow(md, 60.0) * 0.25) * night;
          // 별
          if (h > 0.0) {
            vec2 sp = d.xz / (h + 0.25) * 140.0; vec2 cell = floor(sp);
            float r = h21(cell); vec2 off = vec2(h21(cell + 3.1), h21(cell + 7.7)) - 0.5;
            float st = smoothstep(0.08, 0.0, length(fract(sp) - 0.5 - off * 0.6)) * step(0.93, r);
            st *= 0.6 + 0.4 * sin(time * 2.0 + r * 40.0);
            c += vec3(0.9, 0.95, 1.0) * st * night * smoothstep(0.0, 0.25, h);
          }
          // 구름 (천천히 흘러요)
          if (h > 0.0) {
            vec2 uv = d.xz / (h + 0.18) * 0.9 + vec2(time * 0.006, time * 0.002);
            float cl = fbm(uv * 1.6);
            cl = smoothstep(0.48, 0.78, cl) * smoothstep(0.0, 0.18, h) * cloudy;
            vec3 lit = mix(vec3(1.0), sunCol, 0.35) * (0.85 + 0.35 * pow(sd, 4.0));
            vec3 cc = mix(lit, vec3(0.16, 0.2, 0.32), night * 0.9);
            cc = mix(cc, vec3(1.0, 0.62, 0.42), dusk * 0.6);
            float shade = fbm(uv * 1.6 + 0.35);
            cc *= 0.82 + 0.25 * shade;
            c = mix(c, cc, cl * 0.92);
          }
          gl_FragColor = vec4(c, 1.0);
        }`
    })
    const m = new THREE.Mesh(geo, mat)
    m.renderOrder = -1
    m.frustumCulled = false
    return m
  }

  /** 해의 방향·밤·노을 (게임 시간에 따라 바뀌어요) */
  setSun(dir: THREE.Vector3, night: number, dusk: number, sunCol: number) {
    this.sunDir.copy(dir).normalize()
    atmos.sunDir.value.copy(this.sunDir); atmos.sunCol.value.set(sunCol)
    if (this.rays) { this.rays.uniforms.uNight.value = night; this.rays.uniforms.uSunCol.value.set(sunCol) }
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms
    u.night.value = night; u.dusk.value = dusk; u.sunCol.value.set(sunCol)
    if (this.grade) { this.grade.uniforms.night.value = night; this.grade.uniforms.dusk.value = dusk }
    if (this.rays) this.rays.uniforms.strength.value = (1 - night) * (0.55 + dusk * 0.6)
  }
  setCloudy(v: number) { (this.sky.material as THREE.ShaderMaterial).uniforms.cloudy.value = v }

  setSkyColors(top: number, mid: number, bottom: number, fog: number) {
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms
    u.top.value.set(top); u.mid.value.set(mid); u.bottom.value.set(bottom)
    ;(this.scene.fog as THREE.Fog).color.set(fog)
  }

  private setupPost() {
    // 깊이를 같이 그려서 외곽선(애니메이션 느낌)을 그릴 수 있게 해요
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 0 })
    rt.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight)
    rt.depthTexture.type = THREE.UnsignedIntType
    this.composer = new EffectComposer(this.renderer, rt)
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (!t.depthTexture) { t.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight); t.depthTexture.type = THREE.UnsignedIntType }
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    // 햇빛 줄기: 밝은 하늘을 해 쪽으로 번지게 (마인크래프트 셰이더 같은 느낌)
    this.rays = new ShaderPass({
      uniforms: { uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() }, uSunDirW: { value: this.sunDir }, uSunCol: { value: new THREE.Color(0xfff1d6) }, uFogCol: { value: new THREE.Color(0xbfd8ee) }, uFogBase: { value: 0 }, uNight: { value: 0 }, uTime: { value: 0 }, uHQ: { value: PERF.hq ? 1 : 0 }, tDiffuse: { value: null }, tDepth: { value: null }, near: { value: this.camera.near }, far: { value: this.camera.far }, px: { value: new THREE.Vector2(1 / innerWidth, 1 / innerHeight) }, ink: { value: 1 }, sun: { value: new THREE.Vector2(0.5, 0.8) }, vis: { value: 1 }, strength: { value: 0.55 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float near; uniform float far; uniform vec2 px; uniform float ink; uniform vec2 sun; uniform float vis; uniform float strength; varying vec2 vUv;
        uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uCamPos; uniform vec3 uSunDirW; uniform vec3 uSunCol; uniform vec3 uFogCol; uniform float uFogBase; uniform float uNight; uniform float uTime; uniform float uHQ;
        float f_h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float f_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(f_h(i), f_h(i+vec2(1,0)), f.x), mix(f_h(i+vec2(0,1)), f_h(i+vec2(1,1)), f.x), f.y); }
        float lin(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
        void main(){
          vec4 base = texture2D(tDiffuse, vUv);
          // 외곽선: 깊이가 갑자기 바뀌는 곳(물체 가장자리)을 먹선처럼 어둡게
          float d0 = lin(vUv);
          float dd = abs(lin(vUv + vec2(px.x, 0.0)) - d0) + abs(lin(vUv - vec2(px.x, 0.0)) - d0) + abs(lin(vUv + vec2(0.0, px.y)) - d0) + abs(lin(vUv - vec2(0.0, px.y)) - d0);
          float edge = smoothstep(0.06, 0.16, dd / max(d0, 0.5)) * smoothstep(140.0, 30.0, d0) * ink;
          // 셀 셰이딩: 밝기를 살짝 계단지게
          float l0 = dot(base.rgb, vec3(0.299, 0.587, 0.114));
          float q = (floor(l0 * 5.0 + 0.5) / 5.0) / max(l0, 0.001);
          base.rgb *= mix(1.0, clamp(q, 0.7, 1.3), 0.16 * ink * smoothstep(120.0, 20.0, d0));
          base.rgb = mix(base.rgb, base.rgb * vec3(0.22, 0.2, 0.26), edge * 0.85);
          float fogAmt = 0.0;
          if (uHQ > 0.5) {
            // 틈새와 구석 그늘 (화면 깊이로 계산하는 주변광 가림)
            if (d0 < 90.0) {
              float rpx = clamp(30.0 / d0, 2.0, 16.0), occ = 0.0;
              for (int i = 0; i < 8; i++) {
                float a = float(i) * 0.785 + f_h(vUv * 917.0) * 0.785;
                vec2 o = vec2(cos(a), sin(a)) * rpx * px * (0.55 + 0.45 * fract(float(i) * 0.618));
                float dz = d0 - lin(vUv + o);
                occ += smoothstep(0.04 * d0 + 0.03, 0.12 * d0 + 0.3, dz) * smoothstep(3.5, 1.0, dz);
              }
              base.rgb *= 1.0 - occ / 8.0 * 0.5 * smoothstep(90.0, 15.0, d0);
            }
            // 빛줄기가 보이는 낮은 안개: 골짜기에 깔리고 해 쪽은 금빛으로 빛나요
            float z = texture2D(tDepth, vUv).x;
            vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vp /= vp.w;
            vec3 wpos = (uCamWorld * vp).xyz;
            vec3 rv = wpos - uCamPos; float dist = max(min(length(rv), 600.0) - 12.0, 0.0); vec3 rd = rv / max(length(rv), 0.001);
            float b = 0.045, den = 0.0018;
            float ry = abs(rd.y) < 0.002 ? 0.002 : rd.y;
            fogAmt = den * exp(-(uCamPos.y - uFogBase) * b) * (1.0 - exp(-dist * ry * b)) / (ry * b);
            vec2 mid = (uCamPos + rd * min(dist, 60.0) * 0.6).xz;
            fogAmt *= 0.55 + 0.9 * f_n(mid * 0.035 + vec2(uTime * 0.02, uTime * 0.013));
            fogAmt = clamp(fogAmt, 0.0, 0.38) * (z >= 0.9999 ? 0.3 : 1.0);
            float sunA = pow(max(dot(rd, normalize(uSunDirW)), 0.0), 6.0) * (1.0 - uNight);
            vec3 fogC = mix(uFogCol, uSunCol * 1.25, sunA * 0.75);
            base.rgb = mix(base.rgb, fogC, fogAmt);
          }
          vec2 dir = (vUv - sun) * (1.0 / 40.0) * 0.9;
          vec2 uv = vUv; float decay = 1.0; vec3 acc = vec3(0.0);
          for (int i = 0; i < 40; i++){
            uv -= dir;
            vec3 s = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
            float l = dot(s, vec3(0.299, 0.587, 0.114));
            acc += s * smoothstep(0.95, 1.35, l) * decay;
            decay *= 0.955;
          }
          acc /= 40.0;
          float fall = smoothstep(1.2, 0.0, distance(vUv, sun));
          gl_FragColor = vec4(base.rgb + acc * vec3(1.0, 0.86, 0.62) * strength * vis * fall * 2.6 * (1.0 + fogAmt * 2.5), base.a);
        }`,
    })
    this.composer.addPass(this.rays)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.34, 0.5, 1.3)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    // 색감: 따뜻한 빛, 짙은 채도, 부드러운 대비, 가장자리 어둡게
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, night: { value: 0 }, dusk: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float night; uniform float dusk; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 1.16 - night * 0.25);
          c = (c - 0.5) * 1.06 + 0.5;
          vec3 warm = vec3(1.04, 1.0, 0.93), cool = vec3(0.86, 0.94, 1.12), dk = vec3(1.08, 0.94, 0.86);
          c *= mix(mix(warm, cool, night), dk, dusk * 0.6);
          c += vec3(0.012, 0.008, 0.02) * (1.0 - l);
          float v = smoothstep(1.05, 0.35, length(vUv - 0.5) * 1.25);
          c *= mix(0.72, 1.0, v);
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
    })
    this.composer.addPass(this.grade)
  }

  /** 안개가 깔리는 높이 (보통 발밑 땅) */
  setFogBase(y: number) { if (this.rays) this.rays.uniforms.uFogBase.value = y }

  /** 물 위에 비친 풍경: 물 높이를 거울면으로 해서 뒤집힌 카메라로 한 번 더 그려요 (반 해상도, 두 장면에 한 번) */
  private renderReflection() {
    const cam = this.camera, rc = this.reflCam, Y = atmos.waterY.value
    cam.updateMatrixWorld()
    _rp.set(cam.position.x, Y, cam.position.z)
    _rc.setFromMatrixPosition(cam.matrixWorld)
    if (_rc.y - Y < 0.15 || _rc.y - Y > 160) { atmos.reflOn.value = 0; return }
    _v.subVectors(_rp, _rc).reflect(_rn).negate().add(_rp)
    _rm.extractRotation(cam.matrixWorld)
    _look.set(0, 0, -1).applyMatrix4(_rm).add(_rc)
    _tgt.subVectors(_rp, _look).reflect(_rn).negate().add(_rp)
    rc.position.copy(_v)
    rc.up.set(0, 1, 0).applyMatrix4(_rm).reflect(_rn)
    rc.lookAt(_tgt)
    rc.far = 500; rc.near = cam.near; rc.fov = cam.fov; rc.aspect = cam.aspect
    rc.updateMatrixWorld(); rc.projectionMatrix.copy(cam.projectionMatrix)
    atmos.reflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse)
    // 물 아래 것은 잘라 내요 (비스듬한 자르기 면)
    _plane.setFromNormalAndCoplanarPoint(_rn, _rp).applyMatrix4(rc.matrixWorldInverse)
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant)
    const e = rc.projectionMatrix.elements
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    _clip.multiplyScalar(2 / _clip.dot(_q))
    e[2] = _clip.x; e[6] = _clip.y; e[10] = _clip.z + 1 - 0.003; e[14] = _clip.w
    for (const m of WATER_MATS) m.visible = false
    const r = this.renderer, prevT = r.getRenderTarget(), auto = r.shadowMap.autoUpdate
    r.shadowMap.autoUpdate = false
    r.setRenderTarget(this.reflRT); r.clear(); r.render(this.scene, rc)
    r.setRenderTarget(prevT); r.shadowMap.autoUpdate = auto
    for (const m of WATER_MATS) m.visible = true
    atmos.reflOn.value = 1
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(innerWidth, innerHeight)
    this.composer?.setSize(innerWidth, innerHeight)
    this.reflRT?.setSize(Math.round(innerWidth * 0.45), Math.round(innerHeight * 0.45))
    this.rays?.uniforms.px.value.set(1 / innerWidth, 1 / innerHeight)
  }

  followSun(target: THREE.Vector3) {
    const d = this.sunDir.y > 0.08 ? this.sunDir : _moon.copy(this.sunDir).negate()
    this.sun.position.set(target.x + d.x * 110, target.y + Math.max(25, d.y * 110), target.z + d.z * 110)
    this.sun.target.position.copy(target)
    this.sky.position.copy(this.camera.position)
  }

  private measure() {
    const now = performance.now()
    // 처음 몇 초는 불러오느라 원래 끊기니까 재지 않아요
    if (this.warmT === 0) this.warmT = now + 8000
    if (this.lastT && now > this.warmT) {
      const dt = Math.min(now - this.lastT, 250)
      this.fpsT += dt; this.fpsN++
      if (this.fpsT >= 2000) {
        this.fps = Math.round(this.fpsN * 1000 / this.fpsT)
        this.fpsT = 0; this.fpsN = 0
        if (this.autoRes && !document.hidden) {
          let s = this.resScale
          if (this.fps < 40 && s > 0.55) s = Math.max(0.55, s - (this.fps < 26 ? 0.15 : 0.08))
          else if (this.fps > 56 && s < 1) s = Math.min(1, s + 0.05)
          // 해상도를 끝까지 낮춰도 버벅이면 물 반사를 쉬어요
          this.reflAuto = !(s <= 0.56 && this.fps < 34)
          if (s !== this.resScale) {
            this.resScale = s
            this.renderer.setPixelRatio(this.baseRatio * s)
            this.composer?.setPixelRatio(this.baseRatio * s)
          }
        } else if (!this.autoRes && this.resScale !== 1) {
          this.resScale = 1; this.reflAuto = true
          this.renderer.setPixelRatio(this.baseRatio); this.composer?.setPixelRatio(this.baseRatio)
        }
      }
    }
    this.lastT = now
  }

  render() {
    this.measure()
    this.clock += 1 / 60
    ;(this.sky.material as THREE.ShaderMaterial).uniforms.time.value = this.clock
    if (this.rays) {
      _v.copy(this.camera.position).addScaledVector(this.sunDir, 500).project(this.camera)
      const u = this.rays.uniforms
      u.sun.value.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5)
      const ahead = _v.z < 1 && this.sunDir.y > -0.02
      const edge = Math.max(Math.abs(_v.x), Math.abs(_v.y))
      u.vis.value = ahead ? THREE.MathUtils.smoothstep(2.2, 0.6, edge) : 0
    }
    if (this.rays) {
      const rb = (this.composer as EffectComposer).readBuffer
      this.rays.uniforms.tDepth.value = rb.depthTexture
    }
    if (this.rays && PERF.hq) {
      const u = this.rays.uniforms
      u.uInvProj.value.copy(this.camera.projectionMatrixInverse); u.uCamWorld.value.copy(this.camera.matrixWorld)
      u.uCamPos.value.copy(this.camera.position); u.uTime.value = this.clock
      u.uFogCol.value.copy((this.scene.fog as THREE.Fog).color)
    }
    if (this.reflRT && this.reflAuto && (this.reflFrame++ & 1) === 0) this.renderReflection()
    else if (!this.reflAuto) atmos.reflOn.value = 0
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
