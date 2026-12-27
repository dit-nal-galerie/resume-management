import React, { Suspense, lazy } from 'react';

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Login from './components/login/Login';

import ConsentBanner from './components/common/ConsentBanner';
import ErrorBoundary from './components/common/ErrorBoundary';
import { ConsentProvider } from './shared/consent/ConsentContext';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { PageLoader } from './components/ui/Loader';
import AppLayout from './components/ui/AppLayout';
import ProtectedSession from './shared/auth/ProtectedSession';

// Code-Splitting (S-05): alle Routen lazy außer Login (`/` und `/login`),
// damit der initial geladene Bundle klein bleibt. Der QueryClientProvider
// kommt ausschließlich aus index.tsx (kein zweiter Client in der App).
const Profile = lazy(() => import('./components/profile/Profile'));
const CareerPage = lazy(() => import('./components/career/CareerPage'));
const SkillsPage = lazy(() => import('./components/skills/SkillsPage'));
const ResumeList = lazy(() => import('./components/ResumeList'));
const ResumeEditContainer = lazy(() => import('./components/resume/ResumeEditContainer'));
const ChangeAccessData = lazy(() => import('./components/profile/ChangeAccessData'));
const RequestPasswordReset = lazy(() => import('./components/login/RequestPasswordReset'));
const ResetPassword = lazy(() => import('./components/login/ResetPassword'));
const LegalPage = lazy(() => import('./components/legal/LegalPage'));

// S-06: jede Route bekommt ihr eigenes ErrorBoundary (Fehler einer Seite
// blenden nur diese Seite um). Kleiner Helper, damit die Routen lesbar bleiben.
const page = (node: React.ReactNode): React.ReactElement => <ErrorBoundary>{node}</ErrorBoundary>;

/**
 * Die Haupt-App-Komponente, die das Routing und die globalen Layout-Elemente verwaltet.
 * Verwendet React Router Dom v6 für die Navigation.
 */
const App: React.FC = () => (
  // Explizite Typisierung als React.FC ist guter Stil
  // BrowserRouter stellt den Routing-Kontext für die gesamte Anwendung bereit.
  <ConsentProvider>
    <BrowserRouter>
      <AppLayout>
        <ProtectedSession>
          <Routes>
            {/* Route für die Startseite und die explizite Login-Seite (eager) */}
            <Route path="/" element={page(<Login />)} />
            <Route path="/login" element={page(<Login />)} />
            <Route
              path="/skills"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <SkillsPage />
                </Suspense>
              )}
            />
            <Route
              path="/career"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <CareerPage />
                </Suspense>
              )}
            />
            {/* Route für die Profilseite des Benutzers */}
            <Route
              path="/profile"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <Profile />
                </Suspense>
              )}
            />
            {/* Route für die Anzeige der Liste der Lebensläufe */}
            <Route
              path="/resumes"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <ResumeList />
                </Suspense>
              )}
            />
            {/* Route für die Bearbeitung eines spezifischen Lebenslaufs, mit einem dynamischen Parameter ':resumeId' */}
            <Route
              path="/resume/:resumeId"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <ResumeEditContainer initial={null} />
                </Suspense>
              )}
            />
            {/* Route zum Ändern von Zugangsdaten */}
            <Route
              path="/changeaccess"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <ChangeAccessData />
                </Suspense>
              )}
            />
            {/* Route zur Anforderung einer Passwortzurücksetzung */}
            <Route
              path="/restore"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <RequestPasswordReset />
                </Suspense>
              )}
            />
            {/* Route zum Zurücksetzen des Passworts nach Anforderung */}
            <Route
              path="/reset-password"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <ResetPassword />
                </Suspense>
              )}
            />
            {/* Öffentliche Rechtsseiten (S-02): ohne Login erreichbar */}
            <Route
              path="/privacy"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <LegalPage type="privacy" />
                </Suspense>
              )}
            />
            <Route
              path="/impressum"
              element={page(
                <Suspense fallback={<PageLoader />}>
                  <LegalPage type="impressum" />
                </Suspense>
              )}
            />
          </Routes>
        </ProtectedSession>
      </AppLayout>
      {/* Cookie-Consent-Banner (S-01): bis zur Entscheidung sichtbar */}
      <ConsentBanner />
    </BrowserRouter>
    <ReactQueryDevtools initialIsOpen={false} />
  </ConsentProvider>
);

export default App;
