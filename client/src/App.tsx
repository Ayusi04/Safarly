import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { LocationProvider } from '@/context/LocationContext';
import { ProfileProvider } from '@/context/ProfileContext';
import { ToastProvider } from '@/context/ToastContext';
import { DashboardPage } from '@/pages/DashboardPage';
import { DestinationDetailPage } from '@/pages/DestinationDetailPage';
import { ExplorePage } from '@/pages/ExplorePage';
import { LandingPage } from '@/pages/LandingPage';
import { PlanTripPage } from '@/pages/PlanTripPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { TripDetailPage } from '@/pages/TripDetailPage';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <ProfileProvider>
          <LocationProvider>
            <AppLayout>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/explore/:id" element={<DestinationDetailPage />} />
                <Route path="/plan" element={<PlanTripPage />} />
                <Route path="/trips/:tripId" element={<TripDetailPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppLayout>
          </LocationProvider>
        </ProfileProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
