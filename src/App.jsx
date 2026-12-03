import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  CircleHelp,
  CloudUpload,
  Cuboid,
  Expand,
  FileImage,
  Files,
  Gauge,
  Github,
  History,
  Image as ImageIcon,
  Layers3,
  LoaderCircle,
  LockKeyhole,
  Menu,
  MousePointer2,
  RotateCcw,
  RefreshCw,
  Sparkles,
  WandSparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import useModelViewer from './components/ModelViewer.jsx'

const FEATURES = [
  {
    icon: WandSparkles,
    title: 'AI that sees the whole picture',
    copy: 'TripoSR creates a 3D mesh from a single image. A custom game-asset fine-tune can be added once licensed training data is available.',
    tone: 'violet',
  },
  {
    icon: MousePointer2,
    title: 'A model you can make your own',
    copy: 'Spin, zoom, and inspect every angle right here. No downloads or extra software needed.',
    tone: 'blue',
  },
  {
    icon: Files,
    title: 'Ready for your next project',
    copy: 'Export GLB, GLTF, and OBJ files to continue refining the mesh in your 3D workflow.',
    tone: 'pink',
  },
  {
    icon: LockKeyhole,
    title: 'Your images stay yours',
    copy: 'Private by design. Your source images are only sent to the configured conversion service.',
    tone: 'green',
  },
]

const STEPS = [
  {
    number: '01',
    title: 'Drop in an image',
    copy: 'Choose a clear JPG, PNG, or WEBP. A simple, well-lit photo works best.',
  },
  {
    number: '02',
    title: 'Let AI do its thing',
    copy: 'TripoSR reconstructs a 3D mesh from your image. A custom game-asset fine-tune is a later training step.',
  },
  {
    number: '03',
    title: 'Explore & export',
    copy: 'Inspect the generated mesh, then export it for your game workflow.',
  },
]

const PLANS = [
  {
    name: 'Starter',
    description: 'A little room to explore.',
    price: '$0',
    suffix: '/ forever',
    features: ['3 model exports / month', 'Standard resolution', 'GLB & OBJ export'],
  },
  {
    name: 'Creator',
    description: 'For ideas that keep coming.',
    price: '$19',
    suffix: '/ month',
    features: [
      '100 model exports / month',
      'High-resolution models',
      'GLB, GLTF & OBJ export',
      'Priority generation',
    ],
    featured: true,
  },
  {
    name: 'Studio',
    description: 'Make more. Build together.',
    price: '$49',
    suffix: '/ month',
    features: [
      'Unlimited model exports',
      'Maximum resolution',
      'Team workspace',
      'API access',
    ],
  },
]

const FAQS = [
  {
    question: 'What kind of images work best?',
    answer:
      'A well-lit image of one clearly visible subject works best. Use JPG, PNG, or WEBP files up to 15 MB, with the subject centered against a simple background.',
  },
  {
    question: 'Which 3D formats can I download?',
    answer:
      'Export your model as GLB, GLTF, or OBJ. These widely used formats work with popular 3D editors, game engines, and web viewers.',
  },
  {
    question: 'How long does a conversion take?',
    answer:
      'Generation speed depends on the available hardware. The local app uses CPU inference on GPUs with less than 6 GB of VRAM; a configured cloud GPU can provide faster generation.',
  },
  {
    question: 'Is my image stored or shared?',
    answer:
      'Images are sent only to the conversion API configured for this application. Retention and processing are determined by that service; review its privacy policy before production use.',
  },
]

const HISTORY_KEY = 'imagetothree-history-v1'

function readHistory() {
  try {
    const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.slice(0, 5) : []
  } catch {
    return []
  }
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const links = [
    ['Features', '#features'],
    ['How it works', '#how-it-works'],
    ['Pricing', '#pricing'],
    ['FAQ', '#faq'],
  ]

  return (
    <header className="site-header">
      <a className="brand" href="#" aria-label="ImageTo3D AI home">
        <span className="brand-mark">
          <Cuboid size={21} strokeWidth={2.2} />
        </span>
        <span>image<span className="brand-light">to</span>3d<span className="brand-ai">.ai</span></span>
      </a>
      <nav className={`main-nav ${menuOpen ? 'nav-open' : ''}`} aria-label="Main navigation">
        {links.map(([label, href]) => (
          <a href={href} key={label} onClick={() => setMenuOpen(false)}>
            {label}
          </a>
        ))}
        <a className="nav-mobile-cta" href="#studio" onClick={() => setMenuOpen(false)}>
          Try it free <ArrowRight size={15} />
        </a>
      </nav>
      <a className="button button-small header-cta" href="#studio">
        Try it free <ArrowRight size={15} />
      </a>
      <button
        className="icon-button mobile-menu-button"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={21} /> : <Menu size={21} />}
      </button>
    </header>
  )
}

function UploadCard({
  file,
  preview,
  onFile,
  onConvert,
  busy,
  backendStatus,
  error,
  inputRef,
  onReset,
}) {
  const [dragging, setDragging] = useState(false)
  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files?.[0]) onFile(event.dataTransfer.files[0])
  }

  return (
    <div className="upload-column">
      <div
        className={`upload-dropzone ${dragging ? 'is-dragging' : ''} ${preview ? 'has-preview' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(event) => {
            if (event.target.files?.[0]) onFile(event.target.files[0])
            event.target.value = ''
          }}
          aria-label="Choose an image to convert"
        />
        {preview ? (
          <>
            <img className="upload-preview" src={preview} alt="Selected image preview" />
            <div className="preview-overlay">
              <span className="preview-file-icon"><FileImage size={16} /></span>
              <span className="preview-file-name">{file?.name ?? 'Your image'}</span>
              <button
                type="button"
                className="icon-button preview-clear"
                aria-label="Remove selected image"
                onClick={onReset}
              >
                <X size={16} />
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className="dropzone-prompt"
            onClick={() => inputRef.current?.click()}
          >
            <span className="upload-icon-wrap"><CloudUpload size={23} /></span>
            <span className="dropzone-title">Drop your image here</span>
            <span className="dropzone-description">or browse files from your device</span>
            <span className="format-badges">
              <span>JPG</span><span>PNG</span><span>WEBP</span>
            </span>
          </button>
        )}
      </div>
      <div className="upload-meta">
        <span><LockKeyhole size={13} /> Local API · cloud optional</span>
        <span>Max 15 MB</span>
      </div>
      {backendStatus !== 'ready' && (
        <p className="model-unavailable" role="status">
          {backendStatus === 'checking' && 'Checking the local AI backend…'}
          {backendStatus === 'offline' && 'Local AI backend is offline. Start FastAPI to check model readiness.'}
          {backendStatus === 'not-ready' && 'TripoSR is not installed yet. Follow the backend setup steps in README.md.'}
        </p>
      )}
      {busy && (
        <div className="progress-card" role="status" aria-live="polite">
          <div className="progress-copy">
            <span><LoaderCircle className="spin" size={15} /> Checking local model availability</span>
          </div>
          <span className="progress-note">Generating your 3D model. Local CPU or configured cloud GPU.</span>
        </div>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button
        className="button button-primary convert-button"
        type="button"
        disabled={!file || busy || backendStatus !== 'ready'}
        onClick={onConvert}
      >
        {busy
          ? <><LoaderCircle className="spin" size={17} /> Checking AI readiness…</>
          : backendStatus === 'checking'
            ? <><LoaderCircle className="spin" size={17} /> Checking model…</>
            : backendStatus === 'ready'
              ? <><Sparkles size={17} /> Transform into 3D <ArrowRight size={16} /></>
              : <><Sparkles size={17} /> AI model not ready</>}
      </button>
      <p className="upload-disclaimer">No account required <span>·</span> Local-first image-to-3D</p>
    </div>
  )
}

function App() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [modelUrl, setModelUrl] = useState(null)
  const [busy, setBusy] = useState(false)
  const [backendStatus, setBackendStatus] = useState('checking')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [ready, setReady] = useState(false)
  const [downloadOpen, setDownloadOpen] = useState(false)
  const [faqOpen, setFaqOpen] = useState(0)
  const [history, setHistory] = useState(readHistory)
  const [modelName, setModelName] = useState('Your new creation')
  const [compareValue, setCompareValue] = useState(50)
  const fileInputRef = useRef(null)
  const downloadRef = useRef(null)
  const viewerRef = useRef(null)
  const abortRef = useRef(null)

  const handleReady = useCallback(() => setReady(true), [])
  const handleModelError = useCallback((message) => {
    setError(message)
    setReady(false)
  }, [])
  const checkBackendHealth = useCallback(async (signal) => {
    try {
      const response = await fetch('/api/health', { signal })
      if (!response.ok) {
        throw new Error(`Local backend returned HTTP ${response.status}.`)
      }
      const health = await response.json()
      setBackendStatus(
        health.ready === true && health.inference_implemented === true
          ? 'ready'
          : 'not-ready',
      )
    } catch (healthError) {
      if (healthError.name !== 'AbortError') setBackendStatus('offline')
    }
  }, [])
  const { mountRef, controlsRef } = useModelViewer({
    modelUrl,
    onReady: handleReady,
    onError: handleModelError,
    downloadRef,
    viewerRef,
  })

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  useEffect(() => {
    const controller = new AbortController()
    checkBackendHealth(controller.signal)
    const timer = window.setInterval(() => checkBackendHealth(controller.signal), 15000)
    return () => {
      window.clearInterval(timer)
      controller.abort()
      abortRef.current?.abort()
    }
  }, [checkBackendHealth])

  const retryBackendHealth = () => {
    setBackendStatus('checking')
    checkBackendHealth()
  }

  const handleFile = (selectedFile) => {
    setError('')
    setNotice('')
    const supportedTypes = ['image/jpeg', 'image/png', 'image/webp']
    if (!supportedTypes.includes(selectedFile.type)) {
      setError('Choose a JPG, PNG, or WEBP image to get started.')
      return
    }
    if (selectedFile.size > 15 * 1024 * 1024) {
      setError('This image is over 15 MB. Choose a smaller file and try again.')
      return
    }
    if (preview) URL.revokeObjectURL(preview)
    setFile(selectedFile)
    setPreview(URL.createObjectURL(selectedFile))
    setModelName(selectedFile.name.replace(/\.[^.]+$/, ''))
    setReady(false)
  }

  const clearFile = () => {
    if (preview) URL.revokeObjectURL(preview)
    setPreview(null)
    setFile(null)
    setError('')
    setNotice('')
    setReady(false)
  }

  const convertImage = async () => {
    if (!file) return
    setError('')
    setNotice('')
    if (backendStatus !== 'ready') {
      setError(
        backendStatus === 'offline'
          ? 'The local AI backend is offline. Start FastAPI and try again.'
          : 'TripoSR is not installed yet. Follow the backend setup steps in README.md.',
      )
      return
    }
    setBusy(true)
    setReady(false)
    abortRef.current = new AbortController()
    const formData = new FormData()
    formData.append('image', file)
    try {
      const response = await fetch('/api/convert', {
        method: 'POST',
        body: formData,
        signal: abortRef.current.signal,
      })
      if (!response.ok) {
        let detail = ''
        try {
          const body = await response.json()
          detail = body.error || body.message || body.detail || ''
        } catch {
          detail = ''
        }
        throw new Error(
          detail || (response.status === 503
            ? 'TripoSR is not installed yet. No 3D model was generated.'
            : `The conversion service returned an error (${response.status}). Please try again.`),
        )
      }
      const result = await response.json()
      const generatedModelUrl = result.modelUrl || result.model_url || result.url
      if (typeof generatedModelUrl !== 'string' || !generatedModelUrl.trim()) {
        throw new Error('The conversion service response is missing a modelUrl.')
      }
      const parsedModelUrl = new URL(generatedModelUrl, response.url || window.location.href)
      if (parsedModelUrl.origin !== window.location.origin) {
        throw new Error('The local API must return a model file from this origin; external model URLs are not accepted.')
      }
      const resolvedModelUrl = parsedModelUrl.href
      setModelUrl(resolvedModelUrl)
      setModelName(result.name || file.name.replace(/\.[^.]+$/, ''))
      const historyItem = {
        id: `${Date.now()}-${file.name}`,
        name: result.name || file.name,
        modelUrl: resolvedModelUrl,
        createdAt: new Date().toISOString(),
      }
      const nextHistory = [historyItem, ...readHistory().filter((item) => item.id !== historyItem.id)].slice(0, 5)
      setHistory(nextHistory)
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory))
        setNotice(result.warning || 'Your 3D model is ready to explore.')
      } catch {
        setNotice('Model created, but browser storage is full; this result was not added to history.')
      }
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || 'Something went wrong. Please try again.')
      if (requestError.name !== 'AbortError') checkBackendHealth()
    } finally {
      setBusy(false)
    }
  }

  const downloadModel = async (format) => {
    setDownloadOpen(false)
    setError('')
    if (!ready || !downloadRef.current) {
      setError('Wait for the 3D model to finish loading before exporting.')
      return
    }
    try {
      await downloadRef.current(format)
    } catch (downloadError) {
      setError(`Could not export this model: ${downloadError.message}`)
    }
  }

  const restoreHistoryItem = (item) => {
    setError('')
    let restoredModelUrl
    try {
      restoredModelUrl = new URL(item.modelUrl, window.location.origin)
    } catch {
      setError('This history item has an invalid model URL and cannot be loaded.')
      return
    }

    if (restoredModelUrl.origin !== window.location.origin) {
      setError('External model URLs are not loaded. Only models generated by the local ImageTo3D backend are supported.')
      return
    }
    setNotice(`Loaded ${item.name} from your recent conversions.`)
    setModelUrl(restoredModelUrl.href)
    setModelName(item.name.replace(/\.[^.]+$/, ''))
    setReady(false)
  }

  return (
    <div className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <Header />

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> THE FUTURE IS THREE-DIMENSIONAL</div>
            <h1>From a flat image<br />to <span className="gradient-text">full-on magic.</span></h1>
            <p className="hero-description">
              One image is all it takes. Let AI turn your ideas into detailed 3D models, ready to spin, explore, and make your own.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#studio">
                Make your first 3D <ArrowRight size={17} />
              </a>
              <a className="text-link" href="#how-it-works">See how it works <ArrowDown size={15} /></a>
            </div>
            <div className="hero-proof">
              <div className="avatar-stack" aria-hidden="true">
                <span>J</span><span>M</span><span>A</span><span>+</span>
              </div>
              <div><strong>Made for curious minds</strong><span>Designers, dreamers & makers</span></div>
              <span className="proof-divider" />
              <span className="proof-stars">★★★★★</span>
              <span className="proof-rating">4.9/5</span>
            </div>
          </div>
          <div className="hero-visual">
            <div className="visual-orbit orbit-a" />
            <div className="visual-orbit orbit-b" />
            <div className="hero-floating-tag tag-top"><span className="tag-spark"><Sparkles size={13} /></span> AI-crafted depth</div>
            <div className="hero-object-wrap">
              <div className="hero-halo" />
              <div className="hero-object">
                <div className="vase-neck" />
                <div className="vase-body">
                  <span className="vase-shine" />
                  <span className="vase-band band-one" />
                  <span className="vase-band band-two" />
                  <span className="vase-jewel" />
                </div>
                <div className="vase-foot" />
              </div>
              <div className="object-shadow" />
              <span className="sparkle sparkle-one">✦</span>
              <span className="sparkle sparkle-two">✧</span>
              <span className="sparkle sparkle-three">✦</span>
            </div>
            <div className="hero-floating-tag tag-bottom"><span className="tag-check"><Check size={12} /></span> Every angle, beautifully rendered</div>
            <div className="hero-visual-caption"><span className="caption-line" /> A little imagination goes a long way</div>
          </div>
        </section>

        <section className="studio-section section-wrap" id="studio">
          <div className="section-heading studio-heading">
            <div>
              <span className="section-kicker">YOUR CREATIVE STUDIO</span>
              <h2>Make something <span className="gradient-text">real.</span></h2>
            </div>
            <span className="studio-pill"><span /> AI STUDIO <span className="pill-separator">·</span> BETA</span>
          </div>
          <div className="studio-card">
            <div className="studio-left">
              <div className="studio-step-label"><span>01</span> UPLOAD YOUR IMAGE</div>
              <UploadCard
                file={file}
                preview={preview}
                onFile={handleFile}
                onConvert={convertImage}
                busy={busy}
                backendStatus={backendStatus}
                error={error}
                inputRef={fileInputRef}
                onReset={clearFile}
              />
              <div className="studio-divider"><span>RECENT CREATIONS</span><History size={13} /></div>
              {history.length ? (
                <div className="history-list">
                  {history.slice(0, 3).map((item) => (
                    <button className="history-item" key={item.id} onClick={() => restoreHistoryItem(item)}>
                      <span className="history-thumb"><Cuboid size={16} /></span>
                      <span className="history-name">{item.name}</span>
                      <span className="history-date">{new Date(item.createdAt).toLocaleDateString()}</span>
                      <ArrowRight size={14} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="empty-history">Your finished models will find a home here.</p>
              )}
            </div>
            <div className="studio-right">
              <div className="viewer-topbar">
                <div>
                  <div className="studio-step-label"><span>02</span> YOUR 3D PREVIEW</div>
                  <div className="model-title-row">
                    <h3>{modelName || 'Your new creation'}</h3>
                    <span className={`model-status ${ready && modelUrl ? 'status-ready' : ''}`}>
                      <span /> {ready && modelUrl ? 'READY' : backendStatus === 'offline' ? 'OFFLINE' : backendStatus === 'checking' ? 'CHECKING' : 'NO MODEL'}
                    </span>
                  </div>
                </div>
                <div className="viewer-controls" aria-label="3D model controls">
                  <button className="icon-button" aria-label="Zoom in" title="Zoom in" onClick={() => controlsRef.current?.zoomIn()}><ZoomIn size={16} /></button>
                  <button className="icon-button" aria-label="Zoom out" title="Zoom out" onClick={() => controlsRef.current?.zoomOut()}><ZoomOut size={16} /></button>
                  <button className="icon-button" aria-label="Reset model view" title="Reset view" onClick={() => controlsRef.current?.reset()}><RotateCcw size={15} /></button>
                  <button
                    className="icon-button"
                    aria-label="View model fullscreen"
                    title="Fullscreen"
                    onClick={() => viewerRef.current?.requestFullscreen?.()}
                  >
                    <Expand size={15} />
                  </button>
                </div>
              </div>
              <div className="model-viewport" ref={mountRef}>
                {!ready && !busy && modelUrl && <div className="viewer-loading"><LoaderCircle className="spin" size={20} /> Loading generated model…</div>}
                {!busy && !ready && !modelUrl && (
                  <div className="viewer-empty">
                    {backendStatus === 'checking'
                      ? <LoaderCircle className="spin" size={25} />
                      : backendStatus === 'offline'
                        ? <CircleHelp size={25} />
                        : <Cuboid size={27} />}
                    <span>{backendStatus === 'checking' ? 'Checking local AI…' : backendStatus === 'offline' ? 'Backend unavailable' : backendStatus === 'ready' ? 'Ready to create a model' : 'TripoSR not installed'}</span>
                    <small>{backendStatus === 'offline' ? 'Start the local FastAPI service, then check again.' : backendStatus === 'ready' ? 'Upload an image to generate a 3D model on your laptop.' : 'Install the TripoSR runtime or configure a cloud GPU backend.'}</small>
                    {backendStatus === 'offline' && (
                      <button className="button button-outline viewer-retry" onClick={retryBackendHealth}>
                        <RefreshCw size={13} /> Check again
                      </button>
                    )}
                  </div>
                )}
                {busy && <div className="viewer-progress"><span className="viewer-progress-orb"><Sparkles size={17} /></span><span>Generating your 3D model</span></div>}
                <div className="viewer-hint"><MousePointer2 size={12} /> Drag to rotate <span>·</span> Scroll to zoom</div>
                <div className="viewport-badge"><span /> REAL-TIME PREVIEW</div>
              </div>
              <div className="viewer-footer">
                <span className="viewer-footer-label"><span className="live-dot" /> INTERACTIVE 3D</span>
                <div className="download-wrap">
                  <button
                    className="button button-download"
                    onClick={() => ready ? setDownloadOpen((open) => !open) : setError('The preview is still loading. Please wait a moment.')}
                  >
                    <ArrowDownToLine size={16} /> Download model <ChevronDown size={14} />
                  </button>
                  {downloadOpen && (
                    <div className="download-menu">
                      {['glb', 'gltf', 'obj'].map((format) => (
                        <button key={format} onClick={() => downloadModel(format)}>
                          <span>{format.toUpperCase()}</span><ArrowDownToLine size={14} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {notice && <p className="success-message" role="status"><BadgeCheck size={15} /> {notice}</p>}
            </div>
          </div>
          <div className="studio-footnote"><CircleHelp size={13} /> TripoSR is the starting model; training a custom game-asset fine-tune requires licensed 3D data and more GPU memory.</div>
        </section>

        <section className="trust-strip section-wrap" aria-label="Platform highlights">
          <span>MADE FOR WHAT'S NEXT</span>
          <i />
          <span><Layers3 size={15} /> Game asset prototyping</span>
          <i />
          <span><Gauge size={15} /> No 3D skills needed</span>
          <i />
          <span><LockKeyhole size={14} /> Your work, your way</span>
        </section>

        <section className="how-section section-wrap" id="how-it-works">
          <div className="section-heading centered-heading">
            <span className="section-kicker">THREE STEPS. ZERO MODELING.</span>
            <h2>From <span className="gradient-text">what if</span> to wow.</h2>
            <p>Big creative energy, tiny learning curve.</p>
          </div>
          <div className="steps-grid">
            {STEPS.map((step, index) => (
              <article className="step-card" key={step.number}>
                <div className="step-art">
                  <span className="step-number">{step.number}</span>
                  {index === 0 && <div className="step-upload-art"><ImageIcon size={28} /><span>your-image.png</span><i /></div>}
                  {index === 1 && <div className="step-ai-art"><div className="ai-orbit" /><Sparkles size={30} /><span>thinking...</span></div>}
                  {index === 2 && <div className="step-cube-art"><Cuboid size={51} strokeWidth={1.1} /><span>READY TO EXPLORE</span></div>}
                  {index < 2 && <span className="step-connector"><ArrowRight size={16} /></span>}
                </div>
                <div className="step-text"><h3>{step.title}</h3><p>{step.copy}</p></div>
              </article>
            ))}
          </div>
        </section>

        <section className="features-section section-wrap" id="features">
          <div className="section-heading features-heading">
            <div><span className="section-kicker">A NEW DIMENSION OF POSSIBLE</span><h2>All the magic.<br /><span className="gradient-text">None of the hassle.</span></h2></div>
            <p>From first upload to final export, every detail is designed to keep you in your creative flow.</p>
          </div>
          <div className="features-grid">
            {FEATURES.map(({ icon: Icon, title, copy, tone }, index) => (
              <article className={`feature-card feature-${tone}`} key={title}>
                <div className="feature-topline"><span className="feature-icon"><Icon size={19} /></span><span>0{index + 1}</span></div>
                <h3>{title}</h3><p>{copy}</p>
                <span className="feature-glow" />
              </article>
            ))}
          </div>
        </section>

        <section className="comparison-section section-wrap" id="comparison">
          <div className="comparison-heading">
            <div><span className="section-kicker">THE RECONSTRUCTION GOAL</span><h2>One image. <span className="gradient-text">A new dimension.</span></h2><p>This visual is an illustration of the planned workflow, not an AI-generated result.</p></div>
            <span className="comparison-label"><ArrowLeftRight size={14} /> CONCEPT PREVIEW</span>
          </div>
          <div className="comparison-stage">
            <div className="comparison-image">
              <div className="comparison-art-2d"><div className="comparison-vase"><i /><b /></div><span className="comparison-spark cs-one">✦</span><span className="comparison-spark cs-two">✧</span></div>
            </div>
            <div className="comparison-image comparison-image-after" style={{ clipPath: `inset(0 0 0 ${compareValue}%)` }}>
              <div className="comparison-art-3d"><div className="comparison-vase"><i /><b /></div><span className="comparison-spark cs-one">✦</span><span className="comparison-spark cs-two">✧</span></div>
            </div>
            <span className="comparison-tag comparison-tag-before">SOURCE IMAGE · ILLUSTRATION</span>
            <span className="comparison-tag comparison-tag-after">TARGET 3D · ILLUSTRATION</span>
            <div className="comparison-divider" style={{ left: `${compareValue}%` }}><span><ArrowLeftRight size={14} /></span></div>
            <input
              className="comparison-range"
              type="range"
              min="8"
              max="92"
              value={compareValue}
              onChange={(event) => setCompareValue(Number(event.target.value))}
              aria-label="Slide to compare the illustrative source image and target 3D concept"
            />
          </div>
          <p className="comparison-caption"><Sparkles size={14} /> This visual is illustrative and is not a generated model output.</p>
        </section>

        <section className="pricing-section section-wrap" id="pricing">
          <div className="section-heading centered-heading">
            <span className="section-kicker">A PLAN FOR EVERY BIG IDEA</span>
            <h2>Start free. <span className="gradient-text">Go further.</span></h2>
            <p>No surprises. Just more room to create when you need it.</p>
          </div>
          <div className="pricing-grid">
            {PLANS.map((plan) => (
              <article className={`pricing-card ${plan.featured ? 'pricing-featured' : ''}`} key={plan.name}>
                {plan.featured && <span className="popular-tag"><Sparkles size={12} /> MOST POPULAR</span>}
                <h3>{plan.name}</h3><p className="plan-description">{plan.description}</p>
                <div className="plan-price">{plan.price}<span>{plan.suffix}</span></div>
                <a className={`button ${plan.featured ? 'button-primary' : 'button-outline'}`} href="#studio">Get started <ArrowRight size={15} /></a>
                <div className="plan-divider" />
                <span className="plan-includes">INCLUDES</span>
                <ul>{plan.features.map((feature) => <li key={feature}><Check size={15} /> {feature}</li>)}</ul>
              </article>
            ))}
          </div>
          <p className="pricing-note">Plans shown are sample UI and are not connected to billing.</p>
        </section>

        <section className="faq-section section-wrap" id="faq">
          <div className="faq-intro">
            <span className="section-kicker">GOOD QUESTIONS</span>
            <h2>Wondering<br />about <span className="gradient-text">something?</span></h2>
            <p>A few helpful details before you dive in.</p>
            <a href="mailto:hello@imagetothree.ai" className="text-link">Talk to a human <ArrowRight size={15} /></a>
          </div>
          <div className="faq-list">
            {FAQS.map((faq, index) => (
              <div className={`faq-item ${faqOpen === index ? 'faq-open' : ''}`} key={faq.question}>
                <button
                  className="faq-question"
                  aria-expanded={faqOpen === index}
                  onClick={() => setFaqOpen((open) => open === index ? -1 : index)}
                >
                  {faq.question}<ChevronDown size={18} />
                </button>
                {faqOpen === index && <p className="faq-answer">{faq.answer}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="closing-cta section-wrap">
          <div className="cta-decoration cta-deco-one" /><div className="cta-decoration cta-deco-two" />
          <div className="closing-content">
            <span className="section-kicker"><Sparkles size={13} /> YOUR NEXT IDEA IS WAITING</span>
            <h2>Ready to see things<br /><span className="gradient-text">differently?</span></h2>
            <p>That image in your camera roll? It has another dimension.</p>
            <a className="button button-primary" href="#studio">Make your first 3D <ArrowRight size={16} /></a>
            <span className="cta-note">Free to try. A little bit magical.</span>
          </div>
        </section>
      </main>

      <footer className="site-footer section-wrap">
        <div className="footer-top">
          <div className="footer-brand-block">
            <a className="brand" href="#"><span className="brand-mark"><Cuboid size={20} /></span><span>image<span className="brand-light">to</span>3d<span className="brand-ai">.ai</span></span></a>
            <p>Making the third dimension<br />a little more accessible.</p>
          </div>
          <div className="footer-links">
            <div><span className="footer-label">EXPLORE</span><a href="#features">Features</a><a href="#how-it-works">How it works</a><a href="#pricing">Pricing</a></div>
            <div><span className="footer-label">SAY HELLO</span><a href="mailto:hello@imagetothree.ai">Contact</a><a href="#faq">Help & FAQ</a><a href="#studio">Get started</a></div>
            <div><span className="footer-label">THE FINE PRINT</span><a href="mailto:privacy@imagetothree.ai?subject=Privacy%20policy">Privacy policy</a><a href="mailto:hello@imagetothree.ai?subject=Terms%20of%20service">Terms of service</a><a href="mailto:hello@imagetothree.ai?subject=About%20ImageTo3D">About us</a></div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} ImageTo3D AI. Made for makers, everywhere.</span>
          <span className="footer-social">A little more <span>✦</span> imagination, please.</span>
          <a href="mailto:hello@imagetothree.ai" aria-label="Contact ImageTo3D AI"><Github size={17} /></a>
        </div>
      </footer>
    </div>
  )
}

export default App
