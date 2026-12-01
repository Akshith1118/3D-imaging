import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function useModelViewer({
  modelUrl,
  onReady,
  onError,
  downloadRef,
  viewerRef,
}) {
  const mountRef = useRef(null)
  const controlsRef = useRef(null)
  const modelRef = useRef(null)
  const resetRef = useRef(() => {})

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined

    let active = true
    let frameId
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#101018')
    scene.fog = new THREE.Fog('#101018', 5, 11)
    const camera = new THREE.PerspectiveCamera(
      37,
      mount.clientWidth / mount.clientHeight,
      0.1,
      100,
    )
    camera.position.set(0, 0.3, 5.4)

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.1
    mount.appendChild(renderer.domElement)

    const ambient = new THREE.AmbientLight('#a9a0ff', 1.25)
    const keyLight = new THREE.DirectionalLight('#fff0dd', 3.2)
    keyLight.position.set(3, 4, 4)
    keyLight.castShadow = true
    const rimLight = new THREE.PointLight('#8c71ff', 15, 9)
    rimLight.position.set(-3, 1.2, -2)
    const fillLight = new THREE.PointLight('#5cddff', 8, 8)
    fillLight.position.set(2, -1, 3)
    scene.add(ambient, keyLight, rimLight, fillLight)

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 64),
      new THREE.MeshBasicMaterial({ color: '#171620' }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -1.48
    scene.add(floor)

    const grid = new THREE.GridHelper(8, 24, '#4b3b74', '#242431')
    grid.position.y = -1.47
    grid.material.transparent = true
    grid.material.opacity = 0.3
    scene.add(grid)

    modelRef.current = null

    const pointer = { down: false, x: 0, y: 0, moved: false }
    let userRotated = false
    let zoom = 5.4
    const onPointerDown = (event) => {
      pointer.down = true
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.moved = false
      renderer.domElement.setPointerCapture(event.pointerId)
    }
    const onPointerMove = (event) => {
      if (!pointer.down || !modelRef.current) return
      const dx = event.clientX - pointer.x
      const dy = event.clientY - pointer.y
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        pointer.moved = true
        userRotated = true
      }
      modelRef.current.rotation.y += dx * 0.008
      modelRef.current.rotation.x = THREE.MathUtils.clamp(
        modelRef.current.rotation.x + dy * 0.006,
        -0.8,
        0.8,
      )
      pointer.x = event.clientX
      pointer.y = event.clientY
    }
    const onPointerUp = () => {
      pointer.down = false
    }
    const onWheel = (event) => {
      event.preventDefault()
      zoom = THREE.MathUtils.clamp(zoom + event.deltaY * 0.003, 3.2, 8)
      camera.position.z = zoom
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', onPointerUp)
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false })

    const resizeObserver = new ResizeObserver(() => {
      const { width, height } = mount.getBoundingClientRect()
      if (!width || !height) return
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
    })
    resizeObserver.observe(mount)

    resetRef.current = () => {
      zoom = 5.4
      camera.position.set(0, 0.3, zoom)
      modelRef.current?.rotation.set(0, 0, 0)
      userRotated = false
    }
    controlsRef.current = {
      zoomIn: () => {
        zoom = Math.max(3.2, zoom - 0.55)
        camera.position.z = zoom
      },
      zoomOut: () => {
        zoom = Math.min(8, zoom + 0.55)
        camera.position.z = zoom
      },
      reset: resetRef.current,
    }
    if (viewerRef) viewerRef.current = mount
    if (downloadRef) {
      downloadRef.current = async (format) => {
        if (!modelRef.current) {
          throw new Error('No generated model is loaded.')
        }
        const exportScene = new THREE.Scene()
        const cloned = modelRef.current.clone(true)
        cloned.rotation.set(0, 0, 0)
        exportScene.add(cloned)
        const filename = 'imagetothree-model'
        if (format === 'obj') {
          downloadBlob(
            new Blob([new OBJExporter().parse(exportScene)], {
              type: 'text/plain',
            }),
            `${filename}.obj`,
          )
          return
        }
        const exporter = new GLTFExporter()
        const result = await exporter.parseAsync(exportScene, {
          binary: format === 'glb',
        })
        if (result instanceof ArrayBuffer) {
          downloadBlob(
            new Blob([result], { type: 'model/gltf-binary' }),
            `${filename}.glb`,
          )
        } else {
          downloadBlob(
            new Blob([JSON.stringify(result, null, 2)], {
              type: 'model/gltf+json',
            }),
            `${filename}.gltf`,
          )
        }
      }
    }

    const loader = modelUrl ? new GLTFLoader() : null
    if (loader) {
      loader.load(
        modelUrl,
        (gltf) => {
          if (!active) return
          modelRef.current = gltf.scene
          scene.add(gltf.scene)
          onReady?.()
        },
        undefined,
        (error) => {
          if (active) onError?.(`Could not load the generated model: ${error.message}`)
        },
      )
    }

    const clock = new THREE.Clock()
    const animate = () => {
      if (!active) return
      frameId = requestAnimationFrame(animate)
      const elapsed = clock.getElapsedTime()
      if (!userRotated && modelRef.current) {
        modelRef.current.rotation.y = Math.sin(elapsed * 0.18) * 0.24
      }
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      active = false
      cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', onPointerUp)
      renderer.domElement.removeEventListener('wheel', onWheel)
      renderer.dispose()
      renderer.domElement.remove()
      scene.traverse((child) => {
        if (child.geometry) child.geometry.dispose()
        if (child.material) {
          for (const material of Array.isArray(child.material)
            ? child.material
            : [child.material]) {
            for (const value of Object.values(material)) {
              if (value?.isTexture) value.dispose()
            }
            material.dispose()
          }
        }
      })
      if (viewerRef) viewerRef.current = null
    }
  }, [modelUrl, onError, onReady, downloadRef, viewerRef])

  return {
    mountRef,
    controlsRef,
  }
}
