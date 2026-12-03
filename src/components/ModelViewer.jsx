import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function useModelViewer({ modelUrl, onReady, onError, downloadRef, viewerRef }) {
  const mountRef = useRef(null)
  const controlsRef = useRef(null)
  const modelRef = useRef(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    let active = true
    let frameId
    let defaultZoom = 4
    let minZoom = 1
    let maxZoom = 20
    let zoom = defaultZoom

    // ── Scene ──────────────────────────────────────────────────────────────
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0d0d14')

    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.01, 1000)
    camera.position.set(0, 0.5, defaultZoom)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.4
    mount.appendChild(renderer.domElement)

    // ── Lights ─────────────────────────────────────────────────────────────
    scene.add(new THREE.AmbientLight('#ffffff', 2.5))
    const key = new THREE.DirectionalLight('#ffffff', 4)
    key.position.set(3, 5, 4)
    scene.add(key)
    const fill = new THREE.DirectionalLight('#c8d8ff', 2)
    fill.position.set(-4, 2, -3)
    scene.add(fill)
    const rim = new THREE.DirectionalLight('#ffd6a0', 1.5)
    rim.position.set(0, -3, -4)
    scene.add(rim)

    // ── Grid ───────────────────────────────────────────────────────────────
    const grid = new THREE.GridHelper(20, 30, '#3a2d5a', '#1e1e2e')
    grid.position.y = -1.5
    grid.material.transparent = true
    grid.material.opacity = 0.4
    scene.add(grid)

    // ── Pointer controls ───────────────────────────────────────────────────
    const ptr = { down: false, x: 0, y: 0 }
    let userRotated = false

    const onDown = (e) => {
      ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY
      renderer.domElement.setPointerCapture(e.pointerId)
    }
    const onMove = (e) => {
      if (!ptr.down || !modelRef.current) return
      const dx = e.clientX - ptr.x
      const dy = e.clientY - ptr.y
      modelRef.current.rotation.y += dx * 0.009
      modelRef.current.rotation.x = THREE.MathUtils.clamp(
        modelRef.current.rotation.x + dy * 0.007, -1.0, 1.0)
      ptr.x = e.clientX; ptr.y = e.clientY
      userRotated = true
    }
    const onUp = () => { ptr.down = false }
    const onWheel = (e) => {
      e.preventDefault()
      zoom = THREE.MathUtils.clamp(zoom + e.deltaY * 0.004, minZoom, maxZoom)
      camera.position.z = zoom
    }
    const el = renderer.domElement
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('wheel', onWheel, { passive: false })

    // ── Resize ─────────────────────────────────────────────────────────────
    const ro = new ResizeObserver(() => {
      const { width, height } = mount.getBoundingClientRect()
      if (!width || !height) return
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    ro.observe(mount)

    // ── Controls ref ───────────────────────────────────────────────────────
    const doReset = () => {
      zoom = defaultZoom
      camera.position.set(0, 0, zoom)
      camera.lookAt(0, 0, 0)
      if (modelRef.current) modelRef.current.rotation.set(0, 0, 0)
      userRotated = false
    }
    controlsRef.current = {
      zoomIn:  () => { zoom = Math.max(minZoom, zoom - defaultZoom * 0.12); camera.position.z = zoom },
      zoomOut: () => { zoom = Math.min(maxZoom, zoom + defaultZoom * 0.12); camera.position.z = zoom },
      reset:   doReset,
    }
    if (viewerRef) viewerRef.current = mount

    // ── Download ref ───────────────────────────────────────────────────────
    if (downloadRef) {
      downloadRef.current = async (format) => {
        if (!modelRef.current) throw new Error('No model loaded.')
        const exp = new THREE.Scene()
        const cl = modelRef.current.clone(true)
        cl.rotation.set(0, 0, 0)
        exp.add(cl)
        if (format === 'obj') {
          downloadBlob(new Blob([new OBJExporter().parse(exp)], { type: 'text/plain' }), 'model.obj')
          return
        }
        const ex = new GLTFExporter()
        const res = await ex.parseAsync(exp, { binary: format === 'glb' })
        if (res instanceof ArrayBuffer) {
          downloadBlob(new Blob([res], { type: 'model/gltf-binary' }), 'model.glb')
        } else {
          downloadBlob(new Blob([JSON.stringify(res, null, 2)], { type: 'model/gltf+json' }), 'model.gltf')
        }
      }
    }

    // ── Load model ─────────────────────────────────────────────────────────
    if (modelUrl) {
      new GLTFLoader().load(
        modelUrl,
        (gltf) => {
          if (!active) return

          // Apply smooth shading + preserve vertex colors
          gltf.scene.traverse((child) => {
            if (!child.isMesh) return
            const hasVC  = child.geometry?.attributes?.color != null
            const hasMap = child.material?.map != null || (Array.isArray(child.material) && child.material.some(m => m.map))
            const mats = Array.isArray(child.material) ? child.material : [child.material]
            child.material = mats.map((m) => {
              const n = new THREE.MeshStandardMaterial({
                // Texture map takes priority; fall back to vertex colors, then flat gray
                map:          m.map ?? null,
                vertexColors: !m.map && hasVC,
                color:        m.map ? new THREE.Color(1, 1, 1)
                              : hasVC ? new THREE.Color(1, 1, 1)
                              : (m.color ?? new THREE.Color(0.85, 0.85, 0.85)),
                roughness: 0.6,
                metalness: 0.05,
              })
              m.dispose()
              return n
            })
            child.geometry?.computeVertexNormals()
          })

          // Build model group with Y-up correction
          const model = new THREE.Group()
          const orient = new THREE.Group()
          orient.rotation.x = -Math.PI / 2
          orient.add(gltf.scene)
          model.add(orient)
          scene.add(model)
          model.updateMatrixWorld(true)

          // Measure bounds
          const box = new THREE.Box3().setFromObject(model)
          const center = box.getCenter(new THREE.Vector3())
          const size = box.getSize(new THREE.Vector3())
          const largest = Math.max(size.x, size.y, size.z)

          // Normalise to 2-unit longest axis so camera math is predictable
          if (isFinite(largest) && largest > 0) {
            model.scale.setScalar(2.0 / largest)
            model.updateMatrixWorld(true)
            box.setFromObject(model)
            box.getCenter(center)
            box.getSize(size)
          }

          // Centre at origin
          model.position.set(-center.x, -center.y, -center.z)
          modelRef.current = model

          // Fit camera: bounding-sphere method
          const r = Math.max(size.x, size.y, size.z) * 0.5
          const fovRad = THREE.MathUtils.degToRad(camera.fov)
          defaultZoom = (r / Math.sin(fovRad / 2)) * 1.3
          minZoom = defaultZoom * 0.2
          maxZoom = defaultZoom * 8
          zoom = defaultZoom

          camera.near = 0.001
          camera.far = 500
          camera.position.set(0, r * 0.1, zoom)
          camera.lookAt(0, 0, 0)
          camera.updateProjectionMatrix()

          // Fog well past the model
          scene.fog = new THREE.FogExp2('#0d0d14', 0.04)

          // Grid below model
          grid.position.y = box.min.y - center.y - 0.02
          grid.scale.setScalar(defaultZoom * 1.5)

          onReady?.()
        },
        undefined,
        (err) => { if (active) onError?.(`Could not load model: ${err.message}`) }
      )
    }

    // ── Render loop ────────────────────────────────────────────────────────
    const clock = new THREE.Clock()
    const animate = () => {
      if (!active) return
      frameId = requestAnimationFrame(animate)
      if (!userRotated && modelRef.current) {
        modelRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.2) * 0.3
      }
      renderer.render(scene, camera)
    }
    animate()

    // ── Cleanup ────────────────────────────────────────────────────────────
    return () => {
      active = false
      cancelAnimationFrame(frameId)
      ro.disconnect()
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('wheel', onWheel)
      renderer.dispose()
      el.remove()
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose()
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        mats.forEach((m) => { Object.values(m).forEach((v) => { if (v?.isTexture) v.dispose() }); m.dispose() })
      })
      if (viewerRef) viewerRef.current = null
    }
  }, [modelUrl, onReady, onError, downloadRef, viewerRef])

  return { mountRef, controlsRef }
}
