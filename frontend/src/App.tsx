import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import ErrorBoundary from './components/ErrorBoundary';
import { CardFlightProvider } from './components/FlyingCardLayer';

// Dev-only UI preview (/dev/cards, /dev/table) for checking visuals without the
// backend. `import.meta.env.DEV` is false in production builds, so this import
// and the route are removed from the bundle entirely.
const DevPreview = import.meta.env.DEV ? lazy(() => import('./pages/DevPreview')) : null;

export default function App() {
  return (
    <ErrorBoundary>
      <CardFlightProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/lobby" element={<LobbyPage />} />
            <Route path="/game" element={<GamePage />} />
            {DevPreview && (
              <Route
                path="/dev/*"
                element={
                  <Suspense fallback={null}>
                    <DevPreview />
                  </Suspense>
                }
              />
            )}
          </Routes>
        </BrowserRouter>
      </CardFlightProvider>
    </ErrorBoundary>
  );
}
