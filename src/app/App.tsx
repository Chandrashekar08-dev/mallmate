import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/queryClient';
import { useThemeStore } from '@/features/settings/themeStore';
import { useAuthStore } from '@/features/auth/authStore';
import { AppShell } from '@/app/AppShell';
import { WelcomePage, hasCompletedOnboarding } from '@/features/auth/WelcomePage';
import { AuthPage } from '@/features/auth/AuthPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { MallsPage } from '@/features/malls/MallsPage';
import { MallDashboardPage } from '@/features/malls/MallDashboardPage';
import { MapPage } from '@/features/map/MapPage';
import { SearchPage } from '@/features/map/SearchPage';
import { PlaceDetailsPage } from '@/features/map/PlaceDetailsPage';
import { RoutePage } from '@/features/routing/RoutePage';
import { SaveParkingPage } from '@/features/parking/SaveParkingPage';
import { ParkingSavedPage } from '@/features/parking/ParkingSavedPage';
import { FindMyCarPage } from '@/features/parking/FindMyCarPage';
import { useParkingStore } from '@/features/parking/parkingStore';
import { ScanPage } from '@/features/qr/ScanPage';
import { QrLinkHandlerPage } from '@/features/qr/QrLinkHandlerPage';
import { DemoQrPage } from '@/features/qr/DemoQrPage';
import { ExitReminderSheet } from '@/features/exit/ExitReminderSheet';
import { AssistantPage } from '@/features/assistant/AssistantPage';
import { AdminPage } from '@/features/admin/AdminPage';
import { ProfilePage } from '@/features/settings/ProfilePage';

function RootRedirect() {
  return <Navigate to={hasCompletedOnboarding() ? '/malls' : '/welcome'} replace />;
}

export function App() {
  const initTheme = useThemeStore((s) => s.initTheme);
  const initAuth = useAuthStore((s) => s.initAuth);
  const user = useAuthStore((s) => s.user);
  const loadParking = useParkingStore((s) => s.loadParking);
  const flushOutbox = useParkingStore((s) => s.flushOutbox);

  useEffect(() => {
    initTheme();
    void initAuth();
  }, [initTheme, initAuth]);

  useEffect(() => {
    void loadParking(user?.id ?? null);
    if (!user?.id) return;
    const onOnline = () => void flushOutbox(user.id);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user?.id, loadParking, flushOutbox]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/q/:code" element={<QrLinkHandlerPage />} />

          <Route element={<AppShell />}>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/malls" element={<MallsPage />} />
            <Route path="/m/:slug" element={<MallDashboardPage />} />
            <Route path="/m/:slug/map" element={<MapPage />} />
            <Route path="/m/:slug/search" element={<SearchPage />} />
            <Route path="/m/:slug/place/:id" element={<PlaceDetailsPage />} />
            <Route path="/m/:slug/route" element={<RoutePage />} />
            <Route path="/m/:slug/parking" element={<FindMyCarPage />} />
            <Route path="/m/:slug/parking/save" element={<SaveParkingPage />} />
            <Route path="/m/:slug/parking/saved" element={<ParkingSavedPage />} />
            <Route path="/m/:slug/scan" element={<ScanPage />} />
            <Route path="/m/:slug/assistant" element={<AssistantPage />} />
            <Route path="/demo/qr" element={<DemoQrPage />} />
            <Route path="/admin/*" element={<AdminPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/malls" replace />} />
          </Route>
        </Routes>
        <ExitReminderSheet />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
