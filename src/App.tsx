import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, Link } from 'react-router';
import { useAuth, useMe } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { PageLoader } from './ui';
import Landing from './pages/Landing';
import { AcceptInvite, ForgotPassword, Login, MfaSetup, PaymentReturn, RegisterHospital, RegisterPatient, ResetPassword, VerifyEmail } from './pages/auth/AuthPages';
import { AuthLayout } from './pages/auth/AuthLayout';
import Consultation from './pages/consultation/Consultation';
import { AppointmentsPage, ConsultationList, NotificationsPage, PatientHome, PrescriptionsPage } from './pages/patient/PatientPages';
import ProfilePage from './pages/profile/ProfilePage';
// Role-specific areas are split out so patients on slow networks don't download clinician/admin code.
const clinical = () => import('./pages/clinical/ClinicalPages');
const hospital = () => import('./pages/hospital/HospitalPages');
const admin = () => import('./pages/admin/AdminPages');
const DoctorQueue = lazy(() => clinical().then((m) => ({ default: m.DoctorQueue })));
const records = () => import('./pages/clinical/PatientRecords');
const PatientRecord = lazy(() => records().then((m) => ({ default: m.PatientRecord })));
const MyPatients = lazy(() => records().then((m) => ({ default: m.MyPatients })));
const HospitalDashboard = lazy(() => hospital().then((m) => ({ default: m.HospitalDashboard })));
const HospitalEncounters = lazy(() => hospital().then((m) => ({ default: m.HospitalEncounters })));
const HospitalPatients = lazy(() => hospital().then((m) => ({ default: m.HospitalPatients })));
const HospitalTeam = lazy(() => hospital().then((m) => ({ default: m.HospitalTeam })));
const HospitalAudit = lazy(() => hospital().then((m) => ({ default: m.HospitalAudit })));
const AdminOverview = lazy(() => admin().then((m) => ({ default: m.AdminOverview })));
const AdminVerification = lazy(() => admin().then((m) => ({ default: m.AdminVerification })));
const AdminUsers = lazy(() => admin().then((m) => ({ default: m.AdminUsers })));
const AdminAudit = lazy(() => admin().then((m) => ({ default: m.AdminAudit })));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics').then((m) => ({ default: m.AdminAnalytics })));
const help = () => import('./pages/help/HelpPages');
const HelpCentre = lazy(() => help().then((m) => ({ default: m.HelpCentre })));
const HelpArticlePage = lazy(() => help().then((m) => ({ default: m.HelpArticlePage })));
const ContactPage = lazy(() => help().then((m) => ({ default: m.ContactPage })));
const PublicTicketView = lazy(() => help().then((m) => ({ default: m.PublicTicketView })));
const support = () => import('./pages/support/SupportPages');
const SupportHome = lazy(() => support().then((m) => ({ default: m.SupportHome })));
const NewTicket = lazy(() => support().then((m) => ({ default: m.NewTicket })));
const TicketThread = lazy(() => support().then((m) => ({ default: m.TicketThread })));
const desk = () => import('./pages/admin/SupportDesk');
const SupportQueue = lazy(() => desk().then((m) => ({ default: m.SupportQueue })));
const DeskTicket = lazy(() => desk().then((m) => ({ default: m.DeskTicket })));
const CannedReplies = lazy(() => desk().then((m) => ({ default: m.CannedReplies })));
const SupportMetrics = lazy(() => desk().then((m) => ({ default: m.SupportMetrics })));
const HelpAdmin = lazy(() => desk().then((m) => ({ default: m.HelpAdmin })));
const HelpArticleEditor = lazy(() => desk().then((m) => ({ default: m.HelpArticleEditor })));
const HelpInsights = lazy(() => desk().then((m) => ({ default: m.HelpInsights })));

type Role = 'PATIENT' | 'DOCTOR' | 'HOSPITAL' | 'ADMIN' | 'SUPER_ADMIN';
const ADMINS: Role[] = ['ADMIN', 'SUPER_ADMIN'];

/** Signed-in only; staff without MFA are sent to set it up. (The API enforces all of this too.) */
function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready, mfaSetupRequired } = useAuth();
  const location = useLocation();
  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (mfaSetupRequired && location.pathname !== '/mfa/setup') return <Navigate to="/mfa/setup" replace />;
  return <>{children}</>;
}

function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const me = useMe();
  return roles.includes(me.role) ? <>{children}</> : <Navigate to="/app" replace />;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return <PageLoader />;
  return user ? <Navigate to="/app" replace /> : <>{children}</>;
}

function Home() {
  const me = useMe();
  switch (me.role) {
    case 'PATIENT': return <PatientHome />;
    case 'DOCTOR': return <DoctorQueue />;
    case 'HOSPITAL': return <HospitalDashboard />;
    case 'ADMIN':
    case 'SUPER_ADMIN': return <AdminOverview />;
  }
}

const HOSPITAL: Role[] = ['HOSPITAL'];
const CLINICAL: Role[] = ['DOCTOR', 'HOSPITAL'];

function Privacy() {
  return (
    <AuthLayout title="Privacy notice" subtitle="Summary — the full notice is provided by the SmartDoc data protection officer.">
      <div className="space-y-3 text-sm">
        <p>SmartDoc processes your health information to provide triage and connect you with doctors, under the Nigeria Data Protection Act 2023, with your explicit consent.</p>
        <p>Your messages, voice notes and records are encrypted. Hospitals see your records only if you allow it, and you can withdraw that access at any time. Every access is logged, and you can see who viewed your records.</p>
        <p>You can download a copy of your data or delete your account from your profile. Some clinical records may be kept for the period the law requires.</p>
        <p>SmartDoc’s assistant is not a doctor and does not diagnose. In an emergency, call 112.</p>
      </div>
    </AuthLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<GuestOnly><Landing /></GuestOnly>} />
        <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="/register/patient" element={<GuestOnly><RegisterPatient /></GuestOnly>} />
        <Route path="/register/hospital" element={<GuestOnly><RegisterHospital /></GuestOnly>} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/invite/:token" element={<AcceptInvite />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/help" element={<HelpCentre />} />
        <Route path="/help/:slug" element={<HelpArticlePage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/support/view/:reference" element={<PublicTicketView />} />
        <Route path="/mfa/setup" element={<RequireAuth><MfaSetup /></RequireAuth>} />
        <Route path="/payments/return" element={<RequireAuth><PaymentReturn /></RequireAuth>} />

        <Route path="/app" element={<RequireAuth><AppShell /></RequireAuth>}>
          <Route index element={<Home />} />
          <Route path="consultations" element={<RequireRole roles={['PATIENT', 'DOCTOR']}><ConsultationList /></RequireRole>} />
          <Route path="consultations/:id" element={<Consultation />} />
          <Route path="appointments" element={<RequireRole roles={['PATIENT', 'DOCTOR']}><AppointmentsPage /></RequireRole>} />
          <Route path="prescriptions" element={<RequireRole roles={['PATIENT', 'DOCTOR']}><PrescriptionsPage /></RequireRole>} />
          <Route path="patients" element={<RequireRole roles={['DOCTOR']}><MyPatients /></RequireRole>} />
          <Route path="patients/:id" element={<RequireRole roles={CLINICAL}><PatientRecord /></RequireRole>} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="support" element={<SupportHome />} />
          <Route path="support/new" element={<NewTicket />} />
          <Route path="support/:id" element={<TicketThread />} />
          <Route path="hospital/encounters" element={<RequireRole roles={HOSPITAL}><HospitalEncounters /></RequireRole>} />
          <Route path="hospital/patients" element={<RequireRole roles={HOSPITAL}><HospitalPatients /></RequireRole>} />
          <Route path="hospital/team" element={<RequireRole roles={['HOSPITAL']}><HospitalTeam /></RequireRole>} />
          <Route path="hospital/audit" element={<RequireRole roles={['HOSPITAL']}><HospitalAudit /></RequireRole>} />
          <Route path="admin/verification" element={<RequireRole roles={ADMINS}><AdminVerification /></RequireRole>} />
          <Route path="admin/users" element={<RequireRole roles={ADMINS}><AdminUsers /></RequireRole>} />
          <Route path="admin/audit" element={<RequireRole roles={ADMINS}><AdminAudit /></RequireRole>} />
          <Route path="admin/analytics" element={<RequireRole roles={ADMINS}><AdminAnalytics /></RequireRole>} />
          <Route path="admin/support" element={<RequireRole roles={ADMINS}><SupportQueue /></RequireRole>} />
          <Route path="admin/support/canned" element={<RequireRole roles={ADMINS}><CannedReplies /></RequireRole>} />
          <Route path="admin/support/metrics" element={<RequireRole roles={ADMINS}><SupportMetrics /></RequireRole>} />
          <Route path="admin/support/:id" element={<RequireRole roles={ADMINS}><DeskTicket /></RequireRole>} />
          <Route path="admin/help" element={<RequireRole roles={ADMINS}><HelpAdmin /></RequireRole>} />
          <Route path="admin/help/insights" element={<RequireRole roles={ADMINS}><HelpInsights /></RequireRole>} />
          <Route path="admin/help/:id" element={<RequireRole roles={ADMINS}><HelpArticleEditor /></RequireRole>} />
        </Route>

        <Route path="*" element={<AuthLayout title="Page not found"><Link to="/" className="underline">Go home</Link> · <Link to="/help" className="underline">Help centre</Link></AuthLayout>} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
