import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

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

export class Renderer {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  sun: THREE.DirectionalLight
  hemi: THREE.HemisphereLight
  composer: EffectComposer | null = null
  bloom: UnrealBloomPass | null = null
  sky: THREE.Mesh
  quality: 'low' | 'high'

  constructor(container: HTMLElement, quality: 'low' | 'high') {
    this.quality = quality
    this.renderer = new THREE.WebGLRenderer({ antialias: quality === 'high', powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 2 : 1.25))
    this.renderer.setSize(innerWidth, innerHeight)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)

    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900)
    this.scene.fog = new THREE.Fog(0xbfd8ee, 80, 380)

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x5b6b45, 1.4)
    this.scene.add(this.hemi)
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.6)
    this.sun.castShadow = true
    const s = quality === 'high' ? 2048 : 1024
    this.sun.shadow.mapSize.set(s, s)
    const c = this.sun.shadow.camera
    c.left = -50; c.right = 50; c.top = 50; c.bottom = -50; c.near = 1; c.far = 220
    this.sun.shadow.bias = -0.0005
    this.scene.add(this.sun, this.sun.target)

    // 은은한 주변 반사광 (금속과 돌 질감이 살아나요)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.35
    pmrem.dispose()

    this.sky = this.makeSky()
    this.scene.add(this.sky)

    if (quality === 'high') this.setupPost()
    addEventListener('resize', () => this.resize())
  }

  private makeSky() {
    const geo = new THREE.SphereGeometry(800, 32, 16)
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x4b86d6) },
        mid: { value: new THREE.Color(0xa9d0f2) },
        bottom: { value: new THREE.Color(0xf3e3c8) }
      },
      vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vPos;
        void main(){ float h = vPos.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bottom, smoothstep(0.0, -0.2, h));
        gl_FragColor = vec4(c, 1.0); }`
    })
    const m = new THREE.Mesh(geo, mat)
    m.renderOrder = -1
    return m
  }

  setSkyColors(top: number, mid: number, bottom: number, fog: number) {
    const u = (this.sky.material as THREE.ShaderMaterial).uniforms
    u.top.value.set(top); u.mid.value.set(mid); u.bottom.value.set(bottom)
    ;(this.scene.fog as THREE.Fog).color.set(fog)
  }

  private setupPost() {
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.5, 0.88)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(innerWidth, innerHeight)
    this.composer?.setSize(innerWidth, innerHeight)
  }

  followSun(target: THREE.Vector3) {
    this.sun.position.set(target.x + 40, target.y + 80, target.z + 25)
    this.sun.target.position.copy(target)
    this.sky.position.copy(this.camera.position)
  }

  render() {
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
