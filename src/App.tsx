import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import StudentList from './pages/StudentList';
import StudentDetail from './pages/StudentDetail';
import Settings from './pages/Settings';
import UserManagement from './pages/UserManagement';
import StudentAssignments from './pages/StudentAssignments';
import VisaResults from './pages/VisaResults';
import VisaChecklist from './pages/VisaChecklist';
import VisaControl from './pages/VisaControl';
import Roadmaps from './pages/Roadmaps';
import UniversitySearch from './pages/UniversitySearch';
import UniversityResearch from './pages/UniversityResearch';
import DepartmentKeywordRules from './pages/DepartmentKeywordRules';
import UniversityDetail from './pages/UniversityDetail';
import CalendarPage from './pages/CalendarPage';
import Statistics from './pages/Statistics';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import SharedStudentDocument from './pages/SharedStudentDocument';
import SharedAIAdvisorReport from './pages/SharedAIAdvisorReport';
import MyProfile from './pages/MyProfile';
import MyRoadmap from './pages/MyRoadmap';
import MyFiles from './pages/MyFiles';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/TermsOfService';
import { PipelineStage, Student, UniversityData, UniversitySearchFilters } from './types';
import { useAuth } from './auth/AuthContext';
import { canAccessPage, getDefaultPage } from './auth/permissions';
import { studentService } from './services/studentService';

const getStageFromHash = () => {
  if (typeof window === 'undefined') {
    return null;
  }

  const hash = window.location.hash.replace(/^#/, '');
  const [path, queryString] = hash.split('?');

  if (path !== 'students' || !queryString) {
    return null;
  }

  const params = new URLSearchParams(queryString);
  return params.get('stage');
};

const CURRENT_PAGE_STORAGE_KEY = 'unic-current-page';
const SELECTED_UNIVERSITY_STORAGE_KEY = 'unic-selected-university';

const getStoredCurrentPage = () => {
  if (typeof window === 'undefined') return 'dashboard';
  return window.sessionStorage.getItem(CURRENT_PAGE_STORAGE_KEY) || 'dashboard';
};

const getStoredUniversity = (): UniversityData | null => {
  if (typeof window === 'undefined') return null;
  const storedUniversity = window.sessionStorage.getItem(SELECTED_UNIVERSITY_STORAGE_KEY);
  if (!storedUniversity) return null;

  try {
    return JSON.parse(storedUniversity) as UniversityData;
  } catch {
    window.sessionStorage.removeItem(SELECTED_UNIVERSITY_STORAGE_KEY);
    return null;
  }
};

const App: React.FC = () => {
  const { currentUser, isAuthenticated, isLoading, isPasswordRecovery, signOut } = useAuth();
  const { pathname } = useLocation();
  const [currentPage, setCurrentPage] = useState(getStoredCurrentPage);
  const [loadingSlow, setLoadingSlow] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [openStudentDetailedAnalysis, setOpenStudentDetailedAnalysis] = useState(false);
  const [selectedUniversity, setSelectedUniversity] = useState<UniversityData | null>(getStoredUniversity);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [studentStageFilter, setStudentStageFilter] = useState<string | null>(getStageFromHash());
  const [dashboardSearchRequest, setDashboardSearchRequest] = useState<{ filters: UniversitySearchFilters; id: number } | null>(null);
  const shareTokenMatch = pathname.match(/^\/share\/document\/([^/]+)\/?$/);
  const reportShareTokenMatch = pathname.match(/^\/share\/report\/([^/]+)\/?$/);
  const isPrivacyPolicy = pathname === '/privacy-policy' || pathname === '/privacy-policy/';
  const isTermsOfService = pathname === '/terms-of-service' || pathname === '/terms-of-service/';

  useEffect(() => {
    setLoadingSlow(false);
    if (!isLoading) return;
    const timer = window.setTimeout(() => setLoadingSlow(true), 15000);
    return () => window.clearTimeout(timer);
  }, [isLoading]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) setCurrentPage('dashboard');
  }, [isAuthenticated, isLoading]);

  useEffect(() => {
    if (currentUser && !canAccessPage(currentUser, currentPage)) {
      setCurrentPage(getDefaultPage(currentUser));
    }
  }, [currentPage, currentUser]);

  useEffect(() => {
    if (!currentUser || currentUser.role === 'Öğrenci') return;
    const prefetch = () => void studentService.getList().catch(error => {
      console.warn('Öğrenci verileri arka planda önceden yüklenemedi.', error);
    });
    const timeoutId = globalThis.setTimeout(prefetch, 300);
    return () => globalThis.clearTimeout(timeoutId);
  }, [currentUser]);

  useEffect(() => {
    window.sessionStorage.setItem(CURRENT_PAGE_STORAGE_KEY, currentPage);
  }, [currentPage]);

  useEffect(() => {
    if (selectedUniversity) {
      window.sessionStorage.setItem(SELECTED_UNIVERSITY_STORAGE_KEY, JSON.stringify(selectedUniversity));
    } else {
      window.sessionStorage.removeItem(SELECTED_UNIVERSITY_STORAGE_KEY);
    }
  }, [selectedUniversity]);

  const handleStudentSelect = (student: Student, options?: { openDetailedAnalysis?: boolean }) => {
    setSelectedStudent(student);
    setStudentStageFilter(student.pipelineStage === PipelineStage.FOLLOW ? PipelineStage.ANALYSE : student.pipelineStage);
    setOpenStudentDetailedAnalysis(!!options?.openDetailedAnalysis);
    setCurrentPage('student-detail');
  };

  const handleBackToStudents = (stage?: PipelineStage) => {
    if (stage) setStudentStageFilter(stage === PipelineStage.FOLLOW ? PipelineStage.ANALYSE : stage);
    setSelectedStudent(null);
    setOpenStudentDetailedAnalysis(false);
    setCurrentPage('students');
  };

  const handleUniversitySelect = (university: UniversityData) => {
    setSelectedUniversity(university);
    setCurrentPage('university-detail');
  };

  const handleBackToUniversities = () => {
    setSelectedUniversity(null);
    setCurrentPage('settings');
  };

  const handleDashboardUniversitySearch = (filters: UniversitySearchFilters) => {
    if (!currentUser || !canAccessPage(currentUser, 'universities')) return;
    setDashboardSearchRequest({ filters, id: Date.now() });
    setCurrentPage('universities');
  };

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('Oturum kapatma isteği tamamlanamadı.', error);
    } finally {
      window.sessionStorage.removeItem(CURRENT_PAGE_STORAGE_KEY);
      window.sessionStorage.removeItem(SELECTED_UNIVERSITY_STORAGE_KEY);
      window.sessionStorage.removeItem('unic-settings-active-tab');
      window.sessionStorage.removeItem('unic-settings-selected-view');
      setCurrentPage('dashboard');
    }
  };

  const renderContent = () => {
    if (!canAccessPage(currentUser!, currentPage)) {
      return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-amber-800">Bu sayfayı görüntüleme yetkiniz bulunmuyor.</div>;
    }

    switch (currentPage) {
      case 'dashboard':
        return (
          <Dashboard
            onUniversitySearch={handleDashboardUniversitySearch}
            canOpenUniversitySearch={canAccessPage(currentUser!, 'universities')}
          />
        );
      case 'students':
        return <StudentList onSelectStudent={handleStudentSelect} initialStageFilter={studentStageFilter} isSidebarCollapsed={isSidebarCollapsed} />;
      case 'student-detail':
        return selectedStudent ? (
          <StudentDetail
            student={selectedStudent}
            onBack={handleBackToStudents}
            isSidebarCollapsed={isSidebarCollapsed}
            openDetailedAnalysisOnMount={openStudentDetailedAnalysis}
            onDetailedAnalysisOpened={() => setOpenStudentDetailedAnalysis(false)}
          />
        ) : (
            <StudentList onSelectStudent={handleStudentSelect} initialStageFilter={studentStageFilter} isSidebarCollapsed={isSidebarCollapsed} />
          );
      case 'settings':
        return <Settings onUniversitySelect={handleUniversitySelect} onDepartmentKeywordRulesOpen={() => setCurrentPage('department-keyword-rules')} />;
      case 'user-management':
        return <UserManagement />;
      case 'student-assignments':
        return <StudentAssignments />;
      case 'department-keyword-rules':
        return <DepartmentKeywordRules />;
      case 'universities':
        return (
          <UniversitySearch
            initialFilters={dashboardSearchRequest?.filters}
            filterRequestId={dashboardSearchRequest?.id}
            onFilterRequestHandled={() => setDashboardSearchRequest(null)}
          />
        );
      case 'university-research':
        return <UniversityResearch />;
      case 'university-detail':
        return selectedUniversity ? (
          <UniversityDetail university={selectedUniversity} onBack={handleBackToUniversities} onUniversityUpdated={setSelectedUniversity} />
        ) : (
          <Settings />
        );
      case 'roadmap':
        return <Roadmaps />;
      case 'files':
        return <MyFiles userId={currentUser!.id} />;
      case 'my-profile':
        return <MyProfile userId={currentUser!.id} />;
      case 'my-roadmap':
        return <MyRoadmap userId={currentUser!.id} />;
      case 'visa-results':
        return <VisaResults />;
      case 'visa-checklist':
        return <VisaChecklist currentUser={currentUser!} />;
      case 'visa-control':
        return <VisaControl currentUser={currentUser!} />;
      case 'calendar':
        return <CalendarPage currentUser={currentUser!} />;
      case 'statistics':
        return <Statistics />;
      default:
        return (
          <Dashboard
            onUniversitySearch={handleDashboardUniversitySearch}
            canOpenUniversitySearch={canAccessPage(currentUser!, 'universities')}
          />
        );
    }
  };

  if (isPrivacyPolicy) {
    return <PrivacyPolicy />;
  }

  if (isTermsOfService) {
    return <TermsOfService />;
  }

  if (shareTokenMatch) {
    return <SharedStudentDocument token={shareTokenMatch[1]} />;
  }

  if (reportShareTokenMatch) {
    return <SharedAIAdvisorReport token={reportShareTokenMatch[1]} />;
  }

  if (isPasswordRecovery || pathname === '/reset-password' || pathname === '/reset-password/') {
    return <ResetPassword />;
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        <div className="space-y-4 px-6 text-center" role="status">
          <p>{loadingSlow ? 'Oturum doğrulaması beklenenden uzun sürüyor.' : 'Yükleniyor...'}</p>
          {loadingSlow && (
            <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white">Tekrar dene</button>
          )}
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !currentUser) {
    return <Login />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 font-sans">
      {isMobileSidebarOpen && (
        <button
          type="button"
          aria-label="Menüyü kapat"
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      <Sidebar 
        currentPage={currentPage} 
        setPage={(page) => {
          setCurrentPage(page);
          setIsMobileSidebarOpen(false);
        }}
        currentUser={currentUser}
        onLogout={handleLogout}
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
      />

      <main className={`min-w-0 max-w-none overflow-x-clip p-4 pt-20 transition-[margin] duration-300 sm:p-6 sm:pt-20 md:pt-6 lg:p-8 ${isSidebarCollapsed ? 'md:ml-20' : 'md:ml-64'}`}>
        <button
          type="button"
          aria-label="Menüyü aç"
          aria-expanded={isMobileSidebarOpen}
          onClick={() => setIsMobileSidebarOpen(true)}
          className="fixed left-4 top-4 z-30 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shadow-lg transition-colors hover:bg-indigo-600 md:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="h-full w-full">
          {renderContent()}
        </div>
      </main>
    </div>
  );
};

export default App;
