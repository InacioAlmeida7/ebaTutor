import { useEffect, useState } from 'react'
import { AboutDialog } from './components/AboutDialog'
import {
  ActivityIcon,
  BookOpenIcon,
  CpuIcon,
  InfoIcon,
  Volume2Icon,
  VolumeXIcon,
} from './components/Icons'
import { AnalysisPage } from './pages/AnalysisPage'
import { HomePage } from './pages/HomePage'
import { LearnPage } from './pages/LearnPage'
import { PlayPage } from './pages/PlayPage'
import { loadProgress, saveProgress, type UserProgress } from './services/progressService'
import { preloadSounds, setSoundEnabled, unlockAudio, warmupSounds } from './services/soundService'
import { preloadEbaImages } from './services/ebaMascot'

type RouteView = 'home' | 'learn' | 'play' | 'analysis'

export function App() {
  const [view, setView] = useState<RouteView>('home')
  const [learnOpeningId, setLearnOpeningId] = useState<string | undefined>(undefined)
  const [analysisSeed, setAnalysisSeed] = useState<{ key: number; pgn: string | null }>({
    key: 0,
    pgn: null,
  })
  const [aboutOpen, setAboutOpen] = useState<boolean>(false)
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress())

  useEffect(() => {
    setSoundEnabled(progress.soundEnabled)
  }, [progress.soundEnabled])

  useEffect(() => {
    warmupSounds()
    preloadEbaImages()
    const handleFirstGesture = () => {
      unlockAudio()
    }
    window.addEventListener('pointerdown', handleFirstGesture, {
      once: true,
      passive: true,
      capture: true,
    })
    window.addEventListener('keydown', handleFirstGesture, {
      once: true,
      passive: true,
      capture: true,
    })
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true })
      window.removeEventListener('keydown', handleFirstGesture, { capture: true })
    }
  }, [])

  function handleUpdateProgress(next: UserProgress) {
    setProgress(next)
    saveProgress(next)
  }

  function handleToggleSound() {
    const nextEnabled = !progress.soundEnabled
    setSoundEnabled(nextEnabled)
    if (nextEnabled) {
      preloadSounds()
    }
    handleUpdateProgress({
      ...progress,
      soundEnabled: nextEnabled,
    })
  }

  function handleGoLearn(openingId?: string) {
    setLearnOpeningId(openingId)
    setView('learn')
  }

  function handleOpenInAnalysis(pgn?: string) {
    setAnalysisSeed((prev) => ({ key: prev.key + 1, pgn: pgn ?? null }))
    setView('analysis')
  }

  const isSidebarLayout = view === 'play' || view === 'analysis'

  return (
    <div className={`app-shell${isSidebarLayout ? ' app-shell--sidebar' : ''}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => setView('home')}
          >
            <img
              src="/mascot/eba-happy.png"
              alt=""
              className="brand-mascot"
              width={28}
              height={28}
            />
            <span>ebaTutor</span>
          </button>

          <nav className="nav-links" aria-label="Navegação principal">
            <button
              type="button"
              className="nav-btn"
              aria-current={view === 'home' ? 'page' : undefined}
              onClick={() => setView('home')}
            >
              Início
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-current={view === 'learn' ? 'page' : undefined}
              onClick={() => handleGoLearn()}
            >
              <BookOpenIcon size={16} />
              Aprender
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-current={view === 'play' ? 'page' : undefined}
              onClick={() => setView('play')}
            >
              <CpuIcon size={16} />
              Jogar
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-current={view === 'analysis' ? 'page' : undefined}
              onClick={() => setView('analysis')}
            >
              <ActivityIcon size={16} />
              Análise
            </button>
            <button
              type="button"
              className="nav-btn"
              aria-label={progress.soundEnabled ? 'Silenciar som' : 'Ativar som'}
              aria-pressed={!progress.soundEnabled}
              title={progress.soundEnabled ? 'Som ativado' : 'Som silenciado'}
              onClick={handleToggleSound}
            >
              {progress.soundEnabled ? <Volume2Icon size={16} /> : <VolumeXIcon size={16} />}
              <span>{progress.soundEnabled ? 'Som' : 'Mudo'}</span>
            </button>
            <button
              type="button"
              className="nav-btn"
              onClick={() => setAboutOpen(true)}
            >
              <InfoIcon size={16} />
              Sobre
            </button>
          </nav>
        </div>
      </header>

      <main className="main-container">
        {view === 'home' && (
          <HomePage
            progress={progress}
            onNavigateLearn={handleGoLearn}
            onNavigatePlay={() => setView('play')}
            onNavigateAnalysis={() => setView('analysis')}
          />
        )}
        {view === 'learn' && (
          <LearnPage
            key={learnOpeningId ?? 'default'}
            progress={progress}
            initialOpeningId={learnOpeningId}
            onUpdateProgress={handleUpdateProgress}
          />
        )}
        {view === 'play' && (
          <PlayPage
            progress={progress}
            onUpdateProgress={handleUpdateProgress}
            onOpenInAnalysis={handleOpenInAnalysis}
          />
        )}
        {view === 'analysis' && (
          <AnalysisPage
            key={analysisSeed.key}
            initialPgn={analysisSeed.pgn}
          />
        )}
      </main>

      <AboutDialog open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  )
}

export default App
