// SPDX-License-Identifier: GPL-3.0-or-later
import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import type { MeDto } from '@tutor/shared';
import { api, ApiError, setCsrf, setUnauthorizedHandler } from './lib/api.ts';
import { useApp } from './lib/store.ts';
import { t } from './lib/i18n.ts';
import { Layout } from './components/Layout.tsx';
import { Loading } from './components/ui.tsx';
import { Toasts } from './components/Toasts.tsx';
import { LoginPage } from './pages/Login.tsx';
import { useLive } from './lib/live.ts';
import { SetupPage } from './pages/Setup.tsx';
import { OnboardingProvider } from './onboarding/index.ts';

const Dashboard = lazy(() => import('./pages/Dashboard.tsx'));
const Schedule = lazy(() => import('./pages/Schedule.tsx'));
const Classes = lazy(() => import('./pages/Classes.tsx'));
const ClassDetail = lazy(() => import('./pages/ClassDetail.tsx'));
const Students = lazy(() => import('./pages/Students.tsx'));
const StudentDetail = lazy(() => import('./pages/StudentDetail.tsx'));
const Fees = lazy(() => import('./pages/Fees.tsx'));
const Catalog = lazy(() => import('./pages/Catalog.tsx'));
const Staff = lazy(() => import('./pages/Staff.tsx'));
const Cash = lazy(() => import('./pages/Cash.tsx'));
const Payroll = lazy(() => import('./pages/Payroll.tsx'));
const Audit = lazy(() => import('./pages/Audit.tsx'));
const PrintReceipt = lazy(() => import('./print/PrintReceipt.tsx'));
const PrintNotice = lazy(() => import('./print/PrintNotice.tsx'));
const QuickAttendance = lazy(() => import('./pages/QuickAttendance.tsx'));
const Settings = lazy(() => import('./pages/Settings.tsx'));
const Guide = lazy(() => import('./onboarding/components.tsx'));

type Boot = 'loading' | 'setup' | 'login' | 'ready' | 'offline';

export function App() {
  const [boot, setBoot] = useState<Boot>('loading');
  const [needsToken, setNeedsToken] = useState(false);
  const setMe = useApp((s) => s.setMe);
  const setMode = useApp((s) => s.setMode);
  const setVersion = useApp((s) => s.setVersion);
  const me = useApp((s) => s.me);
  const can = useApp((s) => s.can);
  const loc = useLocation();

  const load = async () => {
    try {
      const st = await api.get<{ setup: boolean; mode: 'desktop' | 'server'; needsToken: boolean; version: string }>('/setup/status');
      setMode(st.mode);
      setVersion(st.version);
      setNeedsToken(st.needsToken);
      if (!st.setup) return setBoot('setup');
      try {
        const m = await api.get<MeDto>('/auth/me');
        setCsrf(m.csrfToken);
        setMe(m);
        setBoot('ready');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) setBoot('login');
        else throw e;
      }
    } catch {
      setBoot('offline');
    }
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setMe(null);
      setBoot('login');
    });
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (boot === 'loading') return <Loading />;
  if (boot === 'offline')
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div>
          <div className="text-lg font-semibold">{t('Không kết nối được máy chủ HOLO Tutor')}</div>
          <button className="mt-4 rounded bg-brand-600 px-4 py-2 text-white" onClick={() => void load()}>
            {t('Thử lại')}
          </button>
        </div>
      </div>
    );
  if (boot === 'setup')
    return (
      <>
        <SetupPage needsToken={needsToken} onDone={() => setBoot('login')} />
        <Toasts />
      </>
    );
  if (boot === 'login' || !me)
    return (
      <>
        <LoginPage onLogin={() => void load()} />
        <Toasts />
      </>
    );

  // Trang in: không menu
  if (loc.pathname.startsWith('/print/'))
    return (
      <OnboardingProvider>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/print/receipt/:id" element={<PrintReceipt />} />
            <Route path="/print/notice/:id" element={<PrintNotice />} />
          </Routes>
        </Suspense>
      </OnboardingProvider>
    );

  // Giáo viên / gia sư vào thẳng màn điểm danh nhanh (thường dùng điện thoại)
  const home = me.role === 'teacher' ? '/attendance' : can('class.view') ? '/schedule' : '/dashboard';
  // Hướng dẫn / product tour (module độc lập, xem docs/onboarding.md)
  return (
    <OnboardingProvider>
      <Live />
      <Layout>
        <Suspense fallback={<Loading />}>
          <Routes>
            {/* Vào phần mềm là tới Lịch học (việc làm nhiều nhất); ai không xem lịch thì vào Tổng quan */}
            <Route path="/" element={<Navigate to={home} replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/attendance" element={<QuickAttendance />} />
            <Route path="/classes" element={<Classes />} />
            <Route path="/classes/:id" element={<ClassDetail />} />
            <Route path="/students" element={<Students />} />
            <Route path="/students/:id" element={<StudentDetail />} />
            <Route path="/fees" element={<Fees />} />
            <Route path="/catalog" element={<Catalog />} />
            <Route path="/staff" element={<Staff />} />
            <Route path="/cash" element={<Cash />} />
            <Route path="/payroll" element={<Payroll />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
      <Toasts />
    </OnboardingProvider>
  );
}

/** Nhận thông báo dữ liệu đổi từ máy chủ để các màn hình đang mở tự cập nhật. */
function Live() {
  useLive();
  return null;
}
