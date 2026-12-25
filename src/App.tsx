import { useCallback, useEffect, useRef, useState } from 'react';
import type { RandomizerConfig } from './types/randomizer';
import { loadConfig, readConfigFromHash, saveConfig } from './utils/storage';
import { SnowCanvas } from './components/SnowCanvas';
import { FairyLights } from './components/FairyLights';
import { RandomizerPage } from './pages/RandomizerPage';
import { SetupPage } from './pages/SetupPage';

type Route = '/' | '/setup';

function parseRouteFromHash(): Route {
  const hash = window.location.hash;
  if (hash.startsWith('#/setup')) return '/setup';
  return '/';
}

export function App() {
  const [config, setConfig] = useState<RandomizerConfig>(() => {
    const fromHash = readConfigFromHash();
    if (fromHash) {
      saveConfig(fromHash);
      return fromHash;
    }
    return loadConfig();
  });

  const [route, setRoute] = useState<Route>(() => parseRouteFromHash());
  const [snowPaused, setSnowPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync document title on route changes
  useEffect(() => {
    document.title =
      route === '/setup'
        ? `Setup | ${config.eventTitle}`
        : config.eventTitle;
  }, [route, config.eventTitle]);

  // Listen to hash changes (including browser back/forward)
  useEffect(() => {
    const onHashChange = () => {
      const imported = readConfigFromHash();
      if (imported) {
        setConfig(imported);
        saveConfig(imported);
      }
      const nextRoute = parseRouteFromHash();
      const apply = () => setRoute(nextRoute);
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => void;
      };
      if (typeof doc.startViewTransition === 'function') {
        doc.startViewTransition(apply);
      } else {
        apply();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((target: Route) => {
    const targetHash = target === '/setup' ? '#/setup' : '#/';
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    } else {
      setRoute(target);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleConfigChange = useCallback((next: RandomizerConfig) => {
    setConfig(next);
    saveConfig(next);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    },
    []
  );

  return (
    <>
      <div
        className="app-backdrop"
        aria-hidden="true"
        style={{ backgroundImage: 'url("./art/christmas-backdrop.webp")' }}
      />
      <SnowCanvas paused={snowPaused} />
      <FairyLights />

      {route === '/setup' ? (
        <SetupPage
          config={config}
          onChangeConfig={handleConfigChange}
          onBack={() => navigate('/')}
          onToast={showToast}
        />
      ) : (
        <RandomizerPage
          config={config}
          snowPaused={snowPaused}
          onChangeConfig={handleConfigChange}
          onToggleSnow={() => setSnowPaused((p) => !p)}
          onToggleSound={() =>
            handleConfigChange({ ...config, soundEnabled: !config.soundEnabled })
          }
          onOpenSetup={() => navigate('/setup')}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}

export default App;
