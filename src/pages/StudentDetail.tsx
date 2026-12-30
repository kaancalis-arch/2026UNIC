import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Student, ExamDetails, PipelineStage, AnalysisReport, StudentDocument, StudentProfileNote, ApplicationStatus, UniversityApplication, UniversityOffer, MainDegreeData, CountryData, UserRole, InterviewAdvice, InterviewNote } from '../types';
import { studentService } from '../services/studentService';
import { studentProfileNoteService } from '../services/studentProfileNoteService';
import { studentDocumentService } from '../services/studentDocumentService';
import { documentTypeService, type DocumentTypeDefinition } from '../services/documentTypeService';
import { systemService } from '../services/systemService';
import { interestedProgramService } from '../services/interestedProgramService';
import { mainDegreeService } from '../services/mainDegreeService';
import { countryService } from '../services/countryService';
import { universityService } from '../services/universityService';
import { getPublicStorageUrl } from '../services/supabaseClient';
import { visaChecklistService, VisaChecklistItem } from '../services/visaChecklistService';
import { DEFAULT_PROFILE_BOXES, getVisibleProfileBoxIds, ProfileBoxConfig, profileBoxService } from '../services/profileBoxService';
import { SchoolNameRecord, schoolNameService } from '../services/schoolNameService';
import { getFlagEmoji, getCountryCode } from '../utils/countryUtils';
import { getReportableInterviewAdvice } from '../lib/interview';
import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { MOCK_TUITION_RANGES } from '../services/mockData';
import LanguageExamFields from '../components/LanguageExamFields';
import DocumentUploadField from '../components/DocumentUploadField';
import StudentAssignmentEditor from '../components/StudentAssignmentEditor';
import UniversityRoadmap from '../components/UniversityRoadmap';
import AIAdvisorPanel from '../components/AIAdvisorPanel';
import InterviewFill from '../components/InterviewFill';
import { useAuth } from '../auth/AuthContext';
import { 
  ArrowLeft, 
  BrainCircuit, 
  FileText, 
  Map as MapIcon, 
  Download,
  MessageSquare,
  CheckCircle,
  Clock,
  CheckSquare,
  Square,
  AlertOctagon,
  Sparkles,
  User,
  GraduationCap,
  School,
  Globe,
  Activity,
  CreditCard,
  BookOpen,
  ChevronDown,
  PieChart,
  AlertCircle,
  FileWarning,
  Phone,
  Mail,
  Edit2,
  Save,
  X,
  ClipboardList,
  Calendar,
  AlertTriangle,
  Printer,
  FileDown,
  Loader2,
  Plus,
  Users,
  Coins,
  Flag,
  FileCheck,
  Search,
  ExternalLink,
  Sun,
  MessageCircle,
  Star,
  Briefcase,
  Eye,
  EyeOff,
  Trash2,
  CircleX,
  Copy,
  FolderOpen,
  Mic
} from 'lucide-react';

interface StudentDetailProps {
  student: Student;
  onBack: (stage?: PipelineStage) => void;
  isSidebarCollapsed?: boolean;
  openDetailedAnalysisOnMount?: boolean;
  onDetailedAnalysisOpened?: () => void;
}

interface RequiredDocumentDefinition {
  id: string;
  label: string;
  englishName?: string;
  description?: string;
  allowMultiple: boolean;
  listType: 'general' | 'additional';
}

interface SuggestedProgramOffer {
  id: string;
  universityName: string;
  country: string;
  programName: string;
  programType?: 'Bachelor' | 'Master';
  tuitionRange?: string;
  programLink?: string;
}

const APPLICATION_STATUS_OPTIONS: Array<{
  value: ApplicationStatus;
  label: string;
  Icon: typeof Clock;
  activeClass: string;
  badgeClass: string;
}> = [
  { value: 'Başvuru Aşamasında', label: 'Başvuru Aşamasında', Icon: FileText, activeClass: 'border-rose-300 bg-rose-50 text-rose-700', badgeClass: 'border-rose-200 bg-rose-50 text-rose-700' },
  { value: 'Sonuç Bekleniyor', label: 'Başvuru Tamamlandı, Sonuç Bekleniyor', Icon: Clock, activeClass: 'border-amber-300 bg-amber-50 text-amber-700', badgeClass: 'border-amber-200 bg-amber-50 text-amber-700' },
  { value: 'Şartlı Kabul', label: 'Şartlı Kabul', Icon: AlertTriangle, activeClass: 'border-green-300 bg-green-50 text-green-700', badgeClass: 'border-green-300 bg-green-100 text-green-700' },
  { value: 'Kabul', label: 'Kabul', Icon: CheckCircle, activeClass: 'border-emerald-800 bg-emerald-700 text-white', badgeClass: 'border-emerald-800 bg-emerald-700 text-white' },
  { value: 'Red', label: 'Red', Icon: CircleX, activeClass: 'border-rose-300 bg-rose-50 text-rose-700', badgeClass: 'border-rose-200 bg-rose-50 text-rose-700' },
  { value: 'İptal', label: 'İptal', Icon: CircleX, activeClass: 'border-slate-300 bg-slate-100 text-slate-700', badgeClass: 'border-slate-300 bg-slate-100 text-slate-700' },
];

const getApplicationStatusLabel = (status: ApplicationStatus) =>
  APPLICATION_STATUS_OPTIONS.find(option => option.value === status)?.label || status;

const ENROLLMENT_STATUS_OPTIONS: ApplicationStatus[] = ['Şartlı Kabul', 'Kabul', 'İptal'];

const PARENT_RELATIONSHIP_OPTIONS = ['Anne', 'Baba', 'Vasi', 'Kardeş', 'Akraba', 'Diğer'];
const DEPARTMENT_COACHING_RECOMMENDATION = 'Başvuru sürecinde en önemli karar eğitim alacağın bölüme karar vermektir. Eğitim Koçluğu Desteği alarak başvuru yapacağın bölümlere karar verebilirsin.';
const DEPARTMENT_DECIDED_RECOMMENDATION = 'Bölüm tercihleri konusunda kararlı olman harika, Yol haritamızı bu doğrultuda belirleyeceğiz. Bölümler konusunda fikir değiştirmen halinde mutlaka bize haber vermelisin. Yol haritanı ona göre güncelleyebiliriz.';
const IELTS_UKVI_PREPARATION_NOTE = 'İngiltere Üniversite başvuruları için IELTS UKVI sınavına girmelisin';
const TURKISH_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const REPORT_FOOTER_LOGO_URL = getPublicStorageUrl(
  'system-images',
  'logos/academix-logo--11d0c5b2-de01-4e0c-8fca-6f6b11ba3563.png'
);

const FullscreenPortal: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) =>
  active ? createPortal(children, document.body) : <>{children}</>;

interface SearchableApplicationSelectProps {
  value: string;
  options: Array<{ value: string; label: string }>;
  placeholder: string;
  searchPlaceholder: string;
  emptyMessage: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

const SearchableApplicationSelect: React.FC<SearchableApplicationSelectProps> = ({
  value,
  options,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  disabled = false,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedOption = options.find(option => option.value === value);
  const normalizedSearchTerm = searchTerm.trim().toLocaleLowerCase('tr-TR');
  const filteredOptions = options.filter(option =>
    option.label.toLocaleLowerCase('tr-TR').includes(normalizedSearchTerm)
  );

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
      setSearchTerm('');
    }
  }, [disabled]);

  const close = () => {
    setIsOpen(false);
    setSearchTerm('');
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setIsOpen(previous => !previous);
          setSearchTerm('');
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-sm font-medium text-slate-700 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
      >
        <span className={selectedOption ? 'truncate' : 'truncate text-slate-400'}>
          {selectedOption?.label || placeholder}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && !disabled && (
        <div className="absolute z-40 mt-2 w-full min-w-[260px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                autoFocus
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Escape') close();
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm font-medium text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>
          <div role="listbox" className="max-h-60 overflow-y-auto p-1.5">
            {filteredOptions.map(option => {
              const isSelected = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(option.value);
                    close();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${isSelected ? 'bg-indigo-50 font-bold text-indigo-700' : 'text-slate-700 hover:bg-slate-50'}`}
                >
                  <span>{option.label}</span>
                  {isSelected && <CheckCircle className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
            {filteredOptions.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-slate-500">{emptyMessage}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

type StudentDetailTab = 'profile' | 'analysis' | 'contracts' | 'application' | 'enrollment' | 'ai-advisor';

// Options will be loaded from services

const formatPhone = (phone: string | undefined) => {
    if (!phone) return '-';
    // Sadece sayıları al
    const cleaned = ('' + phone).replace(/\D/g, '');
    if (cleaned.length === 11) {
        // Örn: 0500 123 45 67
        return `${cleaned.slice(0, 4)} ${cleaned.slice(4, 7)} ${cleaned.slice(7, 9)} ${cleaned.slice(9, 11)}`;
    } else if (cleaned.length === 10) {
        // 500 ile başlıyorsa ve baştaki 0 eksikse
        return `0${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 8)} ${cleaned.slice(8, 10)}`;
    }
    return phone;
};

const formatExamDate = (dateString?: string): string => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const d = date.getDate();
    const m = months[date.getMonth()];
    const y = date.getFullYear().toString().slice(-2);
    return `${d} ${m} ${y}`;
};

const getTodayIso = () => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${today.getFullYear()}-${month}-${day}`;
};

const formatBirthDate = (dateString?: string): string => {
    if (!dateString) return '-';

    const date = new Date(`${dateString}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? dateString
        : date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
};

const formatNoteDateTime = (dateString: string): string => {
    const date = new Date(dateString);
    return Number.isNaN(date.getTime())
        ? '-'
        : `${date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' })} - ${date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
};

const calculateAge = (dateString?: string): number | null => {
    if (!dateString) return null;

    const birthDate = new Date(`${dateString}T00:00:00`);
    if (Number.isNaN(birthDate.getTime())) return null;

    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDifference = today.getMonth() - birthDate.getMonth();
    if (monthDifference < 0 || (monthDifference === 0 && today.getDate() < birthDate.getDate())) {
        age--;
    }

    return age;
};

const convertImageBlobToPng = async (blob: Blob): Promise<ArrayBuffer> => {
    const image = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) {
      image.close();
      throw new Error('Görsel PDF için hazırlanamadı.');
    }
    context.drawImage(image, 0, 0);
    image.close();

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(result => result ? resolve(result) : reject(new Error('Görsel dönüştürülemedi.')), 'image/png');
    });
    return pngBlob.arrayBuffer();
};

const isExamExpired = (dateString?: string): boolean => {
    if (!dateString) return false;
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return false;
    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
    return date < twoYearsAgo;
};
const isImageUrl = (value?: string): boolean => /^https?:\/\//i.test(value || '');
const StudentDetail: React.FC<StudentDetailProps> = ({
  student: initialStudent,
  onBack,
  isSidebarCollapsed,
  openDetailedAnalysisOnMount = false,
  onDetailedAnalysisOpened,
}) => {
  const { currentUser } = useAuth();
  // Local state to handle updates immediately
  const [student, setStudent] = useState<Student>(initialStudent);
  const canUseAIAdvisor = Boolean(currentUser && student.branchId && (
    currentUser.role === UserRole.SUPER_ADMIN || currentUser.role === UserRole.ADMIN ||
    (currentUser.branch_id === student.branchId && (
      currentUser.role === UserRole.BRANCH_MANAGER ||
      ([UserRole.CONSULTANT, UserRole.REPRESENTATIVE, UserRole.STUDENT_REPRESENTATIVE].includes(currentUser.role) && student.assignedUserId === currentUser.id)
    ))
  ));
  const studentAge = calculateAge(student.dob);
  const citizenshipInfo = student.analysis?.citizenship;
  const hasGreenPassport = citizenshipInfo?.hasGreenPassport ?? student.hasGreenPassport ?? false;
  const hasForeignCitizenship = citizenshipInfo?.hasForeignCitizenship ?? student.hasForeignCitizenship ?? false;
  const foreignCitizenshipNote = citizenshipInfo?.foreignCitizenshipNote || student.foreignCitizenshipNote;
  const [activeTab, setActiveTab] = useState<StudentDetailTab>('profile');
  const [currentStage, setCurrentStage] = useState<PipelineStage>(
    student.pipelineStage === PipelineStage.FOLLOW ? PipelineStage.ANALYSE : student.pipelineStage
  );
  
  // PDF Loading State
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isGeneratingApplicationReport, setIsGeneratingApplicationReport] = useState(false);
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [isPrintPreviewReady, setIsPrintPreviewReady] = useState(false);
  const printPreviewPagesRef = useRef<HTMLDivElement>(null);
  const applicationReportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPrintPreviewOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsPrintPreviewOpen(false);
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isPrintPreviewOpen]);

  useEffect(() => {
    if (!isPrintPreviewOpen) {
      setIsPrintPreviewReady(false);
      return;
    }

    let cancelled = false;
    const paginateReport = async () => {
      const source = document.getElementById('unic-analysis-report-area');
      const container = printPreviewPagesRef.current;
      if (!source || !container) return;

      setIsPrintPreviewReady(false);
      await document.fonts.ready;
      await Promise.all(Array.from(source.querySelectorAll('img')).map(image => image.decode().catch(() => undefined)));
      if (cancelled) return;

      container.replaceChildren();
      const createPage = (fullPage = false) => {
        const page = document.createElement('div');
        page.dataset.analysisPreviewPage = 'true';
        page.className = fullPage
          ? 'analysis-print-report relative box-border h-[297mm] w-[210mm] shrink-0 overflow-hidden bg-white shadow-2xl'
          : 'analysis-print-report relative box-border h-[297mm] w-[210mm] shrink-0 overflow-hidden bg-white px-[12mm] pb-[24mm] pt-[12mm] shadow-2xl';
        container.appendChild(page);
        return page;
      };

      let page = createPage(true);
      Array.from(source.children).forEach((child, index) => {
        if (index === 1) page = createPage();
        const clone = child.cloneNode(true) as HTMLElement;
        clone.querySelectorAll<HTMLElement>('[data-pdf-hidden="true"]').forEach(element => element.remove());
        clone.style.marginTop = page.childElementCount > 0 ? '24px' : '0';

        if (index === 0) {
          clone.style.width = '210mm';
          clone.style.height = '297mm';
          clone.style.maxWidth = 'none';
          clone.style.borderRadius = '0';
          clone.style.boxShadow = 'none';
          const coverImage = clone.querySelector<HTMLImageElement>('img');
          if (coverImage) {
            coverImage.style.width = '100%';
            coverImage.style.height = '100%';
            coverImage.style.objectFit = 'fill';
          }
        }

        page.appendChild(clone);

        if (index > 0 && page.scrollHeight > page.clientHeight + 1 && page.childElementCount > 1) {
          const previousElement = clone.previousElementSibling as HTMLElement | null;
          const keepPreviousWithCurrent = previousElement?.dataset.analysisKeepWithNext === 'true';

          clone.remove();
          if (keepPreviousWithCurrent && previousElement) previousElement.remove();

          page = createPage();
          if (keepPreviousWithCurrent && previousElement) {
            previousElement.style.marginTop = '0';
            page.appendChild(previousElement);
            clone.style.marginTop = '24px';
          } else {
            clone.style.marginTop = '0';
          }
          page.appendChild(clone);
        }
      });

      const footerImages = Array.from(container.querySelectorAll<HTMLElement>('[data-analysis-preview-page="true"]')).slice(1).map(previewPage => {
        const footer = document.createElement('div');
        footer.className = 'absolute inset-x-[12mm] bottom-[7mm] flex h-[12mm] items-center justify-center border-t border-slate-100 pt-[3mm]';

        const logo = document.createElement('img');
        logo.src = REPORT_FOOTER_LOGO_URL;
        logo.alt = 'Academix Logo';
        logo.crossOrigin = 'anonymous';
        logo.className = 'h-[9mm] max-w-[48mm] object-contain';
        footer.appendChild(logo);
        previewPage.appendChild(footer);
        return logo;
      });

      await Promise.all(footerImages.map(image => image.decode().catch(() => undefined)));
      if (!cancelled) setIsPrintPreviewReady(true);
    };

    void paginateReport();
    return () => {
      cancelled = true;
      printPreviewPagesRef.current?.replaceChildren();
    };
  }, [isPrintPreviewOpen]);
  
  // Tuition Ranges
  const [tuitionRanges, setTuitionRanges] = useState<string[]>([]);

  // Document State
  const [studentDocuments, setStudentDocuments] = useState<StudentDocument[]>(student.documents || student.analysis?.documents || []);
  const [documentTypes, setDocumentTypes] = useState<DocumentTypeDefinition[]>([]);

  // Analysis Edit Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeEditTab, setActiveEditTab] = useState<string>('language');
  const [interviewHasPendingDraft, setInterviewHasPendingDraft] = useState(false);
  const [editForm, setEditForm] = useState<AnalysisReport>({
    language: {},
    academic: { exams: {} },
    social: {},
    preferences: {},
    budget: {}
  });

  // GPA Validation State
  const [gpaScale, setGpaScale] = useState<'100' | '4.0'>('100');
  const [gpaError, setGpaError] = useState<string>('');
  const [editAcademicInfo, setEditAcademicInfo] = useState({
    schoolName: student.schoolName || '',
    currentGrade: student.currentGrade || '',
    educationStatus: student.educationStatus || ''
  });
  const [editContactInfo, setEditContactInfo] = useState({
      firstName: student.firstName || '',
      lastName: student.lastName || '',
      phone: student.phone || '',
      email: student.email || '',
      dob: student.dob || '',
      parentName: student.parentInfo?.fullName || '',
      parentRelationship: student.parentInfo?.relationship || '',
      parentPhone: student.parentInfo?.phone || '',
      parentEmail: student.parentInfo?.email || '',
      parent2Name: student.parent2Info?.fullName || '',
      parent2Relationship: student.parent2Info?.relationship || '',
      parent2Phone: student.parent2Info?.phone || '',
      parent2Email: student.parent2Info?.email || ''
  });

  // School Application State
  const [newApp, setNewApp] = useState<Partial<UniversityApplication>>({
    country: '',
    universityName: '',
    programName: '',
    status: 'Başvuru Aşamasında',
    notes: ''
  });
  const [showAppForm, setShowAppForm] = useState(false);
  const [isAddingApplication, setIsAddingApplication] = useState(false);
  const [deletingApplicationId, setDeletingApplicationId] = useState<string | null>(null);
  const [applicationError, setApplicationError] = useState('');
  const [applicationNoteInputs, setApplicationNoteInputs] = useState<Record<string, string>>({});
  const [savingApplicationNoteId, setSavingApplicationNoteId] = useState<string | null>(null);
  const [applicationLogoPreview, setApplicationLogoPreview] = useState<{ url: string; universityName: string } | null>(null);
  
  // Dynamic Options
  const [allPrograms, setAllPrograms] = useState<string[]>([]);
  const [allMainDegrees, setAllMainDegrees] = useState<string[]>([]);
  const [allCountries, setAllCountries] = useState<string[]>([]);
  const [allCountriesData, setAllCountriesData] = useState<CountryData[]>([]);
  const [allUniversities, setAllUniversities] = useState<any[]>([]);
  const [turkeyHighSchools, setTurkeyHighSchools] = useState<SchoolNameRecord[]>([]);
  const [turkeyUniversities, setTurkeyUniversities] = useState<SchoolNameRecord[]>([]);
  const [suggestedUniversityFilter, setSuggestedUniversityFilter] = useState('');
  const [showProfileDepartmentResearch, setShowProfileDepartmentResearch] = useState(false);
  const [selectedSuggestedProgramIds, setSelectedSuggestedProgramIds] = useState<string[]>([]);
  const [selectedUniversityOfferIds, setSelectedUniversityOfferIds] = useState<string[]>([]);
  const [isRemovingSelectedOffers, setIsRemovingSelectedOffers] = useState(false);
  const [removingUniversityOfferId, setRemovingUniversityOfferId] = useState<string | null>(null);
  const universityOffersRef = useRef<HTMLDivElement>(null);
  const suggestedUniversitiesRef = useRef<HTMLDivElement>(null);
  const [mainDegreeDetails, setMainDegreeDetails] = useState<MainDegreeData[]>([]);
  const [showProgramAddForm, setShowProgramAddForm] = useState(false);
  const [newTargetProgramName, setNewTargetProgramName] = useState('');
  const [isSavingTargetProgram, setIsSavingTargetProgram] = useState(false);
  const [profileNotes, setProfileNotes] = useState<StudentProfileNote[]>([]);
  const [newProfileNote, setNewProfileNote] = useState('');
  const [newProfileNoteType, setNewProfileNoteType] = useState<StudentProfileNote['noteType']>('reminder');
  const [showProfileNotes, setShowProfileNotes] = useState(false);
  const [showArchivedProfileNotes, setShowArchivedProfileNotes] = useState(false);
  const [isLoadingProfileNotes, setIsLoadingProfileNotes] = useState(true);
  const [isSavingProfileNote, setIsSavingProfileNote] = useState(false);
  const [pendingProfileNoteId, setPendingProfileNoteId] = useState<string | null>(null);
  const [profileNoteError, setProfileNoteError] = useState('');
  const [reminderDateInput, setReminderDateInput] = useState(student.reminderDate || '');
  const [isSavingReminderDate, setIsSavingReminderDate] = useState(false);
  const visibleProfileNotes = profileNotes.filter(note => showArchivedProfileNotes
    ? note.completed
    : !note.completed);
  const hasAcademicExams = Object.values(student.analysis?.academic?.exams || {}).some(exam => exam.selected);
  const currentStudentIdRef = useRef(initialStudent.id);
  const addProfileNoteOperationRef = useRef<symbol | null>(null);
  const completeProfileNoteOperationRef = useRef<symbol | null>(null);
  const saveReminderDateOperationRef = useRef<symbol | null>(null);
  const [profileBoxes, setProfileBoxes] = useState<ProfileBoxConfig[]>(DEFAULT_PROFILE_BOXES);
  const [isGeneratingDocumentsPdf, setIsGeneratingDocumentsPdf] = useState(false);
  const [savingDocumentRequirementId, setSavingDocumentRequirementId] = useState<string | null>(null);
  const [showAdditionalDocumentPicker, setShowAdditionalDocumentPicker] = useState(false);
  const [showWhatsAppDocumentList, setShowWhatsAppDocumentList] = useState(false);
  const [documentRequirementNotes, setDocumentRequirementNotes] = useState<Record<string, string>>(
    student.analysis?.documentRequirementNotes || {}
  );
  const [savingDocumentNoteId, setSavingDocumentNoteId] = useState<string | null>(null);
  const [expandedDocumentNotes, setExpandedDocumentNotes] = useState<Record<string, boolean>>({});

  // Visa Checklist State
  const [visaItems, setVisaItems] = useState<VisaChecklistItem[]>([]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [isLoadingVisaItems, setIsLoadingVisaItems] = useState(false);
  const [visaChecklistExpanded, setVisaChecklistExpanded] = useState(false);
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});
  const [accommodationNoteInput, setAccommodationNoteInput] = useState('');
  const [isSavingAccommodation, setIsSavingAccommodation] = useState(false);
  const [hiddenAnalysisReportSections, setHiddenAnalysisReportSections] = useState<Record<string, boolean>>({});

  currentStudentIdRef.current = initialStudent.id;

  const normalizedTargetDegree = student.targetDegree || '';
  const universityOffers = student.analysis?.universityOffers || [];
  const showsLanguageProgramPreference = normalizedTargetDegree === 'Language Course' || normalizedTargetDegree === 'Summer Course';
  const showsAcademicPreference = normalizedTargetDegree === 'Master' || normalizedTargetDegree === 'Undergraduate';
  const showsHighSchoolProgramPreference = normalizedTargetDegree === 'High School';
  const selectedProgramTypes = student.targetPrograms || [];
  const applicationCountries = Array.from(new Set(allUniversities.flatMap((university: any) => university.countries || [])))
    .sort((left, right) => String(left).localeCompare(String(right), 'tr-TR'));
  const applicationUniversities = allUniversities
    .filter((university: any) => !newApp.country || (university.countries || []).includes(newApp.country))
    .sort((left: any, right: any) => left.name.localeCompare(right.name, 'tr-TR'));
  const selectedApplicationUniversity = allUniversities.find((university: any) => university.name === newApp.universityName);
  const applicationPrograms = [...(selectedApplicationUniversity?.programs || [])]
    .sort((left: any, right: any) => left.name.localeCompare(right.name, 'tr-TR'));
  const enrollmentApplication = student.applications?.find(application => application.isEnrollmentTarget)
    || student.applications?.find(application => application.status === 'Kabul' || application.status === 'Şartlı Kabul');
  const enrollmentUniversity = enrollmentApplication
    ? allUniversities.find((university: any) => university.name === enrollmentApplication.universityName)
    : undefined;
  const enrollmentCountry = enrollmentApplication?.country
    ? allCountriesData.find(country => country.name === enrollmentApplication.country)
    : undefined;
  const enrollmentCountryCode = enrollmentApplication?.country ? getCountryCode(enrollmentApplication.country) : '';
  const enrollmentStatusOption = APPLICATION_STATUS_OPTIONS.find(option => option.value === enrollmentApplication?.status)
    || APPLICATION_STATUS_OPTIONS[0];
  const enrollmentProgramLink = enrollmentApplication?.programLink
    || enrollmentUniversity?.programs?.find((program: any) => program.name === enrollmentApplication?.programName)?.link;
  const canViewDocuments = currentStage === PipelineStage.PROCESS
    || currentStage === PipelineStage.ENROLLMENT
    || currentStage === PipelineStage.STUDENT;
  const showsLanguageEducationPreference = selectedProgramTypes.some(program => {
    const normalizedProgram = program.toLocaleLowerCase('tr-TR');
    return normalizedProgram.includes('dil') || normalizedProgram.includes('language') || normalizedProgram.includes('yaz') || normalizedProgram.includes('summer');
  });

  useEffect(() => {
    if ((activeTab === 'application' && !canViewDocuments) || (activeTab === 'ai-advisor' && !canUseAIAdvisor)) {
      setActiveTab('profile');
    }
  }, [activeTab, canViewDocuments, canUseAIAdvisor]);

  useEffect(() => {
    setStudent(initialStudent);
    setCurrentStage(initialStudent.pipelineStage === PipelineStage.FOLLOW ? PipelineStage.ANALYSE : initialStudent.pipelineStage);
    setStudentDocuments(initialStudent.documents || initialStudent.analysis?.documents || []);
    setDocumentRequirementNotes(initialStudent.analysis?.documentRequirementNotes || {});
    setExpandedDocumentNotes({});
    setShowAdditionalDocumentPicker(false);
    setShowWhatsAppDocumentList(false);
    setApplicationNoteInputs({});
    setSavingApplicationNoteId(null);
    setApplicationLogoPreview(null);
    setApplicationError('');
    setIsAddingApplication(false);
    setDeletingApplicationId(null);
    setReminderDateInput(initialStudent.reminderDate || '');
    setProfileNotes([]);
    setNewProfileNote('');
    setNewProfileNoteType('reminder');
    setShowProfileNotes(false);
    setShowArchivedProfileNotes(false);
    setProfileNoteError('');
    setIsLoadingProfileNotes(true);
    setIsSavingProfileNote(false);
    setPendingProfileNoteId(null);
    setIsSavingReminderDate(false);
    setSelectedSuggestedProgramIds([]);
    setSelectedUniversityOfferIds([]);
    setIsRemovingSelectedOffers(false);
    addProfileNoteOperationRef.current = null;
    completeProfileNoteOperationRef.current = null;
    saveReminderDateOperationRef.current = null;
    let cancelled = false;
    void studentProfileNoteService.list(initialStudent.id).then(notes => {
      if (cancelled) return;
      setProfileNotes(notes);
    }).catch(error => {
      if (cancelled) return;
      console.error('Notlar yüklenemedi.', error);
      setProfileNoteError(error instanceof Error ? error.message : 'Notlar yüklenemedi.');
    }).finally(() => {
      if (!cancelled) setIsLoadingProfileNotes(false);
    });
    void studentDocumentService.list(initialStudent.id).then(documents => {
      if (cancelled) return;
      setStudentDocuments(documents);
    }).catch(error => {
      console.error('Öğrenci belgeleri yüklenemedi.', error);
    });
    void documentTypeService.getAll().then(definitions => {
      if (cancelled) return;
      setDocumentTypes(definitions.filter(definition => definition.isActive));
    }).catch(error => {
      console.error('Evrak türleri yüklenemedi.', error);
    });
    loadTuitionRanges();
    loadOptions();
    return () => { cancelled = true; };
  }, [initialStudent]);

  const getUniqueProgramNames = (programs: Array<{ name?: string }>) => {
    return Array.from(new Set(programs.map(item => item.name?.trim()).filter(Boolean) as string[]))
      .sort((a, b) => a.localeCompare(b, 'tr-TR'));
  };

  const visibleProfileBoxIds = useMemo(
    () => getVisibleProfileBoxIds(profileBoxes, student.targetPrograms || []),
    [profileBoxes, student.targetPrograms]
  );

  const shouldShowProfileBox = (boxId: string) => visibleProfileBoxIds.includes(boxId as any);
  const showLanguageEducationProfileBox = shouldShowProfileBox('languageEducationPreferences');
  const shouldShowHighSchoolField = (educationStatus: string, currentGrade: string) => (
    educationStatus === 'High School' && (currentGrade === '11. Sınıf' || currentGrade === '12. Sınıf')
  );

  const getSelectedPreferenceCountries = () => Array.from(new Set([
    ...(student.targetCountries || []),
    student.analysis?.preferences?.country1,
    student.analysis?.preferences?.country2,
    student.analysis?.preferences?.country3,
    student.analysis?.preferences?.country4,
    student.analysis?.preferences?.country5,
  ].map(value => value?.trim()).filter(Boolean) as string[]));

  const normalizeDefinitionLookupValue = (value?: string) => (value || '').trim().toLocaleLowerCase('tr-TR');

  const findCountryDefinition = (countryName: string) => {
    const normalizedCountryName = normalizeDefinitionLookupValue(countryName);
    if (!normalizedCountryName) return undefined;

    return allCountriesData.find(country => {
      const normalizedName = normalizeDefinitionLookupValue(country.name);
      const normalizedId = normalizeDefinitionLookupValue(country.id);

      return normalizedName === normalizedCountryName || normalizedId === normalizedCountryName;
    }) || allCountriesData.find(country => {
      const normalizedName = normalizeDefinitionLookupValue(country.name);

      return normalizedName.length > 2 && (
        normalizedName.includes(normalizedCountryName) || normalizedCountryName.includes(normalizedName)
      );
    });
  };

  type CountryEducationLevel = 'bachelor' | 'master' | 'general';

  const getCountryEducationLevel = (): CountryEducationLevel => {
    const valuesToCheck = [student.targetDegree, ...(student.targetPrograms || [])]
      .map(value => normalizeDefinitionLookupValue(value));
    const normalizedEducationStatus = normalizeDefinitionLookupValue(student.educationStatus);

    if (valuesToCheck.some(value => value.includes('master') || value.includes('yüksek lisans') || value.includes('yuksek lisans') || value.includes('graduate'))) {
      return 'master';
    }

    if (valuesToCheck.some(value => value.includes('undergraduate') || value.includes('bachelor') || value.includes('lisans') || value.includes('university') || value.includes('üniversite') || value.includes('universite'))) {
      return 'bachelor';
    }

    if (normalizedEducationStatus === 'university' || normalizedEducationStatus === 'master' || normalizedEducationStatus === 'graduate') {
      return 'master';
    }

    if (normalizedEducationStatus === 'high school') {
      return 'bachelor';
    }

    return 'general';
  };

  const getCountryEducationLevelLabel = (level: CountryEducationLevel) => {
    if (level === 'master') return 'Yüksek Lisans';
    if (level === 'bachelor') return 'Lisans';
    return student.targetDegree || 'Genel Eğitim';
  };

  const getCountryEducationReportItems = () => {
    const educationLevel = getCountryEducationLevel();
    const selectedPrograms = Array.from(new Set((student.targetPrograms || []).map(program => program.trim()).filter(Boolean)));

    return getSelectedPreferenceCountries().map(countryName => ({
      countryName,
      country: findCountryDefinition(countryName),
      educationLevel,
      selectedPrograms
    }));
  };

  const getReportAcademicSummary = () => {
    const detailParts: string[] = [];

    if (student.currentGrade) {
      const gradeText = student.currentGrade === 'Mezun'
        ? 'Mezunu'
        : `${student.currentGrade} öğrencisi`;
      detailParts.push(gradeText);
    }

    if (student.analysis?.academic?.educationField) {
      detailParts.push(`Bölümü ${student.analysis.academic.educationField}`);
    }

    let detailLine = detailParts.join(' - ');

    if (student.analysis?.academic?.gpa) {
      detailLine = `${detailLine}${detailLine ? ' ve ' : ''}Yaklaşık Not Ortalaması ${student.analysis.academic.gpa}`;
    }

    return {
      school: student.schoolName || 'Okul bilgisi girilmedi',
      detail: detailLine || 'Sınıf ve akademik bilgi girilmedi'
    };
  };

  const formatLanguageExamResult = (type?: string, score?: string, otherNote?: string) => {
    const examName = type === 'Diğer' ? (otherNote || type) : type;
    return [examName, score].filter(Boolean).join(' - ') || '-';
  };

  const loadOptions = async () => {
    try {
        const [programs, mainDegs, countries, universities, profileBoxConfig, turkeyHighSchoolData, turkeyUniversityData] = await Promise.all([
            interestedProgramService.getAll(),
            mainDegreeService.getAll(),
            countryService.getAll(),
            universityService.getAll(),
            profileBoxService.getAll(),
            schoolNameService.getAll('high_school'),
            schoolNameService.getAll('university')
        ]);
        setAllPrograms(getUniqueProgramNames(programs));
        setAllMainDegrees(mainDegs.map(d => d.name));
        setMainDegreeDetails(mainDegs);
        setAllCountries(countries.map(c => c.name));
        setAllCountriesData(countries);
        setAllUniversities(universities);
        setProfileBoxes(profileBoxConfig);
        setTurkeyHighSchools(turkeyHighSchoolData);
        setTurkeyUniversities(turkeyUniversityData);
    } catch (error) {
        console.error("Failed to load options", error);
    }
  };

  const loadTuitionRanges = async () => {
     try {
         const ranges = await systemService.getTuitionRanges();
         setTuitionRanges(ranges);
     } catch (error) {
         console.error("Failed to load tuition ranges", error);
     }
  };

  // Load visa checklist when country or visa type changes
  useEffect(() => {
    const schoolCountry = enrollmentApplication?.country;
    if (activeTab !== 'enrollment' || !schoolCountry || student.visaCountry === schoolCountry) return;

    setStudent(previous => ({ ...previous, visaCountry: schoolCountry }));
    void studentService.update(student.id, { visaCountry: schoolCountry }).catch(error => {
      console.error('Vize ülkesi okul ülkesinden güncellenemedi.', error);
    });
  }, [activeTab, enrollmentApplication?.country, student.id, student.visaCountry]);

  useEffect(() => {
    setAccommodationNoteInput(enrollmentApplication?.accommodationNote || '');
  }, [enrollmentApplication?.id, enrollmentApplication?.accommodationNote]);

  useEffect(() => {
    const loadVisaItems = async () => {
      if (student.visaCountry && student.visaType && student.visaType !== 'Vizeden Muaf') {
        setIsLoadingVisaItems(true);
        try {
          const items = await visaChecklistService.getItems(student.visaCountry, student.visaType);
          setVisaItems(items);
          setCheckedItems({});
        } catch (error) {
          console.error("Failed to load visa items", error);
        } finally {
          setIsLoadingVisaItems(false);
        }
      } else {
        setVisaItems([]);
        setCheckedItems({});
      }
    };
    loadVisaItems();
  }, [student.visaCountry, student.visaType]);

  const toggleVisaCheck = (id: string | undefined) => {
    if (!id) return;
    setCheckedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const VISA_CHECKLIST_CATEGORIES = [
    'Kişisel Belgeler',
    'E-devletten Alınacak Belgeler',
    'Banka Bilgileri',
    'Çalışma Belgeleri',
    'Danışmanınız Tarafından hazırlanacak Belgeler'
  ];

  const generateVisaReportText = () => {
    if (!student.visaCountry || !student.visaType) return "";
    
    const uncheckedItemsList = visaItems.filter(item => !checkedItems[item.id!]);
    const today = new Date().toLocaleDateString('tr-TR');
    
    let reportText = `🛂 *VİZE BELGE KONTROL RAPORU*\n`;
    reportText += `━━━━━━━━━━━━━━━━━━━\n`;
    reportText += `👤 *Öğrenci:* ${student.firstName} ${student.lastName}\n`;
    reportText += `🌍 *Ülke:* ${student.visaCountry}\n`;
    reportText += `📋 *Vize Tipi:* ${student.visaType}\n`;
    reportText += `📅 *Tarih:* ${today}\n`;
    reportText += `━━━━━━━━━━━━━━━━━━━\n\n`;
    
    if (uncheckedItemsList.length > 0) {
      reportText += `⚠️ *EKSİK BELGELER:*\n\n`;
      VISA_CHECKLIST_CATEGORIES.forEach(category => {
        const categoryUnchecked = uncheckedItemsList.filter(item => item.category === category);
        if (categoryUnchecked.length > 0) {
          reportText += `📂 *${category}*\n`;
          categoryUnchecked.forEach((item, i) => {
            reportText += `  ${i + 1}. ${item.task}`;
            if (item.translation_required) reportText += ` 🌐(Çeviri Gerekli)`;
            reportText += `\n`;
            if (item.description) reportText += `     _${item.description}_\n`;
            const note = itemNotes[item.id!];
            if (note) reportText += `     📝 *Not:* _${note}_\n`;
          });
          reportText += `\n`;
        }
      });
    } else {
      reportText += `✅ Tüm belgeler tamamlandı!\n\n`;
    }
    
    reportText += `━━━━━━━━━━━━━━━━━━━\n`;
    reportText += `✅ Tamamlanan: ${visaItems.length - uncheckedItemsList.length} / ${visaItems.length}\n`;
    reportText += `❌ Eksik: ${uncheckedItemsList.length} belge\n`;
    
    return reportText;
  };

  const downloadVisaReportPDF = () => {
    const reportText = generateVisaReportText();
    const pdf = new jsPDF();
    
    // Simple PDF generation
    pdf.setFontSize(16);
    pdf.text("Vize Belge Kontrol Raporu", 20, 20);
    pdf.setFontSize(10);
    
    const lines = reportText.replace(/\*/g, '').split('\n');
    let y = 30;
    lines.forEach(line => {
      if (y > 280) {
        pdf.addPage();
        y = 20;
      }
      pdf.text(line, 20, y);
      y += 7;
    });
    
    pdf.save(`${student.firstName}_${student.lastName}_Vize_Raporu.pdf`);
  };

  const handleSaveVisaChecklist = async () => {
    if (!student.visaCountry || !student.visaType) return;
    
    const reportText = generateVisaReportText();
    const uncheckedItemsList = visaItems.filter(item => !checkedItems[item.id!]);

    const newReport = {
      id: Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
      country: student.visaCountry,
      visaType: student.visaType,
      completedItems: visaItems.length - uncheckedItemsList.length,
      totalItems: visaItems.length,
      missingItemsReport: reportText
    };
    
    const updatedReports = [...(student.visaReports || []), newReport];
    try {
      await studentService.update(student.id, { visaReports: updatedReports });
      setStudent(prev => ({ ...prev, visaReports: updatedReports }));
      alert("Vize kontrol raporu kaydedildi!");
    } catch (error) {
      console.error("Failed to save visa checklist", error);
      alert("Kaydetme sırasında bir hata oluştu.");
    }
  };

  const handleStageChange = async (newStage: PipelineStage) => {
      // Logic for automatic stage transitions based on actions is handled in specific buttons
      // But we keep this for manual override if needed (though user asked for not manually selected)
      setCurrentStage(newStage);
      try {
        await studentService.update(student.id, { pipelineStage: newStage });
        setStudent(prev => ({ ...prev, pipelineStage: newStage }));
      } catch (e) {
        console.error("Failed to update stage", e);
      }
  };

  const handleAddApplication = async () => {
    if (isAddingApplication) return;
    if (!newApp.country || !newApp.universityName || !newApp.programName) {
      setApplicationError('Ülke, üniversite ve bölüm seçimi zorunludur.');
      return;
    }
    const selectedProgram = applicationPrograms.find((program: any) => program.name === newApp.programName);
    const application: UniversityApplication = {
        id: crypto.randomUUID(),
        country: newApp.country,
        universityName: newApp.universityName!,
        programName: newApp.programName!,
        programLink: newApp.programLink || selectedProgram?.link || undefined,
        status: newApp.status || 'Başvuru Aşamasında',
        noteItems: [],
    };
    const previousApps = student.applications || [];
    const updatedApps = [...previousApps, application];
    setApplicationError('');
    setIsAddingApplication(true);
    setStudent(previous => ({ ...previous, applications: updatedApps }));
    try {
        await studentService.update(student.id, { applications: updatedApps });
        setNewApp({ country: '', universityName: '', programName: '', programLink: '', status: 'Başvuru Aşamasında', notes: '' });
        setShowAppForm(false);
    } catch (error) {
        console.error("Failed to add application", error);
        setStudent(previous => ({ ...previous, applications: previousApps }));
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
        setApplicationError(`Başvuru kaydedilemedi: ${message}`);
    } finally {
        setIsAddingApplication(false);
    }
  };

  const handleDeleteApplication = async (application: UniversityApplication) => {
    if (deletingApplicationId || !window.confirm(`${application.universityName} başvurusu silinsin mi?`)) return;

    const previousApps = student.applications || [];
    const updatedApps = previousApps.filter(item => item.id !== application.id);
    setApplicationError('');
    setDeletingApplicationId(application.id);
    setStudent(previous => ({ ...previous, applications: updatedApps }));

    try {
      await studentService.update(student.id, { applications: updatedApps });
      setApplicationNoteInputs(previous => {
        const next = { ...previous };
        delete next[application.id];
        return next;
      });
    } catch (error) {
      console.error('Failed to delete application', error);
      setStudent(previous => ({ ...previous, applications: previousApps }));
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
      setApplicationError(`Başvuru silinemedi: ${message}`);
    } finally {
      setDeletingApplicationId(null);
    }
  };

  const buildAnalysisWithUniversityOffers = (offers: UniversityOffer[]): AnalysisReport => ({
    language: {},
    academic: { exams: {} },
    social: {},
    preferences: {},
    budget: {},
    ...(student.analysis || {}),
    universityOffers: offers,
  });

  const handleAddTargetProgram = async (selectedProgramName = newTargetProgramName) => {
    const programName = selectedProgramName.trim();
    if (!programName) return;

    const isKnownProgramType = allPrograms.some(program => program.toLocaleLowerCase('tr-TR') === programName.toLocaleLowerCase('tr-TR'));
    if (!isKnownProgramType) {
        alert('Lütfen Program Tanımları listesinden bir program tipi seçin.');
        return;
    }

    const currentPrograms = student.targetPrograms || [];
    const alreadyExists = currentPrograms.some(program => program.toLocaleLowerCase('tr-TR') === programName.toLocaleLowerCase('tr-TR'));

    if (alreadyExists) {
        setNewTargetProgramName('');
        setShowProgramAddForm(false);
        return;
    }

    if (currentPrograms.length >= 3) {
        alert('En fazla 3 program seçebilirsiniz.');
        return;
    }

    const updatedPrograms = [...currentPrograms, programName];
    setIsSavingTargetProgram(true);

    try {
        await studentService.update(student.id, { targetPrograms: updatedPrograms });
        setStudent(prev => ({ ...prev, targetPrograms: updatedPrograms }));
        setNewTargetProgramName('');
    } catch (e) {
        console.error("Failed to add target program", e);
        alert("Program eklenirken bir hata oluştu.");
    } finally {
        setIsSavingTargetProgram(false);
    }
  };

  const handleAddProfileNote = async () => {
    const text = newProfileNote.trim();
    if (!text || text.length > 2000 || isLoadingProfileNotes || isSavingProfileNote) return;

    const studentId = student.id;
    if (currentStudentIdRef.current !== studentId) return;
    const operation = Symbol();
    addProfileNoteOperationRef.current = operation;
    setIsSavingProfileNote(true);
    setProfileNoteError('');
    try {
      const note = await studentProfileNoteService.create(studentId, text, newProfileNoteType);
      if (currentStudentIdRef.current !== studentId || addProfileNoteOperationRef.current !== operation) return;
      setProfileNotes(previous => [note, ...previous]);
      setNewProfileNote('');
      setShowProfileNotes(true);
    } catch (error) {
      if (currentStudentIdRef.current !== studentId || addProfileNoteOperationRef.current !== operation) return;
      console.error('Not kaydedilemedi.', error);
      setProfileNoteError(error instanceof Error ? error.message : 'Not kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      if (currentStudentIdRef.current === studentId && addProfileNoteOperationRef.current === operation) {
        addProfileNoteOperationRef.current = null;
        setIsSavingProfileNote(false);
      }
    }
  };

  const handleSetProfileNoteCompleted = async (noteId: string, completed: boolean) => {
    if (isLoadingProfileNotes || pendingProfileNoteId) return;

    const studentId = student.id;
    if (currentStudentIdRef.current !== studentId) return;
    const operation = Symbol();
    completeProfileNoteOperationRef.current = operation;
    setPendingProfileNoteId(noteId);
    try {
      const updatedNote = await studentProfileNoteService.setCompleted(studentId, noteId, completed);
      if (currentStudentIdRef.current !== studentId || completeProfileNoteOperationRef.current !== operation) return;
      setProfileNotes(previous => previous.map(note => note.id === noteId ? updatedNote : note));
    } catch (error) {
      if (currentStudentIdRef.current !== studentId || completeProfileNoteOperationRef.current !== operation) return;
      console.error('Not durumu güncellenemedi.', error);
    } finally {
      if (currentStudentIdRef.current === studentId && completeProfileNoteOperationRef.current === operation) {
        completeProfileNoteOperationRef.current = null;
        setPendingProfileNoteId(null);
      }
    }
  };

  const handleSaveReminderDate = async (reminderDate: string | null) => {
    if (isSavingReminderDate) return;

    const studentId = student.id;
    if (currentStudentIdRef.current !== studentId) return;
    const operation = Symbol();
    saveReminderDateOperationRef.current = operation;
    setIsSavingReminderDate(true);
    try {
      const savedReminderDate = await studentProfileNoteService.setReminderDate(studentId, reminderDate);
      if (currentStudentIdRef.current !== studentId || saveReminderDateOperationRef.current !== operation) return;
      setStudent(previous => previous.id === studentId
        ? { ...previous, reminderDate: savedReminderDate || undefined }
        : previous);
      setReminderDateInput(savedReminderDate || '');
    } catch (error) {
      if (currentStudentIdRef.current !== studentId || saveReminderDateOperationRef.current !== operation) return;
      console.error('Hatırlatma tarihi kaydedilemedi.', error);
    } finally {
      if (currentStudentIdRef.current === studentId && saveReminderDateOperationRef.current === operation) {
        saveReminderDateOperationRef.current = null;
        setIsSavingReminderDate(false);
      }
    }
  };

  const handleSaveNotesSection = async () => {
    if (isSavingProfileNote || isSavingReminderDate) return;

    if (newProfileNote.trim()) {
      await handleAddProfileNote();
    }
    if (newProfileNoteType === 'reminder' && reminderDateInput !== (student.reminderDate || '')) {
      await handleSaveReminderDate(reminderDateInput || null);
    }
  };

  const handleRemoveTargetProgram = async (programName: string) => {
    const updatedPrograms = (student.targetPrograms || []).filter(program => program !== programName);
    setIsSavingTargetProgram(true);

    try {
        await studentService.update(student.id, { targetPrograms: updatedPrograms });
        setStudent(prev => ({ ...prev, targetPrograms: updatedPrograms }));
    } catch (e) {
        console.error("Failed to remove target program", e);
        alert("Program kaldırılırken bir hata oluştu.");
    } finally {
        setIsSavingTargetProgram(false);
    }
  };

  const isTurkeyUniversitySelected = (schoolName: string) => {
    const normalizedSchoolName = schoolName.trim().toLocaleLowerCase('tr-TR');
    return !!normalizedSchoolName && turkeyUniversities.some(university => university.name.toLocaleLowerCase('tr-TR') === normalizedSchoolName);
  };

  const isTurkeyHighSchoolSelected = (schoolName: string) => {
    const normalizedSchoolName = schoolName.trim().toLocaleLowerCase('tr-TR');
    return !!normalizedSchoolName && turkeyHighSchools.some(school => school.name.toLocaleLowerCase('tr-TR') === normalizedSchoolName);
  };

  const handleAddTurkeyHighSchoolFromAcademicForm = async () => {
    const schoolName = editAcademicInfo.schoolName.trim();
    if (!schoolName) return;

    try {
      const saved = await schoolNameService.add('high_school', schoolName);
      setTurkeyHighSchools(prev => prev.some(item => item.name.toLocaleLowerCase('tr-TR') === saved.name.toLocaleLowerCase('tr-TR'))
        ? prev
        : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name, 'tr-TR')));
      setEditAcademicInfo(prev => ({ ...prev, schoolName: saved.name }));
    } catch (error: any) {
      alert(error?.message || 'Lise listeye eklenemedi.');
    }
  };

  const handleAddTurkeyUniversityFromAcademicForm = async () => {
    const schoolName = editAcademicInfo.schoolName.trim();
    if (!schoolName) return;

    try {
      const saved = await schoolNameService.add('university', schoolName);
      setTurkeyUniversities(prev => prev.some(item => item.name.toLocaleLowerCase('tr-TR') === saved.name.toLocaleLowerCase('tr-TR'))
        ? prev
        : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name, 'tr-TR')));
      setEditAcademicInfo(prev => ({ ...prev, schoolName: saved.name }));
    } catch (error: any) {
      alert(error?.message || 'Üniversite listeye eklenemedi.');
    }
  };

  const addSuggestedProgramsAsOffers = async (programOffers: SuggestedProgramOffer[]) => {
    const existingOfferKeys = new Set(universityOffers.map(offer => `${offer.universityName}::${offer.programName}`));
    const offersToAdd: UniversityOffer[] = programOffers
        .filter(offer => !existingOfferKeys.has(`${offer.universityName}::${offer.programName}`))
        .map(offer => ({
            id: Math.random().toString(36).substr(2, 9),
            universityName: offer.universityName,
            programName: offer.programName,
            status: 'Başvuru Aşamasında',
            country: offer.country,
            programType: offer.programType,
            tuitionRange: offer.tuitionRange,
            programLink: offer.programLink,
        }));

    if (offersToAdd.length === 0) return;

    const updatedOffers = [...universityOffers, ...offersToAdd];
    const updatedAnalysis = buildAnalysisWithUniversityOffers(updatedOffers);

    try {
        await studentService.update(student.id, { analysis: updatedAnalysis });
        setStudent(prev => ({ ...prev, analysis: updatedAnalysis }));
        setSelectedSuggestedProgramIds(prev => prev.filter(id => !programOffers.some(offer => offer.id === id)));
        requestAnimationFrame(() => universityOffersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
        console.error("Failed to add selected suggested programs", e);
        alert('Seçilen üniversiteler önerilere eklenemedi. Lütfen tekrar deneyin.');
    }
  };

  const removeUniversityOffer = async (applicationId: string) => {
    if (removingUniversityOfferId || isRemovingSelectedOffers) return;

    const updatedOffers = universityOffers.filter(offer => offer.id !== applicationId);
    const updatedAnalysis = buildAnalysisWithUniversityOffers(updatedOffers);
    setRemovingUniversityOfferId(applicationId);

    try {
        await studentService.update(student.id, { analysis: updatedAnalysis });
        setStudent(prev => ({ ...prev, analysis: updatedAnalysis }));
        setSelectedUniversityOfferIds(prev => prev.filter(id => id !== applicationId));
    } catch (e) {
        console.error("Failed to remove university offer", e);
        alert('Üniversite önerisi tablodan çıkarılamadı. Lütfen tekrar deneyin.');
    } finally {
        setRemovingUniversityOfferId(null);
    }
  };

  const removeSelectedUniversityOffers = async () => {
    if (selectedUniversityOfferIds.length === 0 || removingUniversityOfferId || isRemovingSelectedOffers) return;

    const selectedIds = new Set(selectedUniversityOfferIds);
    const updatedOffers = universityOffers.filter(offer => !selectedIds.has(offer.id));
    const updatedAnalysis = buildAnalysisWithUniversityOffers(updatedOffers);
    setIsRemovingSelectedOffers(true);

    try {
        await studentService.update(student.id, { analysis: updatedAnalysis });
        setStudent(prev => ({ ...prev, analysis: updatedAnalysis }));
        setSelectedUniversityOfferIds([]);
    } catch (e) {
        console.error("Failed to remove selected university offers", e);
        alert('Seçilen üniversite önerileri silinemedi. Lütfen tekrar deneyin.');
    } finally {
        setIsRemovingSelectedOffers(false);
    }
  };

  const updateAppStatus = async (appId: string, status: ApplicationStatus) => {
    const updatedApps = student.applications?.map(app => 
        app.id === appId ? { ...app, status } : app
    );
    try {
        await studentService.update(student.id, { applications: updatedApps });
        setStudent(prev => ({ ...prev, applications: updatedApps }));
    } catch (e) {
        console.error("Failed to update app status", e);
    }
  };

  const handleEnrollment = async (appId: string) => {
    const selectedApplication = (student.applications || []).find(application => application.id === appId);
    const updatedApps = (student.applications || []).map(application => ({
      ...application,
      isEnrollmentTarget: application.id === appId,
    }));
    try {
        await studentService.update(student.id, {
          applications: updatedApps,
          pipelineStage: PipelineStage.ENROLLMENT,
          visaCountry: selectedApplication?.country || student.visaCountry,
        });
        setStudent(prev => ({
          ...prev,
          applications: updatedApps,
          pipelineStage: PipelineStage.ENROLLMENT,
          visaCountry: selectedApplication?.country || prev.visaCountry,
        }));
        setCurrentStage(PipelineStage.ENROLLMENT);
        setActiveTab('enrollment');
    } catch (error) {
        console.error("Failed to start enrollment", error);
        alert('İşlem süreci başlatılamadı. Lütfen tekrar deneyin.');
    }
  };

  const updateAccommodationStatus = async (status: 'Beklemede' | 'Tamamlandı') => {
    if (!enrollmentApplication || isSavingAccommodation) return;
    const updatedApps = (student.applications || []).map(application => application.id === enrollmentApplication.id
      ? { ...application, accommodationStatus: status }
      : application);
    setIsSavingAccommodation(true);
    try {
      await studentService.update(student.id, { applications: updatedApps });
      setStudent(previous => ({ ...previous, applications: updatedApps }));
    } catch (error) {
      console.error('Konaklama durumu kaydedilemedi.', error);
      alert('Konaklama durumu kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setIsSavingAccommodation(false);
    }
  };

  const saveAccommodationNote = async () => {
    if (!enrollmentApplication || isSavingAccommodation) return;
    const updatedApps = (student.applications || []).map(application => application.id === enrollmentApplication.id
      ? { ...application, accommodationNote: accommodationNoteInput.trim() }
      : application);
    setIsSavingAccommodation(true);
    try {
      await studentService.update(student.id, { applications: updatedApps });
      setStudent(previous => ({ ...previous, applications: updatedApps }));
    } catch (error) {
      console.error('Konaklama notu kaydedilemedi.', error);
      alert('Konaklama notu kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setIsSavingAccommodation(false);
    }
  };

  const handleDownloadPDF = async () => {
    const input = document.getElementById('student-printable-area');
    if (!input) return;

    setIsGeneratingPDF(true);
    try {
        // Use html2canvas to capture the element
        const canvas = await html2canvas(input, {
            scale: 2, // Improve quality
            useCORS: true, // Allow external images (if configured properly)
            logging: false,
            backgroundColor: '#ffffff'
        });

        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        
        const imgWidth = canvas.width;
        const imgHeight = canvas.height;
        
        // Calculate ratio to fit width
        const ratio = pdfWidth / imgWidth;
        const scaledHeight = imgHeight * ratio;

        let heightLeft = scaledHeight;
        let position = 0;

        // Add first page
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, scaledHeight);
        heightLeft -= pdfHeight;

        // Add subsequent pages if content is long
        while (heightLeft >= 0) {
            position = heightLeft - scaledHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, scaledHeight);
            heightLeft -= pdfHeight;
        }

        pdf.save(`${student.firstName}_${student.lastName}_Report.pdf`);
    } catch (error) {
        console.error("PDF Generation failed", error);
        alert("PDF oluşturulurken bir hata oluştu.");
    } finally {
        setIsGeneratingPDF(false);
    }
  };

  const addApplicationNote = async (appId: string) => {
    const text = (applicationNoteInputs[appId] || '').trim();
    if (!text || savingApplicationNoteId) return;
    const updatedApps = (student.applications || []).map(application => application.id === appId
      ? {
          ...application,
          noteItems: [
            ...(application.noteItems || []),
            { id: crypto.randomUUID(), text, createdAt: new Date().toISOString() },
          ],
        }
      : application);
    setSavingApplicationNoteId(appId);
    try {
      await studentService.update(student.id, { applications: updatedApps });
      setStudent(previous => ({ ...previous, applications: updatedApps }));
      setApplicationNoteInputs(previous => ({ ...previous, [appId]: '' }));
    } catch (error) {
      console.error('Başvuru notu eklenemedi.', error);
      alert('Başvuru notu eklenemedi. Lütfen tekrar deneyin.');
    } finally {
      setSavingApplicationNoteId(null);
    }
  };

  const deleteApplicationNote = async (appId: string, noteId: string) => {
    if (savingApplicationNoteId) return;
    const updatedApps = (student.applications || []).map(application => application.id === appId
      ? { ...application, noteItems: (application.noteItems || []).filter(note => note.id !== noteId) }
      : application);
    setSavingApplicationNoteId(appId);
    try {
      await studentService.update(student.id, { applications: updatedApps });
      setStudent(previous => ({ ...previous, applications: updatedApps }));
    } catch (error) {
      console.error('Başvuru notu silinemedi.', error);
      alert('Başvuru notu silinemedi. Lütfen tekrar deneyin.');
    } finally {
      setSavingApplicationNoteId(null);
    }
  };

  const deleteLegacyApplicationNote = async (appId: string) => {
    if (savingApplicationNoteId) return;
    const updatedApps = (student.applications || []).map(application => application.id === appId
      ? { ...application, notes: undefined }
      : application);
    setSavingApplicationNoteId(appId);
    try {
      await studentService.update(student.id, { applications: updatedApps });
      setStudent(previous => ({ ...previous, applications: updatedApps }));
    } catch (error) {
      console.error('Başvuru notu silinemedi.', error);
      alert('Başvuru notu silinemedi. Lütfen tekrar deneyin.');
    } finally {
      setSavingApplicationNoteId(null);
    }
  };

  const handleDownloadApplicationReport = async () => {
    const report = applicationReportRef.current;
    if (!report) return;

    setIsGeneratingApplicationReport(true);
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(report.querySelectorAll('img')).map(image => image.decode().catch(() => undefined)));
      const reportBlocks = Array.from(
        report.querySelectorAll<HTMLElement>('[data-application-report-block="true"]')
      );
      if (reportBlocks.length === 0) throw new Error('Başvuru raporu içeriği bulunamadı.');
      const pageHeader = report.querySelector<HTMLElement>('[data-application-report-page-header="true"]');
      if (!pageHeader) throw new Error('Başvuru raporu başlığı bulunamadı.');

      const pageHeaderCanvas = await html2canvas(pageHeader, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: clonedDocument => {
          const clonedHeader = clonedDocument.querySelector<HTMLElement>('[data-application-report-page-header="true"]');
          if (clonedHeader) clonedHeader.style.boxShadow = 'none';
        },
      });
      const pageHeaderImageData = pageHeaderCanvas.toDataURL('image/png');

      const renderedBlocks = [] as Array<{
        imageData: string;
        aspectRatio: number;
        gapBefore: number;
        keepWithNext: boolean;
      }>;
      for (const block of reportBlocks) {
        const canvas = await html2canvas(block, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          onclone: clonedDocument => {
            const clonedBlock = clonedDocument.querySelector<HTMLElement>(`[data-application-report-block-id="${block.dataset.applicationReportBlockId}"]`);
            if (clonedBlock) clonedBlock.style.boxShadow = 'none';
          },
        });
        renderedBlocks.push({
          imageData: canvas.toDataURL('image/png'),
          aspectRatio: canvas.height / canvas.width,
          gapBefore: Number(block.dataset.applicationReportGapMm || 0),
          keepWithNext: block.dataset.applicationReportKeepWithNext === 'true',
        });
      }

      const footerLogoImage = new Image();
      footerLogoImage.crossOrigin = 'anonymous';
      footerLogoImage.src = REPORT_FOOTER_LOGO_URL;
      await footerLogoImage.decode();
      const footerLogoCanvas = document.createElement('canvas');
      const footerLogoRenderScale = Math.min(1, 1000 / footerLogoImage.naturalWidth);
      footerLogoCanvas.width = Math.max(1, Math.round(footerLogoImage.naturalWidth * footerLogoRenderScale));
      footerLogoCanvas.height = Math.max(1, Math.round(footerLogoImage.naturalHeight * footerLogoRenderScale));
      const footerLogoContext = footerLogoCanvas.getContext('2d');
      if (!footerLogoContext) throw new Error('Footer logosu hazırlanamadı.');
      footerLogoContext.globalAlpha = 0.35;
      footerLogoContext.drawImage(footerLogoImage, 0, 0, footerLogoCanvas.width, footerLogoCanvas.height);
      const footerLogoData = footerLogoCanvas.toDataURL('image/png');

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const horizontalMargin = 10;
      const footerHeight = 18;
      const contentWidth = pageWidth - (horizontalMargin * 2);
      const pageHeaderTop = 6;
      const pageHeaderHeight = contentWidth * (pageHeaderCanvas.height / pageHeaderCanvas.width);
      const contentTop = pageHeaderTop + pageHeaderHeight + 4;
      const contentBottom = pageHeight - footerHeight - 3;
      const availableContentHeight = contentBottom - contentTop;
      let cursorY = contentTop;

      const startNewPage = () => {
        pdf.addPage();
        cursorY = contentTop;
      };

      renderedBlocks.forEach((block, index) => {
        const naturalHeight = contentWidth * block.aspectRatio;
        const scale = Math.min(1, availableContentHeight / naturalHeight);
        const blockWidth = contentWidth * scale;
        const blockHeight = naturalHeight * scale;
        const gapBefore = cursorY === contentTop ? 0 : block.gapBefore;
        const nextBlock = renderedBlocks[index + 1];
        const nextHeight = nextBlock
          ? Math.min(contentWidth * nextBlock.aspectRatio, availableContentHeight)
          : 0;
        const requiredHeight = gapBefore + blockHeight
          + (block.keepWithNext && nextBlock ? nextBlock.gapBefore + nextHeight : 0);

        if (cursorY > contentTop && cursorY + requiredHeight > contentBottom) {
          startNewPage();
        } else {
          cursorY += gapBefore;
        }

        const x = horizontalMargin + ((contentWidth - blockWidth) / 2);
        pdf.addImage(block.imageData, 'PNG', x, cursorY, blockWidth, blockHeight);
        cursorY += blockHeight;
      });

      const pageCount = pdf.getNumberOfPages();
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        pdf.setPage(pageNumber);
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.25);
        pdf.line(horizontalMargin, pageHeight - footerHeight, pageWidth - horizontalMargin, pageHeight - footerHeight);
        pdf.addImage(
          pageHeaderImageData,
          'PNG',
          horizontalMargin,
          pageHeaderTop,
          contentWidth,
          pageHeaderHeight,
        );

        const footerLogoMaxWidth = 46;
        const footerLogoMaxHeight = footerHeight - 4;
        const footerLogoScale = Math.min(
          footerLogoMaxWidth / footerLogoCanvas.width,
          footerLogoMaxHeight / footerLogoCanvas.height,
        );
        const footerLogoWidth = footerLogoCanvas.width * footerLogoScale;
        const footerLogoHeight = footerLogoCanvas.height * footerLogoScale;
        pdf.addImage(
          footerLogoData,
          'PNG',
          (pageWidth - footerLogoWidth) / 2,
          pageHeight - footerHeight + ((footerHeight - footerLogoHeight) / 2),
          footerLogoWidth,
          footerLogoHeight,
        );

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8);
        pdf.text(`Sayfa ${pageNumber} / ${pageCount}`, pageWidth - horizontalMargin, pageHeight - (footerHeight / 2) + 1, { align: 'right' });
      }
      const reportFileDate = new Intl.DateTimeFormat('tr-TR').format(new Date());
      const safeFilePart = (value: string) => value
        .trim()
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
        .replace(/_+/g, '_');
      pdf.save(`${safeFilePart(student.firstName)}_${safeFilePart(student.lastName)}_Basvuru_Raporu_${reportFileDate}.pdf`);
    } catch (error) {
      console.error('Başvuru raporu oluşturulamadı.', error);
      alert('Başvuru raporu oluşturulurken bir hata oluştu.');
    } finally {
      setIsGeneratingApplicationReport(false);
    }
  };

  const handlePrintAnalysisReport = async () => {
    const pages = Array.from(
      printPreviewPagesRef.current?.querySelectorAll<HTMLElement>('[data-analysis-preview-page="true"]') || []
    );
    if (pages.length === 0) return;

    setIsGeneratingPDF(true);
    try {
      await document.fonts.ready;
      await Promise.all(pages.flatMap(page => Array.from(page.querySelectorAll('img')).map(image => image.decode().catch(() => undefined))));
      const pageImages: string[] = [];

      for (const page of pages) {
        const canvas = await html2canvas(page, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          onclone: clonedDocument => {
            clonedDocument
              .querySelectorAll<HTMLElement>('[data-analysis-preview-page="true"]')
              .forEach(element => element.style.boxShadow = 'none');
          },
        });
        pageImages.push(canvas.toDataURL('image/png'));
      }

      const printFrame = document.createElement('iframe');
      printFrame.setAttribute('title', 'Analiz raporu yazdırma');
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      document.body.appendChild(printFrame);

      const printDocument = printFrame.contentDocument;
      const printWindow = printFrame.contentWindow;
      if (!printDocument || !printWindow) {
        printFrame.remove();
        throw new Error('Yazdırma penceresi açılamadı.');
      }

      printDocument.open();
      printDocument.write(`<!doctype html><html><head><title>UNIC Analiz Raporu</title><style>
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; background: #fff; }
        .page { width: 210mm; height: 297mm; overflow: hidden; background: #fff; page-break-after: always; break-after: page; }
        .page:last-child { page-break-after: auto; break-after: auto; }
        img { display: block; width: 210mm; height: auto; }
      </style></head><body>${pageImages.map(image => `<div class="page"><img src="${image}" alt="" /></div>`).join('')}</body></html>`);
      printDocument.close();

      await Promise.all(Array.from(printDocument.images).map(image => image.decode().catch(() => undefined)));

      const cleanup = () => printFrame.remove();
      printWindow.addEventListener('afterprint', cleanup, { once: true });
      printWindow.focus();
      printWindow.print();
      window.setTimeout(cleanup, 60000);
    } catch (error) {
      console.error('Analysis report print failed', error);
      alert('Rapor yazdırmaya hazırlanırken bir hata oluştu.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // --- Document Logic Start ---
  
  const refreshDocuments = async () => {
    setStudentDocuments(await studentDocumentService.list(student.id));
  };

  const uploadDocument = async (documentTypeId: string, file: File, note?: string) => {
    await studentDocumentService.upload(student.id, documentTypeId, file, note);
    await refreshDocuments();
  };

  const viewDocument = async (document: StudentDocument) => {
    const url = await studentDocumentService.createViewUrl(student.id, document.id);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const deleteDocument = async (document: StudentDocument) => {
    if (!window.confirm(`${document.originalName || document.type} kalıcı olarak silinsin mi? Dosya sistemden ve Google Drive'dan kaldırılacaktır.`)) return;
    await studentDocumentService.permanentlyDelete(document.id);
    await refreshDocuments();
  };

  const createDocumentShare = async (document: StudentDocument, hours: 24 | 72 | 168) => {
    const share = await studentDocumentService.createShareLink(document.id, hours);
    await refreshDocuments();
    return share.url;
  };

  const revokeDocumentShare = async (document: StudentDocument) => {
    if (!document.activeShare) return;
    await studentDocumentService.revokeShareLink(document.activeShare.id);
    await refreshDocuments();
  };

  const handleDocDateChange = (docId: string, date: string) => {
      setStudentDocuments(prev => prev.map(d => 
        d.id === docId ? { ...d, expiryDate: date } : d
      ));
      // In a real app, auto-save or save button needed
  };

  const getExpiryStatus = (expiryDate?: string) => {
      if (!expiryDate) return { status: 'none', color: 'text-slate-400', bg: 'bg-slate-100', label: '' };
      
      const today = new Date();
      const expiry = new Date(expiryDate);
      const monthsUntilExpiry = (expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24 * 30);

      if (expiry < today) {
          return { status: 'expired', color: 'text-rose-600', bg: 'bg-rose-50 border-rose-200', label: 'Süresi Dolmuş' };
      } else if (monthsUntilExpiry < 6) {
          return { status: 'warning', color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200', label: 'Süresi Doluyor' };
      } else {
          return { status: 'valid', color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200', label: 'Geçerli' };
      }
  };

  const updateDocumentVisibility = async (
    documentTypeId: string,
    visible: boolean
  ) => {
    if (savingDocumentRequirementId) return;

    const previousStudent = student;
    const currentAnalysis: AnalysisReport = student.analysis || {
      language: {},
      academic: { exams: {} },
      social: {},
      preferences: {},
      budget: {},
    };
    const updatedAnalysis: AnalysisReport = {
      ...currentAnalysis,
      documentRequirements: {
        ...(currentAnalysis.documentRequirements || {}),
        [documentTypeId]: visible ? 'optional' : 'not_requested',
      },
    };

    setSavingDocumentRequirementId(documentTypeId);
    setStudent(previous => ({ ...previous, analysis: updatedAnalysis }));
    try {
      await studentService.update(student.id, { analysis: updatedAnalysis });
    } catch (error) {
      console.error('Belge gereklilik durumu kaydedilemedi.', error);
      setStudent(previousStudent);
      alert('Belge durumu kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setSavingDocumentRequirementId(null);
    }
  };

  const saveDocumentRequirementNote = async (documentTypeId: string) => {
    if (savingDocumentNoteId) return;

    const previousStudent = student;
    const note = (documentRequirementNotes[documentTypeId] || '').trim();
    const currentAnalysis: AnalysisReport = student.analysis || {
      language: {},
      academic: { exams: {} },
      social: {},
      preferences: {},
      budget: {},
    };
    const updatedNotes = { ...(currentAnalysis.documentRequirementNotes || {}) };
    if (note) updatedNotes[documentTypeId] = note;
    else delete updatedNotes[documentTypeId];

    const updatedAnalysis: AnalysisReport = {
      ...currentAnalysis,
      documentRequirementNotes: updatedNotes,
    };

    setSavingDocumentNoteId(documentTypeId);
    setDocumentRequirementNotes(previous => ({ ...previous, [documentTypeId]: note }));
    setStudent(previous => ({ ...previous, analysis: updatedAnalysis }));
    try {
      await studentService.update(student.id, { analysis: updatedAnalysis });
    } catch (error) {
      console.error('Belge notu kaydedilemedi.', error);
      setStudent(previousStudent);
      setDocumentRequirementNotes(previousStudent.analysis?.documentRequirementNotes || {});
      alert('Belge notu kaydedilemedi. Lütfen tekrar deneyin.');
    } finally {
      setSavingDocumentNoteId(null);
    }
  };

  const documentStatus = useMemo(() => {
    const uploadedIds = new Set(
      studentDocuments
        .filter(document => document.status !== 'archived')
        .map(document => document.documentTypeId)
    );
    const allDefinitions: RequiredDocumentDefinition[] = documentTypes.map(definition => ({
        id: definition.id,
        label: definition.name,
        englishName: definition.englishName,
        description: definition.note,
        allowMultiple: definition.allowMultiple,
        listType: definition.listType,
      }));
    const savedRequirements = student.analysis?.documentRequirements || {};
    const definitions = allDefinitions.filter(definition => {
      const savedState = savedRequirements[definition.id];
      if (savedState === 'not_requested') return false;
      if (definition.listType === 'general') return true;
      return savedState === 'required' || savedState === 'optional' || uploadedIds.has(definition.id);
    });
    const available = allDefinitions.filter(definition => !definitions.some(item => item.id === definition.id));
    const total = definitions.length;
    const completed = definitions.filter(r => uploadedIds.has(r.id)).length;
    const missing = definitions.filter(r => !uploadedIds.has(r.id));
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 100;

    return { definitions, available, completed, total, percentage, missing };
  }, [documentTypes, studentDocuments, student.analysis?.documentRequirements]);

  const whatsAppDocumentMessage = [
    `${student.firstName} ${student.lastName} - Başvuru Belgeleri`,
    `Tamamlanan: ${documentStatus.completed}`,
    `Eksik: ${documentStatus.missing.length}`,
    '',
    ...documentStatus.definitions.map(document => {
      const isUploaded = studentDocuments.some(uploaded => uploaded.documentTypeId === document.id && uploaded.status !== 'archived');
      return `${isUploaded ? '✅' : '❌'} ${document.label}`;
    })
  ].join('\n');
  const googleDriveFolderId = studentDocuments.find(document => document.googleDriveFolderId)?.googleDriveFolderId;

  const handleViewAllDocumentsAsPdf = async () => {
    if (isGeneratingDocumentsPdf) return;

    const documentsByRequiredOrder = documentStatus.definitions.flatMap(required =>
      studentDocuments.filter(document => document.documentTypeId === required.id && document.status !== 'archived')
    );
    const listedIds = new Set(documentsByRequiredOrder.map(document => document.id));
    const orderedDocuments = [
      ...documentsByRequiredOrder,
      ...studentDocuments.filter(document => !listedIds.has(document.id) && document.status !== 'archived')
    ];

    if (orderedDocuments.length === 0) {
      alert('PDF olarak görüntülenecek yüklenmiş belge bulunmuyor.');
      return;
    }

    const previewWindow = window.open('about:blank', '_blank');
    if (previewWindow) {
      previewWindow.opener = null;
      previewWindow.document.body.innerHTML = '<p style="font-family: sans-serif; padding: 24px;">Belgeler PDF olarak hazırlanıyor...</p>';
    }
    setIsGeneratingDocumentsPdf(true);

    try {
      const { PDFDocument } = await import('pdf-lib');
      const mergedPdf = await PDFDocument.create();

      for (const documentItem of orderedDocuments) {
        const documentUrl = await studentDocumentService.createViewUrl(student.id, documentItem.id);
        const response = await fetch(documentUrl);
        if (!response.ok) throw new Error(`${documentItem.type} indirilemedi.`);

        const blob = await response.blob();
        const fileName = (documentItem.originalName || documentItem.fileName || '').toLocaleLowerCase('tr-TR');
        const isPdf = blob.type === 'application/pdf' || fileName.endsWith('.pdf');

        if (isPdf) {
          const sourcePdf = await PDFDocument.load(await blob.arrayBuffer());
          const pages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());
          pages.forEach(page => mergedPdf.addPage(page));
          continue;
        }

        const imageBytes = blob.type === 'image/jpeg' || fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')
          ? await blob.arrayBuffer()
          : await convertImageBlobToPng(blob);
        const embeddedImage = blob.type === 'image/jpeg' || fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')
          ? await mergedPdf.embedJpg(imageBytes)
          : await mergedPdf.embedPng(imageBytes);
        const page = mergedPdf.addPage([595.28, 841.89]);
        const availableWidth = page.getWidth() - 48;
        const availableHeight = page.getHeight() - 48;
        const scale = Math.min(availableWidth / embeddedImage.width, availableHeight / embeddedImage.height, 1);
        const width = embeddedImage.width * scale;
        const height = embeddedImage.height * scale;
        page.drawImage(embeddedImage, {
          x: (page.getWidth() - width) / 2,
          y: (page.getHeight() - height) / 2,
          width,
          height
        });
      }

      const pdfBytes = await mergedPdf.save();
      const pdfBlob = new Blob([pdfBytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
      const pdfUrl = URL.createObjectURL(pdfBlob);

      if (previewWindow) {
        previewWindow.location.href = pdfUrl;
      } else {
        window.open(pdfUrl, '_blank', 'noopener,noreferrer');
      }
      window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
    } catch (error) {
      previewWindow?.close();
      console.error('Documents PDF preview failed', error);
      alert('Belgeler PDF olarak hazırlanırken bir hata oluştu.');
    } finally {
      setIsGeneratingDocumentsPdf(false);
    }
  };

  const getProgressColor = (percent: number) => {
      if (percent === 100) return 'text-emerald-600 bg-emerald-600';
      if (percent >= 50) return 'text-indigo-600 bg-indigo-600';
      return 'text-amber-500 bg-amber-500';
  };
  
  const getProgressBg = (percent: number) => {
      if (percent === 100) return 'bg-emerald-100 border-emerald-200';
      if (percent >= 50) return 'bg-indigo-50 border-indigo-100';
      return 'bg-amber-50 border-amber-100';
  };
  // --- Document Logic End ---

  const openEditModal = (tab?: string) => {
      if (tab) setActiveEditTab(tab);

      if (tab === 'preferences' && !showsAcademicPreference) {
          if (showsLanguageProgramPreference) {
              setActiveEditTab('languageProgramPreference');
          } else if (showsHighSchoolProgramPreference) {
              setActiveEditTab('highSchoolProgramPreference');
          }
      }

      // Determine initial GPA scale
      const currentGpa = student.analysis?.academic?.gpa;
      if (currentGpa) {
          const num = parseFloat(currentGpa);
          if (!isNaN(num) && num <= 4.0 && num > 0) {
              setGpaScale('4.0');
          } else {
              setGpaScale('100');
          }
      } else {
          setGpaScale('100');
      }
      setGpaError('');

      const preferences = { ...(student.analysis?.preferences || {}) };
      const hasLegacyUndecidedPreference = preferences.program1Category === 'kararsiz'
          || preferences.program2Category === 'kararsiz'
          || preferences.program1 === 'Bölüm konusunda kesin kararlı değilim'
          || preferences.program2 === 'Bölüm konusunda kesin kararlı değilim';
      if (hasLegacyUndecidedPreference) {
          preferences.isUndecidedAboutDepartment = true;
          preferences.departmentDecisionStatus = 'undecided';
          if (preferences.program1Category === 'kararsiz') preferences.program1Category = '';
          if (preferences.program2Category === 'kararsiz') preferences.program2Category = '';
          if (preferences.program1 === 'Bölüm konusunda kesin kararlı değilim') preferences.program1 = '';
          if (preferences.program2 === 'Bölüm konusunda kesin kararlı değilim') preferences.program2 = '';
      }
      if (!preferences.departmentDecisionStatus && preferences.isUndecidedAboutDepartment) {
          preferences.departmentDecisionStatus = 'undecided';
      }

      setEditForm({
          ...(student.analysis || {}),
          language: student.analysis?.language || {},
          academic: student.analysis?.academic || { exams: {} },
          social: student.analysis?.social || {},
          preferences,
          languageProgramPreference: student.analysis?.languageProgramPreference || {},
          highSchoolProgramPreference: student.analysis?.highSchoolProgramPreference || {},
          budget: student.analysis?.budget || { ranges: student.analysis?.budget?.range ? [student.analysis.budget.range] : [] },
          citizenship: {
              hasGreenPassport: student.hasGreenPassport,
              hasForeignCitizenship: student.hasForeignCitizenship,
              foreignCitizenshipNote: student.foreignCitizenshipNote,
              ...student.analysis?.citizenship
          },
          documents: student.analysis?.documents
      });
      setEditAcademicInfo({
          schoolName: student.schoolName || '',
          currentGrade: student.currentGrade || '',
          educationStatus: student.educationStatus || ''
      });
      setEditContactInfo({
          firstName: student.firstName || '',
          lastName: student.lastName || '',
          phone: student.phone || '',
          email: student.email || '',
          dob: student.dob || '',
          parentName: student.parentInfo?.fullName || '',
          parentRelationship: student.parentInfo?.relationship || '',
          parentPhone: student.parentInfo?.phone || '',
          parentEmail: student.parentInfo?.email || '',
          parent2Name: student.parent2Info?.fullName || '',
          parent2Relationship: student.parent2Info?.relationship || '',
          parent2Phone: student.parent2Info?.phone || '',
          parent2Email: student.parent2Info?.email || ''
      });
      setIsEditModalOpen(true);
      setInterviewHasPendingDraft(false);
  };

  useEffect(() => {
      if (!openDetailedAnalysisOnMount) return;
      openEditModal();
      onDetailedAnalysisOpened?.();
  }, [openDetailedAnalysisOnMount]);

  const updateEditField = (section: keyof AnalysisReport, field: string, value: any) => {
    setEditForm(prev => ({
        ...prev,
        [section]: {
            ...(prev as any)[section],
            [field]: value
        }
    }));
  };

  const handleInterviewApply = (target: string, value: string | boolean | string[]) => {
      const [root, section, field] = target.split('.');
      if (root === 'contact' && section) {
          setEditContactInfo(previous => ({ ...previous, [section]: valueAsString(value) }));
          return;
      }
      if (root === 'school' && section) {
          setEditAcademicInfo(previous => ({ ...previous, [section]: valueAsString(value) }));
          return;
      }
      if (root !== 'analysis' || !section || !field) return;
      setEditForm(previous => ({
          ...previous,
          [section]: {
              ...((previous as any)[section] || {}),
              [field]: value,
          },
      }));
  };

  const handleInterviewAdvice = (questionId: string, advice?: InterviewAdvice) => {
      setEditForm(previous => {
          const interviewAdvice = { ...(previous.interviewAdvice || {}) };
          if (advice) interviewAdvice[questionId] = advice;
          else delete interviewAdvice[questionId];
          return {
              ...previous,
              interviewAdvice: Object.keys(interviewAdvice).length ? interviewAdvice : undefined,
          };
      });
  };

  const handleInterviewNote = (questionId: string, note?: InterviewNote) => {
      setEditForm(previous => {
          const interviewNotes = { ...(previous.interviewNotes || {}) };
          if (note) interviewNotes[questionId] = note;
          else delete interviewNotes[questionId];
          return { ...previous, interviewNotes: Object.keys(interviewNotes).length ? interviewNotes : undefined };
      });
  };

  const valueAsString = (value: string | boolean | string[]) => Array.isArray(value)
      ? value.join(', ')
      : typeof value === 'boolean' ? (value ? 'true' : 'false') : value;

  const switchEditTab = (tab: string) => {
      if (interviewHasPendingDraft
          && !window.confirm('Bu bölümde forma aktarılmamış bir görüşme transkripti var. Yine de devam edilsin mi?')) return;
      setActiveEditTab(tab);
      setInterviewHasPendingDraft(false);
  };

  const closeEditModal = () => {
      if (interviewHasPendingDraft && !window.confirm('Forma aktarılmamış bir görüşme transkripti var. Pencere kapatılsın mı?')) return;
      setIsEditModalOpen(false);
      setInterviewHasPendingDraft(false);
  };

  const updateEditPassportType = (passportType: 'bordo' | 'green' | 'black' | 'nonTurkish') => {
    setEditForm(prev => ({
        ...prev,
        citizenship: {
            ...prev.citizenship,
            isTurkishCitizen: passportType !== 'nonTurkish',
            hasGreenPassport: passportType === 'green',
            hasBlackPassport: passportType === 'black',
        },
    }));
  };

  const updateLanguageExamStatus = (hasTakenExam: boolean) => {
    setEditForm(prev => ({
      ...prev,
      language: {
        ...prev.language,
        hasTakenExam,
        estimatedLevel: hasTakenExam ? undefined : prev.language.estimatedLevel,
        examType: hasTakenExam ? prev.language.examType : undefined,
        examScore: hasTakenExam ? prev.language.examScore : undefined,
        examOtherNote: hasTakenExam ? prev.language.examOtherNote : undefined,
        pastExamDate: hasTakenExam ? prev.language.pastExamDate : undefined,
        examType2: hasTakenExam ? prev.language.examType2 : undefined,
        examScore2: hasTakenExam ? prev.language.examScore2 : undefined,
        examOtherNote2: hasTakenExam ? prev.language.examOtherNote2 : undefined,
        pastExamDate2: hasTakenExam ? prev.language.pastExamDate2 : undefined,
        examType3: hasTakenExam ? prev.language.examType3 : undefined,
        examScore3: hasTakenExam ? prev.language.examScore3 : undefined,
        examOtherNote3: hasTakenExam ? prev.language.examOtherNote3 : undefined,
        pastExamDate3: hasTakenExam ? prev.language.pastExamDate3 : undefined,
      }
    }));
  };

  const updateExamPreparationStatus = (isPreparingForExam: boolean) => {
    setEditForm(prev => ({
      ...prev,
      language: {
        ...prev.language,
        isPreparingForExam,
        targetExam: undefined,
        examDate: undefined,
        recommendedLatestExamMonth: undefined,
        hasRegisteredForExam: undefined,
        examRegistrationDate: undefined,
        preparationNotes: undefined,
        wantsTutoring: undefined,
      }
    }));
  };

  const updateTargetExam = (targetExam: string) => {
    setEditForm(prev => ({
      ...prev,
      language: {
        ...prev.language,
        targetExam,
        preparationNotes: targetExam === 'IELTS UKVI'
          ? IELTS_UKVI_PREPARATION_NOTE
          : prev.language.preparationNotes,
      }
    }));
  };

  const toggleExamRegistration = () => {
    setEditForm(prev => {
      const hasRegisteredForExam = !prev.language.hasRegisteredForExam;
      return {
        ...prev,
        language: {
          ...prev.language,
          hasRegisteredForExam,
          examRegistrationDate: hasRegisteredForExam ? prev.language.examRegistrationDate : undefined,
        }
      };
    });
  };

  const updateNestedExam = (key: string, field: string, value: any) => {
    setEditForm(prev => {
      const currentExams = prev.academic.exams || {};
      return {
        ...prev,
        academic: {
          ...prev.academic,
          exams: {
            ...currentExams,
            [key]: {
              ...currentExams[key],
              [field]: value
            }
          }
        }
      };
    });
  };

  const handleGpaChange = (value: string) => {
    setGpaError('');
    updateEditField('academic', 'gpa', value);

    if (!value) return;

    const num = parseFloat(value);
    if (gpaScale === '100') {
        if (num < 0 || num > 100) {
            setGpaError('0 - 100 arasında geçerli bir değer giriniz.');
        }
    } else {
        if (num < 0 || num > 4.0) {
            setGpaError('0 - 4.00 arasında geçerli bir değer giriniz.');
        }
    }
  };


  const handleSaveAnalysis = async () => {
      if (interviewHasPendingDraft) {
          alert('Bu bölümde forma aktarılmamış bir görüşme transkripti var. Önce cevabı alana işleyin veya temizleyin.');
          return;
      }
      const staleAdviceIds = Object.values(editForm.interviewAdvice || {}).filter(advice => {
          if (!advice.target) return true;
          const [root, section, field] = advice.target.split('.');
          const source = root === 'contact'
              ? (editContactInfo as any)[section]
              : root === 'school'
                  ? (editAcademicInfo as any)[section]
                  : (editForm as any)[section]?.[field];
          const currentAnswer = Array.isArray(source) ? source.join(', ') : typeof source === 'boolean' ? (source ? 'Evet' : 'Hayır') : String(source ?? '');
          return currentAnswer.trim() !== advice.answer.trim();
      }).map(advice => advice.questionId);
      if (staleAdviceIds.length > 0) {
          setEditForm(previous => {
              const interviewAdvice = { ...(previous.interviewAdvice || {}) };
              staleAdviceIds.forEach(id => delete interviewAdvice[id]);
              return { ...previous, interviewAdvice: Object.keys(interviewAdvice).length ? interviewAdvice : undefined };
          });
          alert('Kaynak yanıtı değişen öğrenci tavsiyelerinin rapor onayı kaldırıldı. İlgili bölümdeki görüşme metnini yeniden kontrol edin.');
          return;
      }
      if (gpaError) {
          alert("Lütfen hatalı alanları düzeltiniz.");
          return;
      }

      if (!editContactInfo.firstName.trim() || !editContactInfo.lastName.trim()) {
          alert("Öğrenci adı ve soyadı boş olamaz.");
          return;
      }

      const updatedData: Partial<Student> = {
          firstName: editContactInfo.firstName.trim(),
          lastName: editContactInfo.lastName.trim(),
          schoolName: editAcademicInfo.schoolName,
          currentGrade: editAcademicInfo.currentGrade,
          educationStatus: editAcademicInfo.educationStatus as any,
          phone: editContactInfo.phone,
          email: editContactInfo.email,
          dob: editContactInfo.dob || undefined,
          hasGreenPassport: editForm.citizenship?.hasGreenPassport,
          hasForeignCitizenship: editForm.citizenship?.hasForeignCitizenship,
          foreignCitizenshipNote: editForm.citizenship?.foreignCitizenshipNote,
          parentInfo: {
              ...student.parentInfo,
              fullName: editContactInfo.parentName,
              relationship: editContactInfo.parentRelationship,
              phone: editContactInfo.parentPhone,
              email: editContactInfo.parentEmail,
          },
          parent2Info: {
              ...student.parent2Info,
              fullName: editContactInfo.parent2Name,
              relationship: editContactInfo.parent2Relationship,
              phone: editContactInfo.parent2Phone,
              email: editContactInfo.parent2Email,
          },
          analysis: editForm
      };

      try {
          await studentService.update(student.id, updatedData);
          setStudent(prev => ({ ...prev, ...updatedData }));
          setIsEditModalOpen(false);
      } catch (error) {
          console.error("Failed to save analysis", error);
          alert("Failed to save changes.");
      }
  };

  // --- Render Functions for Edit Modal ---
  const renderEditLanguage = () => (
    <div className="space-y-6 animate-fade-in">
        {/* Exam Taken? */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Sınav Durumu</h4>
            <div className="space-y-4">
                <div>
                    <label className="block text-sm text-slate-600 mb-2">Dil seviyeni belirleyecek bir sınava girdin mi?</label>
                    <div className="flex gap-4">
                        <button
                            onClick={() => updateLanguageExamStatus(true)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${editForm.language.hasTakenExam === true ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                        >
                            Evet, Girdim
                        </button>
                        <button 
                            onClick={() => updateLanguageExamStatus(false)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${editForm.language.hasTakenExam === false ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                        >
                            Hayır, Girmedim
                        </button>
                                 </div>
                                 </div>

                {editForm.language.hasTakenExam && (
                    <LanguageExamFields
                        language={editForm.language}
                        onChange={(field, value) => updateEditField('language', field, value)}
                    />
                )}

                {editForm.language.hasTakenExam === false && (
                     <div>
                        <label className="block text-sm text-slate-600 mb-1">Tahmini İngilizce Seviyen Nedir?</label>
                        <select 
                            value={editForm.language.estimatedLevel || ''}
                            onChange={(e) => updateEditField('language', 'estimatedLevel', e.target.value)}
                            className={`w-full px-3 py-2.5 rounded-lg border font-bold focus:outline-none focus:ring-2 transition-all shadow-sm ${getLanguageLevelColor(editForm.language.estimatedLevel)}`}
                        >
                            <option value="">Seçiniz</option>
                            <option value="A1">A1 - Başlangıç</option>
                            <option value="A2">A2 - Temel</option>
                            <option value="B1">B1 - Orta</option>
                            <option value="B2">B2 - İyi</option>
                            <option value="C1">C1 - İleri</option>
                            <option value="C2">C2 - Yetkin</option>
                            <option value="Bilinmiyor">Seviyemi Bilmiyorum</option>
                        </select>

                    </div>
                )}
                
                {/* Other Languages Entry */}
                <div className="mt-6 p-4 bg-slate-50/50 rounded-xl border border-slate-200/60 shadow-inner overflow-hidden">
                    <div className="flex items-center justify-between mb-3 px-1">
                        <label className="text-sm font-bold text-slate-700 flex items-center gap-2">
                            <span className="p-1.5 bg-indigo-100 text-indigo-600 rounded-lg"><Globe className="w-3.5 h-3.5" /></span>
                            Bildiğin Farklı Diller
                        </label>
                        <button 
                            type="button"
                            onClick={() => {
                                const current = editForm.language.otherLanguages || [];
                                updateEditField('language', 'otherLanguages', [...current, { language: '', level: '' }]);
                            }}
                            className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-700 flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 rounded-lg transition-all hover:bg-indigo-100 active:scale-95"
                        >
                            <Plus className="w-3 h-3" /> Dil Ekle
                        </button>
                    </div>
                    <div className="space-y-2.5">
                        {(editForm.language.otherLanguages || []).map((item, idx) => (
                            <div key={idx} className="flex gap-2 items-center bg-white p-2 rounded-xl border border-slate-200 shadow-sm animate-in slide-in-from-top-2 duration-300">
                                <select 
                                    value={item.language}
                                    onChange={(e) => {
                                        const list = [...(editForm.language.otherLanguages || [])];
                                        list[idx] = { ...list[idx], language: e.target.value };
                                        updateEditField('language', 'otherLanguages', list);
                                    }}
                                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all font-medium text-slate-700 bg-slate-50/50"
                                >
                                    <option value="">Dil Seçiniz</option>
                                    <option value="Almanca">Almanca</option>
                                    <option value="Fransızca">Fransızca</option>
                                    <option value="İtalyanca">İtalyanca</option>
                                    <option value="İspanyolca">İspanyolca</option>
                                    <option value="Diğer">Diğer</option>
                                </select>
                                <select 
                                    value={item.level}
                                    onChange={(e) => {
                                        const list = [...(editForm.language.otherLanguages || [])];
                                        list[idx] = { ...list[idx], level: e.target.value };
                                        updateEditField('language', 'otherLanguages', list);
                                    }}
                                    className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 text-[10px] focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all font-bold text-indigo-600 bg-indigo-50/10"
                                >
                                    <option value="">Seviye</option>
                                    <option value="A1">A1</option>
                                    <option value="A2">A2</option>
                                    <option value="B1">B1</option>
                                    <option value="B2">B2</option>
                                    <option value="C1">C1</option>
                                    <option value="C2">C2</option>
                                </select>
                                <button 
                                    type="button"
                                    onClick={() => {
                                        const list = (editForm.language.otherLanguages || []).filter((_, i) => i !== idx);
                                        updateEditField('language', 'otherLanguages', list);
                                    }}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                        {(!editForm.language.otherLanguages || editForm.language.otherLanguages.length === 0) && (
                            <div className="flex flex-col items-center justify-center py-4 px-4 bg-slate-50/30 rounded-xl border border-dashed border-slate-200">
                                <p className="text-[10px] font-medium text-slate-400 italic">Farklı bir dil biliyorsan ekleyebilirsin.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>

        {/* Preparation */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <h4 className="text-sm font-semibold text-slate-700 mb-3">Sınav Hazırlığı</h4>
             <div className="space-y-4">
                 <div>
                    <label className="block text-sm text-slate-600 mb-2">
                        {editForm.language.hasTakenExam ? "Tekrar Sınava girecek misin?" : "Hazırlandığın bir dil sınavı var mı?"}
                    </label>
                    <div className="flex gap-4">
                         <button 
                            onClick={() => updateExamPreparationStatus(true)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${editForm.language.isPreparingForExam === true ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                        >
                            Evet
                        </button>
                        <button 
                            onClick={() => updateExamPreparationStatus(false)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${editForm.language.isPreparingForExam === false ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-300 hover:border-indigo-400'}`}
                        >
                            Hayır
                        </button>
                    </div>
                 </div>

                 {editForm.language.isPreparingForExam && (
                     <div className="grid grid-cols-2 gap-4">
                         <div>
                            <label className="block text-sm text-slate-600 mb-1">Hedeflenen Sınav</label>
                             <select 
                                 value={editForm.language.targetExam || ''}
                                 onChange={(e) => updateTargetExam(e.target.value)}
                                 className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                             >
                                 <option value="">Seçiniz</option>
                                 <option value="IELTS">IELTS</option>
                                 <option value="IELTS UKVI">IELTS UKVI</option>
                                 <option value="TOEFL">TOEFL</option>
                                 <option value="Diğer">Diğer</option>
                             </select>
                          </div>
                          <div>
                             <label className="block text-sm text-slate-600 mb-1">Tavsiye Edilen En Geç Sınav Tarihi</label>
                             <select
                                 value={editForm.language.recommendedLatestExamMonth || ''}
                                 onChange={(e) => updateEditField('language', 'recommendedLatestExamMonth', e.target.value)}
                                 className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                             >
                                 <option value="">Ay seçiniz</option>
                                 {TURKISH_MONTHS.map(month => <option key={month} value={month}>{month}</option>)}
                             </select>
                          </div>
                          <div className="col-span-2">
                            <label className="block text-sm text-slate-600 mb-1">Hazırlık Notları</label>
                            <textarea 
                                value={editForm.language.preparationNotes || ''}
                                onChange={(e) => updateEditField('language', 'preparationNotes', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm min-h-[80px]"
                                placeholder="Hazırlık süreci ile ilgili notlar..."
                            />
                         </div>

                     </div>
                 )}
             </div>
        </div>

        {/* Tutoring & Support */}
        {!(editForm.language.hasTakenExam === true && editForm.language.isPreparingForExam === false) && (
            <div className="bg-violet-50 p-6 rounded-xl border border-violet-200 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-violet-100 rounded-bl-full opacity-50 -mr-8 -mt-8"></div>
                <div className="relative z-10 flex items-start gap-4">
                    <div className="p-3 bg-white rounded-xl shadow-sm text-violet-600 mt-1">
                        <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                        <label className="block text-base font-semibold text-violet-900 mb-3 leading-tight">
                            Deneme Sınavına Katılmak ve Özel Ders hakkında bilgi almak ister misin?
                        </label>
                        <div className="flex gap-3">
                            <button 
                                onClick={() => updateEditField('language', 'wantsTutoring', true)}
                                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                                    editForm.language.wantsTutoring === true 
                                    ? 'bg-violet-600 text-white shadow-md shadow-violet-200 scale-105' 
                                    : 'bg-white text-violet-700 border border-violet-200 hover:bg-violet-100'
                                }`}
                            >
                                Evet, İstiyorum
                            </button>
                            <button 
                                onClick={() => updateEditField('language', 'wantsTutoring', false)}
                                className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${
                                    editForm.language.wantsTutoring === false 
                                    ? 'bg-slate-600 text-white' 
                                    : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                Hayır
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        )}

        {/* Language Notes */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-slate-400" />
                Dil Yeterliliği Notları
             </label>
             <textarea 
                value={editForm.language.languageNotes || ''}
                onChange={(e) => updateEditField('language', 'languageNotes', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm min-h-[100px] resize-y"
                placeholder="Bu öğrencinin dil durumu ile ilgili ek notlar..."
             />
        </div>
    </div>
  );

  const renderEditAcademic = () => {
    const getGradeOptions = () => {
        switch(editAcademicInfo.educationStatus) {
          case 'Primary':
              return ['1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', '5. Sınıf', '6. Sınıf', '7. Sınıf', '8. Sınıf'];
          case 'High School':
              return ['Hazırlık', '9. Sınıf', '10. Sınıf', '11. Sınıf', '12. Sınıf', 'Mezun'];
          case 'University':
              return ['Hazırlık', '1. Sınıf', '2. Sınıf', '3. Sınıf', '4. Sınıf', 'Uzatmalı', 'Mezun'];
          case 'Master':
               return ['Ders Dönemi', 'Tez Dönemi', 'Mezun'];
          case 'Graduate':
               return ['Mezun'];
          default:
               return [];
        }
      };

      // Helper to toggle exam selection
      const toggleExam = (key: string) => {
        const currentExams = editForm.academic.exams || {};
        const isSelected = currentExams[key]?.selected;
        updateNestedExam(key, 'selected', !isSelected);
      };

    return (
    <div className="space-y-6 animate-fade-in">
         {/* School Info */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Okul Bilgileri</h4>
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Mevcut Eğitimi</label>
                         <select
                            value={editAcademicInfo.educationStatus}
                            onChange={(e) => setEditAcademicInfo(prev => ({ 
                                ...prev, 
                                educationStatus: e.target.value, 
                                currentGrade: '' 
                            }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                        >
                            <option value="">Seçiniz</option>
                            <option value="Primary">İlköğretim</option>
                            <option value="High School">Lise</option>
                            <option value="University">Üniversite</option>
                            <option value="Master">Yüksek Lisans</option>
                            <option value="Graduate">Mezun</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Sınıfı</label>
                         <select 
                            value={editAcademicInfo.currentGrade}
                            onChange={(e) => setEditAcademicInfo(prev => ({ ...prev, currentGrade: e.target.value }))}
                            disabled={!editAcademicInfo.educationStatus}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm disabled:bg-slate-50 disabled:text-slate-400"
                        >
                            <option value="">Seçiniz</option>
                            {getGradeOptions().map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {editAcademicInfo.currentGrade && (editAcademicInfo.educationStatus === 'High School' ? (
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Okul Adı</label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="min-w-0 flex-1">
                                <input
                                    list="student-detail-turkey-high-school-options"
                                    type="text"
                                    value={editAcademicInfo.schoolName}
                                    onChange={(e) => setEditAcademicInfo(prev => ({ ...prev, schoolName: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                                    placeholder="Türkiye Liseleri içinde ara..."
                                />
                                <datalist id="student-detail-turkey-high-school-options">
                                    {turkeyHighSchools.map(school => (
                                        <option key={school.id} value={school.name} />
                                    ))}
                                </datalist>
                            </div>
                            <button
                                type="button"
                                onClick={handleAddTurkeyHighSchoolFromAcademicForm}
                                disabled={!editAcademicInfo.schoolName.trim() || isTurkeyHighSchoolSelected(editAcademicInfo.schoolName)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Listede Yok
                            </button>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">Okul listede yoksa adını yazıp “Listede Yok” butonuyla Türkiye Liseleri listesine ekleyebilirsiniz.</p>
                    </div>
                ) : (editAcademicInfo.educationStatus === 'University' || editAcademicInfo.educationStatus === 'Master') ? (
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Okul Adı</label>
                        <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="min-w-0 flex-1">
                                <input
                                    list="student-detail-turkey-university-options"
                                    type="text"
                                    value={editAcademicInfo.schoolName}
                                    onChange={(e) => setEditAcademicInfo(prev => ({ ...prev, schoolName: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                                    placeholder="Türkiye Üniversiteleri içinde ara..."
                                />
                                <datalist id="student-detail-turkey-university-options">
                                    {turkeyUniversities.map(university => (
                                        <option key={university.id} value={university.name} />
                                    ))}
                                </datalist>
                            </div>
                            <button
                                type="button"
                                onClick={handleAddTurkeyUniversityFromAcademicForm}
                                disabled={!editAcademicInfo.schoolName.trim() || isTurkeyUniversitySelected(editAcademicInfo.schoolName)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                Listede Yok
                            </button>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400">Okul listede yoksa adını yazıp “Listede Yok” butonuyla Türkiye Üniversiteleri listesine ekleyebilirsiniz.</p>
                    </div>
                ) : (
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Okul Adı</label>
                        <input 
                            type="text"
                            value={editAcademicInfo.schoolName}
                            onChange={(e) => setEditAcademicInfo(prev => ({ ...prev, schoolName: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                            placeholder="Örn: Robert Koleji"
                        />
                    </div>
                ))}

                {/* Dynamic Field/Department Input */}
                {shouldShowHighSchoolField(editAcademicInfo.educationStatus, editAcademicInfo.currentGrade) && (
                     <div>
                        <label className="block text-sm text-slate-600 mb-1">Bölümü (Alan)</label>
                        <select 
                            value={editForm.academic.educationField || ''}
                            onChange={(e) => updateEditField('academic', 'educationField', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                        >
                            <option value="">Seçiniz</option>
                            <option value="Sayısal">Sayısal</option>
                            <option value="Eşit Ağırlıklı">Eşit Ağırlıklı</option>
                            <option value="Dil">Dil</option>
                            <option value="IB">IB</option>
                            <option value="Yurtdışı Eğitim Sınıfı">Yurtdışı Eğitim Sınıfı</option>
                        </select>
                    </div>
                )}

                {(editAcademicInfo.educationStatus === 'University' || editAcademicInfo.educationStatus === 'Master' || editAcademicInfo.educationStatus === 'Graduate') && (
                    <div>
                        <label className="block text-sm text-slate-600 mb-1">Bölümü / Programı</label>
                         <input 
                            type="text"
                            value={editForm.academic.educationField || ''}
                            onChange={(e) => updateEditField('academic', 'educationField', e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                            placeholder="Örn: Bilgisayar Mühendisliği"
                        />
                    </div>
                )}
            </div>
        </div>

        {/* Academic Success */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Akademik Başarı</h4>
            
            <div className="flex gap-6 mb-4">
                <label className="flex items-center gap-2 cursor-pointer group">
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${gpaScale === '100' ? 'border-indigo-600' : 'border-slate-300 group-hover:border-indigo-400'}`}>
                        {gpaScale === '100' && <div className="w-2 h-2 bg-indigo-600 rounded-full" />}
                    </div>
                    <input 
                        type="radio" 
                        name="gpaScale" 
                        value="100" 
                        checked={gpaScale === '100'} 
                        onChange={() => { setGpaScale('100'); setGpaError(''); }}
                        className="hidden"
                    />
                    <span className={`text-sm ${gpaScale === '100' ? 'text-indigo-700 font-medium' : 'text-slate-600'}`}>100'lük Sistem</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer group">
                     <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${gpaScale === '4.0' ? 'border-indigo-600' : 'border-slate-300 group-hover:border-indigo-400'}`}>
                        {gpaScale === '4.0' && <div className="w-2 h-2 bg-indigo-600 rounded-full" />}
                    </div>
                    <input 
                        type="radio" 
                        name="gpaScale" 
                        value="4.0" 
                        checked={gpaScale === '4.0'} 
                        onChange={() => { setGpaScale('4.0'); setGpaError(''); }}
                        className="hidden"
                    />
                    <span className={`text-sm ${gpaScale === '4.0' ? 'text-indigo-700 font-medium' : 'text-slate-600'}`}>4.0'lık Sistem</span>
                </label>
            </div>

            <div>
                <label className="block text-sm text-slate-600 mb-1">Mevcut Not Ortalaması</label>
                <div className="relative">
                    <input 
                        type="number"
                        step={gpaScale === '4.0' ? "0.01" : "1"}
                        value={editForm.academic.gpa || ''}
                        onChange={(e) => handleGpaChange(e.target.value)}
                        className={`w-full px-3 py-2 rounded-lg border ${gpaError ? 'border-red-300 focus:ring-red-200' : 'border-slate-300 focus:ring-indigo-500/20'} focus:outline-none focus:ring-2 text-sm`}
                        placeholder={gpaScale === '100' ? "Örn: 85" : "Örn: 3.50"}
                    />
                    <span className="absolute right-3 top-2 text-xs text-slate-400 bg-white px-1">
                        {gpaScale === '100' ? '100 üzerinden' : '4.00 üzerinden'}
                    </span>
                </div>
                {gpaError && (
                    <div className="flex items-center gap-1 mt-1.5 text-red-500">
                        <AlertCircle className="w-3 h-3" />
                        <span className="text-xs font-medium">{gpaError}</span>
                    </div>
                )}
            </div>
        </div>

        {/* Exam Selections */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <h4 className="text-sm font-semibold text-slate-700 mb-1">Girdiğin veya gireceğin sınavları ekle</h4>
             <p className="text-xs text-slate-400 mb-3">Örn: SAT, AP</p>
             <div className="grid grid-cols-2 gap-3 mb-4">
                {['SAT', 'AP', 'IB', 'Diğer'].map(exam => {
                    const exams = editForm.academic.exams as Record<string, ExamDetails> | undefined;
                    const isSelected = exams?.[exam]?.selected;
                    return (
                        <button
                            key={exam}
                            onClick={() => toggleExam(exam)}
                            className={`py-2 px-3 rounded-lg text-sm font-medium border transition-all ${
                                isSelected 
                                ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm' 
                                : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                            }`}
                        >
                            {isSelected && <CheckCircle className="inline w-3 h-3 mr-1" />}
                            {exam}
                        </button>
                    )
                })}
             </div>

             {/* Exam Details Inputs */}
             <div className="space-y-4">
                {Object.entries(editForm.academic.exams as Record<string, ExamDetails>).map(([key, details]) => {
                    if (!details.selected) return null;
                    return (
                        <div key={key} className="bg-slate-50 p-4 rounded-lg border border-slate-200 animate-fade-in">
                            <div className="flex justify-between items-center mb-2">
                                <h5 className="font-bold text-sm text-slate-700">{key} Detayları</h5>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                {key !== 'AP' && key !== 'IB' && (
                                    <div>
                                        <label className="block text-xs text-slate-500 mb-1">Durum</label>
                                        <select 
                                            value={details.status || ''}
                                            onChange={(e) => updateNestedExam(key, 'status', e.target.value)}
                                            className="w-full px-2 py-1.5 text-sm rounded border border-slate-300"
                                        >
                                            <option value="">Seçiniz</option>
                                            <option value="Taken">Girdim</option>
                                            <option value="Preparing">Hazırlanıyorum</option>
                                        </select>
                                    </div>
                                )}
                                {key !== 'AP' && key !== 'IB' && details.status === 'Taken' && (
                                    <div>
                                        <label className="block text-xs text-slate-500 mb-1">Skor</label>
                                        <input 
                                            type="text" 
                                            value={details.score || ''}
                                            onChange={(e) => updateNestedExam(key, 'score', e.target.value)}
                                            className="w-full px-2 py-1.5 text-sm rounded border border-slate-300" 
                                        />
                                    </div>
                                )}
                                {key !== 'AP' && key !== 'IB' && (
                                    <div>
                                        <label className="block text-xs text-slate-500 mb-1">Tarih</label>
                                        <input 
                                            type="date" 
                                            value={details.date || ''}
                                            onChange={(e) => updateNestedExam(key, 'date', e.target.value)}
                                            className="w-full px-2 py-1.5 text-sm rounded border border-slate-300" 
                                        />
                                    </div>
                                )}

                                {key === 'AP' && (
                                    <div className="col-span-2 space-y-3 mt-2 border-t pt-3 border-slate-200">
                                        <label className="block text-xs font-semibold text-slate-700">Dersler ve Durumları</label>
                                        {(details.apSubjects?.length ? details.apSubjects : (details.subject ? [{ subject: details.subject, status: details.status || '', grade: '' }] : [{ subject: '', status: '', grade: '' }])).map((apSub, idx, arr) => (
                                            <div key={idx} className="flex gap-2 items-start">
                                                <div className="flex-1">
                                                    <select 
                                                        value={apSub.subject}
                                                        onChange={(e) => {
                                                            const newSubjects = [...arr];
                                                            newSubjects[idx] = { ...newSubjects[idx], subject: e.target.value };
                                                            updateNestedExam(key, 'apSubjects', newSubjects);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300" 
                                                    >
                                                        <option value="">Select AP Course</option>
                                                        <optgroup label="Mathematics">
                                                            <option value="AP Precalculus">Precalculus</option>
                                                            <option value="AP Calculus AB">Calculus AB</option>
                                                            <option value="AP Calculus BC">Calculus BC</option>
                                                            <option value="AP Statistics">Statistics</option>
                                                        </optgroup>
                                                        <optgroup label="Sciences">
                                                            <option value="AP Biology">Biology</option>
                                                            <option value="AP Chemistry">Chemistry</option>
                                                            <option value="AP Environmental Science">Environmental Science</option>
                                                            <option value="AP Physics 1">Physics 1</option>
                                                            <option value="AP Physics 2">Physics 2</option>
                                                            <option value="AP Physics C: Mechanics">Physics C: Mechanics</option>
                                                            <option value="AP Physics C: Electricity & Magnetism">Physics C: Electricity & Magnetism</option>
                                                        </optgroup>
                                                        <optgroup label="Computer Science">
                                                            <option value="AP Computer Science A">Computer Science A</option>
                                                            <option value="AP Computer Science Principles">Computer Science Principles</option>
                                                        </optgroup>
                                                        <optgroup label="Social Sciences">
                                                            <option value="AP Macroeconomics">Macroeconomics</option>
                                                            <option value="AP Microeconomics">Microeconomics</option>
                                                            <option value="AP Psychology">Psychology</option>
                                                            <option value="AP Human Geography">Human Geography</option>
                                                            <option value="AP Comparative Government">Comparative Government & Politics</option>
                                                            <option value="AP US Government">US Government & Politics</option>
                                                        </optgroup>
                                                        <optgroup label="English">
                                                            <option value="AP English Language">English Language & Composition</option>
                                                            <option value="AP English Literature">English Literature & Composition</option>
                                                        </optgroup>
                                                        <optgroup label="History & Humanities">
                                                            <option value="AP World History: Modern">World History: Modern</option>
                                                            <option value="AP European History">European History</option>
                                                            <option value="AP US History">US History</option>
                                                            <option value="AP Art History">Art History</option>
                                                        </optgroup>
                                                        <optgroup label="Arts">
                                                            <option value="AP Music Theory">Music Theory</option>
                                                            <option value="AP 2-D Art and Design">2-D Art and Design</option>
                                                            <option value="AP 3-D Art and Design">3-D Art and Design</option>
                                                            <option value="AP Drawing">Drawing</option>
                                                        </optgroup>
                                                        <optgroup label="Capstone">
                                                            <option value="AP Research">Research</option>
                                                            <option value="AP Seminar">Seminar</option>
                                                        </optgroup>
                                                    </select>
                                                </div>
                                                <div className="w-1/4">
                                                    <select 
                                                        value={apSub.grade || ''}
                                                        onChange={(e) => {
                                                            const newSubjects = [...arr];
                                                            newSubjects[idx] = { ...newSubjects[idx], grade: e.target.value };
                                                            updateNestedExam(key, 'apSubjects', newSubjects);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300"
                                                    >
                                                        <option value="">Sınıf</option>
                                                        <option value="9. Sınıf">9. Sınıf</option>
                                                        <option value="10. Sınıf">10. Sınıf</option>
                                                        <option value="11. Sınıf">11. Sınıf</option>
                                                        <option value="12. Sınıf">12. Sınıf</option>
                                                        <option value="Mezun">Mezun</option>
                                                    </select>
                                                </div>
                                                <div className="w-1/4">
                                                    <select 
                                                        value={apSub.status}
                                                        onChange={(e) => {
                                                            const newSubjects = [...arr];
                                                            newSubjects[idx] = { ...newSubjects[idx], status: e.target.value };
                                                            updateNestedExam(key, 'apSubjects', newSubjects);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300" 
                                                    >
                                                        <option value="">Durum</option>
                                                        <option value="Hazırlanıyor">Hazırlanıyor</option>
                                                        <option value="1">1</option>
                                                        <option value="2">2</option>
                                                        <option value="3">3</option>
                                                        <option value="4">4</option>
                                                        <option value="5">5</option>
                                                    </select>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const newSubjects = arr.filter((_, i) => i !== idx);
                                                        updateNestedExam(key, 'apSubjects', newSubjects);
                                                    }}
                                                    className="p-1.5 text-red-500 hover:bg-red-50 rounded mt-0.5 transition-colors"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const currentSubjects = details.apSubjects?.length ? details.apSubjects : (details.subject ? [{ subject: details.subject, status: details.status || '', grade: '' }] : [{ subject: '', status: '', grade: '' }]);
                                                updateNestedExam(key, 'apSubjects', [...currentSubjects, { subject: '', status: '', grade: '' }]);
                                            }}
                                            className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-md transition-colors"
                                        >
                                            <Plus className="w-3.5 h-3.5" /> Ek Ders Ekle
                                        </button>
                                    </div>
                                )}
                                {key === 'IB' && (
                                    <div className="col-span-2 space-y-3 mt-1 border-t pt-3 border-slate-200">
                                        <label className="block text-xs font-semibold text-slate-700">Subjects, Level and Status</label>
                                        {(details.ibSubjects?.length ? details.ibSubjects : [{ subject: '', level: '', status: '' }]).map((ibSub, idx, arr) => (
                                            <div key={idx} className="flex gap-2 items-start">
                                                <div className="flex-1 min-w-0">
                                                    <select 
                                                        value={ibSub.subject}
                                                        onChange={(e) => {
                                                            const n = [...arr]; n[idx] = { ...n[idx], subject: e.target.value };
                                                            updateNestedExam(key, 'ibSubjects', n);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300"
                                                    >
                                                        <option value="">Select IB Course</option>
                                                        <optgroup label="Language A">
                                                            <option value="IB Language A: Language and Literature">Language A: Language and Literature</option>
                                                            <option value="IB Language A: Literature">Language A: Literature</option>
                                                        </optgroup>
                                                        <optgroup label="Language Acquisition">
                                                            <option value="IB Language B (English)">Language B (English)</option>
                                                            <option value="IB Language B (French)">Language B (French)</option>
                                                            <option value="IB Language B (Spanish)">Language B (Spanish)</option>
                                                            <option value="IB Language B (German)">Language B (German)</option>
                                                            <option value="IB Language B (Mandarin)">Language B (Mandarin)</option>
                                                            <option value="IB Language B (Arabic)">Language B (Arabic)</option>
                                                            <option value="IB Language B (Turkish)">Language B (Turkish)</option>
                                                            <option value="IB Language Ab Initio (French)">Ab Initio (French)</option>
                                                            <option value="IB Language Ab Initio (Spanish)">Ab Initio (Spanish)</option>
                                                            <option value="IB Language Ab Initio (German)">Ab Initio (German)</option>
                                                        </optgroup>
                                                        <optgroup label="Individuals and Societies">
                                                            <option value="IB Business Management">Business Management</option>
                                                            <option value="IB Economics">Economics</option>
                                                            <option value="IB Geography">Geography</option>
                                                            <option value="IB Global Politics">Global Politics</option>
                                                            <option value="IB History">History</option>
                                                            <option value="IB ITGS">Information Technology in a Global Society</option>
                                                            <option value="IB Philosophy">Philosophy</option>
                                                            <option value="IB Psychology">Psychology</option>
                                                            <option value="IB Social and Cultural Anthropology">Social and Cultural Anthropology</option>
                                                            <option value="IB World Religions">World Religions</option>
                                                        </optgroup>
                                                        <optgroup label="Sciences">
                                                            <option value="IB Biology">Biology</option>
                                                            <option value="IB Chemistry">Chemistry</option>
                                                            <option value="IB Computer Science">Computer Science</option>
                                                            <option value="IB Design Technology">Design Technology</option>
                                                            <option value="IB Environmental Systems and Societies">Environmental Systems and Societies</option>
                                                            <option value="IB Physics">Physics</option>
                                                            <option value="IB Sports, Exercise and Health Science">Sports, Exercise and Health Science</option>
                                                        </optgroup>
                                                        <optgroup label="Mathematics">
                                                            <option value="IB Mathematics: Analysis and Approaches">Mathematics: Analysis and Approaches</option>
                                                            <option value="IB Mathematics: Applications and Interpretation">Mathematics: Applications and Interpretation</option>
                                                        </optgroup>
                                                        <optgroup label="The Arts">
                                                            <option value="IB Dance">Dance</option>
                                                            <option value="IB Film">Film</option>
                                                            <option value="IB Music">Music</option>
                                                            <option value="IB Theatre">Theatre</option>
                                                            <option value="IB Visual Arts">Visual Arts</option>
                                                        </optgroup>
                                                        <optgroup label="Core Components">
                                                            <option value="IB Theory of Knowledge (TOK)">Theory of Knowledge (TOK)</option>
                                                            <option value="IB Extended Essay (EE)">Extended Essay (EE)</option>
                                                            <option value="IB Creativity, Activity, Service (CAS)">Creativity, Activity, Service (CAS)</option>
                                                        </optgroup>
                                                    </select>
                                                </div>
                                                <div className="w-24 shrink-0">
                                                    <select
                                                        value={ibSub.level}
                                                        onChange={(e) => {
                                                            const n = [...arr]; n[idx] = { ...n[idx], level: e.target.value };
                                                            updateNestedExam(key, 'ibSubjects', n);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300"
                                                    >
                                                        <option value="">Level</option>
                                                        <option value="HL">HL</option>
                                                        <option value="SL">SL</option>
                                                    </select>
                                                </div>
                                                <div className="w-28 shrink-0">
                                                    <select
                                                        value={ibSub.status}
                                                        onChange={(e) => {
                                                            const n = [...arr]; n[idx] = { ...n[idx], status: n[idx].status };
                                                            const updated = [...arr];
                                                            updated[idx] = { ...updated[idx], status: e.target.value };
                                                            updateNestedExam(key, 'ibSubjects', updated);
                                                        }}
                                                        className="w-full px-2 py-1.5 text-sm rounded border border-slate-300"
                                                    >
                                                        <option value="">Status</option>
                                                        <option value="Preparing">Preparing</option>
                                                        <option value="1">1</option>
                                                        <option value="2">2</option>
                                                        <option value="3">3</option>
                                                        <option value="4">4</option>
                                                        <option value="5">5</option>
                                                        <option value="6">6</option>
                                                        <option value="7">7</option>
                                                    </select>
                                                </div>
                                                <button type="button" onClick={() => { const n = arr.filter((_, i) => i !== idx); updateNestedExam(key, 'ibSubjects', n); }} className="p-1.5 text-red-500 hover:bg-red-50 rounded mt-0.5 transition-colors shrink-0">
                                                    <X className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                        <button type="button" onClick={() => { const cur = details.ibSubjects?.length ? details.ibSubjects : [{ subject: '', level: '', status: '' }]; updateNestedExam(key, 'ibSubjects', [...cur, { subject: '', level: '', status: '' }]); }} className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-md transition-colors">
                                            <Plus className="w-3.5 h-3.5" /> Add IB Course
                                        </button>
                                    </div>
                                )}
                                {key === 'Diğer' && (
                                    <div className="col-span-2 space-y-2">
                                        <label className="block text-xs text-slate-500">Not / Detay</label>
                                        <textarea
                                            value={details.notes || ''}
                                            onChange={(e) => updateNestedExam(key, 'notes', e.target.value)}
                                            placeholder="Sınav adı, tarih veya skor gibi detayları buraya yazabilirsiniz..."
                                            className="w-full px-3 py-2 text-sm rounded border border-slate-300 min-h-[80px]"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    )
                })}
             </div>
        </div>

        {/* Academic Notes */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-slate-400" />
                Akademik Notlar
             </label>
             <textarea 
                value={editForm.academic.academicNotes || ''}
                onChange={(e) => updateEditField('academic', 'academicNotes', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm min-h-[80px] resize-y"
                placeholder="Akademik durumu ile ilgili ek notlar..."
             />
        </div>
    </div>
  )};

  const renderEditPreferences = () => (
      <div className="space-y-6 animate-fade-in">

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">Bölüm Tercihleri</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                         <label className="block text-sm text-slate-600 mb-1">1. Tercih</label>
                          <select
                              value={editForm.preferences.program1 || ''}
                              onChange={(e) => {
                                  updateEditField('preferences', 'program1', e.target.value);
                                  if (!e.target.value) updateEditField('preferences', 'program1Note', '');
                              }}
                             className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                          >
                              <option value="">Seçiniz</option>
                              {allMainDegrees.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                         </select>
                         <label className="mt-3 block text-xs font-bold uppercase tracking-wider text-slate-400">1. Tercih Ek Not</label>
                         <textarea
                             value={editForm.preferences.program1Note || ''}
                             onChange={(e) => updateEditField('preferences', 'program1Note', e.target.value)}
                             disabled={!editForm.preferences.program1}
                             rows={3}
                             className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                             placeholder="1. bölüm tercihi için ek not..."
                         />
                     </div>
                     <div>
                         <label className="block text-sm text-slate-600 mb-1">2. Tercih</label>
                          <select 
                              value={editForm.preferences.program2 || ''}
                              onChange={(e) => {
                                  updateEditField('preferences', 'program2', e.target.value);
                                  if (!e.target.value) updateEditField('preferences', 'program2Note', '');
                              }}
                             className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                          >
                              <option value="">Seçiniz</option>
                              {allMainDegrees.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                         </select>
                         <label className="mt-3 block text-xs font-bold uppercase tracking-wider text-slate-400">2. Tercih Ek Not</label>
                         <textarea
                             value={editForm.preferences.program2Note || ''}
                             onChange={(e) => updateEditField('preferences', 'program2Note', e.target.value)}
                             disabled={!editForm.preferences.program2}
                             rows={3}
                             className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                             placeholder="2. bölüm tercihi için ek not..."
                         />
                     </div>
                 </div>

                 <div className="mt-4">
                     <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Bölüm Seçimi Durumu</p>
                     <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                         {([
                             { value: 'undecided', label: 'Bölüm Konusunda Kararsız' },
                             { value: 'exploring', label: 'Farklı Bölüm Fikirlerini Araştırabilir' },
                             { value: 'decided', label: 'Bölüm Seçiminde Kararlı' },
                         ] as const).map(option => (
                             <button
                                 key={option.value}
                                 type="button"
                                 onClick={() => {
                                     updateEditField('preferences', 'departmentDecisionStatus', option.value);
                                     updateEditField('preferences', 'isUndecidedAboutDepartment', option.value === 'undecided');
                                 }}
                                  className={`rounded-xl border px-4 py-3 text-sm font-bold transition-all ${
                                      editForm.preferences.departmentDecisionStatus === option.value
                                          ? option.value === 'decided'
                                              ? 'border-blue-600 bg-blue-600 text-white shadow-md shadow-blue-200'
                                              : 'border-violet-600 bg-violet-600 text-white shadow-md shadow-violet-200'
                                          : 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100'
                                  }`}
                             >
                                 {option.label}
                             </button>
                         ))}
                     </div>
                 </div>

                 {editForm.preferences.departmentDecisionStatus && (
                    <div className={`p-6 rounded-xl border shadow-sm relative overflow-hidden mt-6 animate-fade-in ${editForm.preferences.departmentDecisionStatus === 'decided' ? 'border-blue-200 bg-blue-50' : 'border-violet-200 bg-violet-50'}`}>
                        <div className={`absolute top-0 right-0 w-24 h-24 rounded-bl-full opacity-50 -mr-8 -mt-8 ${editForm.preferences.departmentDecisionStatus === 'decided' ? 'bg-blue-100' : 'bg-violet-100'}`}></div>
                        <div className="relative z-10 flex items-start gap-4">
                            <div className={`p-3 bg-white rounded-xl shadow-sm mt-1 ${editForm.preferences.departmentDecisionStatus === 'decided' ? 'text-blue-600' : 'text-violet-600'}`}>
                                <Sparkles className="w-5 h-5" />
                            </div>
                            <div className="flex-1">
                                 <p className={`text-xs font-black uppercase tracking-widest ${editForm.preferences.departmentDecisionStatus === 'decided' ? 'text-blue-500' : 'text-violet-500'}`}>Danışman Önerisi</p>
                                 <p className={`mt-2 text-sm leading-relaxed ${editForm.preferences.departmentDecisionStatus === 'decided' ? 'text-blue-900' : 'text-violet-900'}`}>
                                     {editForm.preferences.departmentDecisionStatus === 'decided' ? DEPARTMENT_DECIDED_RECOMMENDATION : DEPARTMENT_COACHING_RECOMMENDATION}
                                 </p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

           <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <h4 className="text-sm font-semibold text-slate-700 mb-3">Ülke Tercihleri</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                     {[1, 2, 3].map(i => (
                         <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                             <label className="block text-sm text-slate-600 mb-1">{i}. Ülke</label>
                             <select
                                 value={(editForm.preferences as any)[`country${i}`] || ''}
                                 onChange={(e) => updateEditField('preferences', `country${i}`, e.target.value)}
                                 className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                            >
                                 <option value="">Seçiniz</option>
                                 {allCountries.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                             </select>
                         </div>
                     ))}
                </div>
                <div className="mt-4">
                    <label className="block text-sm font-semibold text-slate-700 mb-2">Ülke Tercihi Notu</label>
                    <textarea
                        value={editForm.preferences.countryPreferenceNote || ''}
                        onChange={(e) => updateEditField('preferences', 'countryPreferenceNote', e.target.value)}
                        className="min-h-[90px] w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        placeholder="Ülke tercihleriyle ilgili genel not..."
                    />
                </div>
           </div>
      </div>
   );

   const renderEditLanguageProgramPreference = () => (
      <div className="space-y-6 animate-fade-in">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
               <h4 className="text-sm font-semibold text-slate-700 mb-3">Dil Eğitimi Tercihleri</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Program Türü</label>
                      <select
                          value={editForm.languageProgramPreference?.preferredProgramType || ''}
                          onChange={(e) => updateEditField('languageProgramPreference', 'preferredProgramType', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                           <option value="">Seçiniz</option>
                           <option value="Genel Dil Eğitimi">Genel Dil Eğitimi</option>
                           <option value="Sınav Hazırlık">Sınav Hazırlık</option>
                           <option value="Genel Yaz Okulu">Genel Yaz Okulu</option>
                           <option value="Akademik Yaz Okulu">Akademik Yaz Okulu</option>
                       </select>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Tercih Edilen Ülke</label>
                      <select
                          value={editForm.languageProgramPreference?.preferredCountry || ''}
                          onChange={(e) => updateEditField('languageProgramPreference', 'preferredCountry', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          {allCountries.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                  </div>
                   <div>
                       <label className="block text-sm text-slate-600 mb-1">Süre Aralığı</label>
                       <select
                           value={editForm.languageProgramPreference?.duration || ''}
                           onChange={(e) => updateEditField('languageProgramPreference', 'duration', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          <option value="2-4 Hafta">2-4 Hafta</option>
                          <option value="1-3 Ay">1-3 Ay</option>
                          <option value="3-6 Ay">3-6 Ay</option>
                           <option value="6+ Ay">6+ Ay</option>
                       </select>
                   </div>
                   <div>
                       <label className="block text-sm text-slate-600 mb-1">Hafta Sayısı</label>
                       <input
                           type="number"
                           min="1"
                           value={editForm.languageProgramPreference?.weekCount || ''}
                           onChange={(e) => updateEditField('languageProgramPreference', 'weekCount', e.target.value)}
                           className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                           placeholder="Örn: 8"
                       />
                   </div>
                   <div>
                       <label className="block text-sm text-slate-600 mb-1">Başlangıç Tarihi</label>
                       <input
                           type="date"
                           value={editForm.languageProgramPreference?.startDate || ''}
                           onChange={(e) => updateEditField('languageProgramPreference', 'startDate', e.target.value)}
                           className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                       />
                   </div>
               </div>
           </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-3">Program Notları</h4>
              <textarea
                  value={editForm.languageProgramPreference?.notes || ''}
                  onChange={(e) => updateEditField('languageProgramPreference', 'notes', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm min-h-[80px]"
                  placeholder="Dil programı tercihi ile ilgili ek notlar..."
              />
          </div>
      </div>
   );

   const renderEditHighSchoolProgramPreference = () => (
      <div className="space-y-6 animate-fade-in">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-3">Lise Programı Tercihi</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Program Türü</label>
                      <select
                          value={editForm.highSchoolProgramPreference?.preferredProgramType || ''}
                          onChange={(e) => updateEditField('highSchoolProgramPreference', 'preferredProgramType', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          <option value="Lise Değişimi">Lise Değişimi</option>
                      </select>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Tercih Edilen Ülke</label>
                      <select
                          value={editForm.highSchoolProgramPreference?.preferredCountry || ''}
                          onChange={(e) => updateEditField('highSchoolProgramPreference', 'preferredCountry', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          {allCountries.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Okul Türü</label>
                      <select
                          value={editForm.highSchoolProgramPreference?.schoolType || ''}
                          onChange={(e) => updateEditField('highSchoolProgramPreference', 'schoolType', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          <option value="Devlet Lisesi">Devlet Lisesi</option>
                          <option value="Özel Lise">Özel Lise</option>
                          <option value="Yatılı Lise">Yatılı Lise</option>
                      </select>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Program Süresi</label>
                      <select
                          value={editForm.highSchoolProgramPreference?.duration || ''}
                          onChange={(e) => updateEditField('highSchoolProgramPreference', 'duration', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                      >
                          <option value="">Seçiniz</option>
                          <option value="1 Dönem">1 Dönem</option>
                          <option value="1 Yıl">1 Yıl</option>
                          <option value="2+ Yıl">2+ Yıl</option>
                      </select>
                  </div>
              </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-3">Program Notları</h4>
              <textarea
                  value={editForm.highSchoolProgramPreference?.notes || ''}
                  onChange={(e) => updateEditField('highSchoolProgramPreference', 'notes', e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm min-h-[80px]"
                  placeholder="Lise programı tercihi ile ilgili ek notlar..."
              />
          </div>
      </div>
   );

  const renderEditCitizenship = () => (
      <div className="space-y-6 animate-fade-in">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h4 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Flag className="w-4 h-4 text-indigo-500" />
                Vatandaşlık ve Doğum Tarihi
            </h4>
            <div className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1.5">Doğum Tarihi</label>
                    <div className="relative">
                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                        <input
                            type="date"
                            value={editContactInfo.dob}
                            max={getTodayIso()}
                            onChange={(e) => setEditContactInfo(prev => ({ ...prev, dob: e.target.value }))}
                            className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm"
                        />
                    </div>
                </div>

                <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                        type="radio"
                        name="edit-passport-type"
                        checked={editForm.citizenship?.isTurkishCitizen !== false && !editForm.citizenship?.hasGreenPassport && !editForm.citizenship?.hasBlackPassport}
                        onChange={() => updateEditPassportType('bordo')}
                        className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span className="text-sm font-medium text-slate-700">Bordo Pasaport</span>
                </label>
                
                <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                        type="radio"
                        name="edit-passport-type"
                        checked={editForm.citizenship?.isTurkishCitizen !== false && !!editForm.citizenship?.hasGreenPassport}
                        onChange={() => updateEditPassportType('green')}
                        className="w-5 h-5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-sm font-medium text-slate-700">Yeşil Pasaport</span>
                </label>
                
                <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                        type="radio"
                        name="edit-passport-type"
                        checked={editForm.citizenship?.isTurkishCitizen !== false && !!editForm.citizenship?.hasBlackPassport}
                        onChange={() => updateEditPassportType('black')}
                        className="w-5 h-5 rounded border-slate-300 text-slate-800 focus:ring-slate-500"
                    />
                    <span className="text-sm font-medium text-slate-700">Siyah Pasaport</span>
                </label>

                <label className="flex items-center gap-3 cursor-pointer">
                    <input
                        type="radio"
                        name="edit-passport-type"
                        checked={editForm.citizenship?.isTurkishCitizen === false}
                        onChange={() => updateEditPassportType('nonTurkish')}
                        className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-medium text-slate-700">TC Vatandaşı Değil</span>
                </label>
                
                <div className="space-y-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={!!editForm.citizenship?.hasResidencePermit}
                            onChange={(e) => updateEditField('citizenship', 'hasResidencePermit', e.target.checked)}
                            className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-sm font-medium text-slate-700">Oturum İzni</span>
                    </label>
                    {editForm.citizenship?.hasResidencePermit && (
                        <div className="ml-8">
                            <input 
                                value={editForm.citizenship?.residencePermitNote || ''}
                                onChange={(e) => updateEditField('citizenship', 'residencePermitNote', e.target.value)}
                                placeholder="Hangi ülkeye ait, bitiş tarihi vb. detaylar..."
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm"
                            />
                        </div>
                    )}
                </div>

                <div className="space-y-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={!!editForm.citizenship?.hasForeignCitizenship}
                            onChange={(e) => updateEditField('citizenship', 'hasForeignCitizenship', e.target.checked)}
                            className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="text-sm font-medium text-slate-700">Farklı bir Vatandaşlık</span>
                    </label>
                    {editForm.citizenship?.hasForeignCitizenship && (
                        <div className="ml-8">
                            <input 
                                value={editForm.citizenship?.foreignCitizenshipNote || ''}
                                onChange={(e) => updateEditField('citizenship', 'foreignCitizenshipNote', e.target.value)}
                                placeholder="Hangi ülke vatandaşı (Örn: Almanya)"
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm"
                            />
                        </div>
                    )}
                </div>

                <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">Not</label>
                    <textarea
                        value={editForm.citizenship?.notes || ''}
                        onChange={(e) => updateEditField('citizenship', 'notes', e.target.value)}
                        placeholder="Vatandaşlık, pasaport veya oturum izni ile ilgili notlar..."
                        className="min-h-[88px] w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                    />
                </div>
            </div>
        </div>
      </div>
  );

  const renderEditContact = () => (
      <div className="space-y-6 animate-fade-in">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-indigo-500" />
                  Öğrenci İletişim
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Adı</label>
                      <input value={editContactInfo.firstName} onChange={e => setEditContactInfo({...editContactInfo, firstName: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"/>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Soyadı</label>
                      <input value={editContactInfo.lastName} onChange={e => setEditContactInfo({...editContactInfo, lastName: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"/>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">Telefon</label>
                      <input value={editContactInfo.phone} onChange={e => setEditContactInfo({...editContactInfo, phone: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"/>
                  </div>
                  <div>
                      <label className="block text-sm text-slate-600 mb-1">E-posta</label>
                      <input value={editContactInfo.email} onChange={e => setEditContactInfo({...editContactInfo, email: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"/>
                  </div>
              </div>
          </div>
          
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-4">1. Veli</h4>
              <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Veli Adı Soyadı</label>
                          <input value={editContactInfo.parentName} onChange={e => setEditContactInfo({...editContactInfo, parentName: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Yakınlık Derecesi</label>
                          <select value={editContactInfo.parentRelationship} onChange={e => setEditContactInfo({...editContactInfo, parentRelationship: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
                              <option value="">Seçiniz</option>
                              {editContactInfo.parentRelationship && !PARENT_RELATIONSHIP_OPTIONS.includes(editContactInfo.parentRelationship) && <option value={editContactInfo.parentRelationship}>{editContactInfo.parentRelationship}</option>}
                              {PARENT_RELATIONSHIP_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
                          </select>
                      </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Telefon</label>
                          <input value={editContactInfo.parentPhone} onChange={e => setEditContactInfo({...editContactInfo, parentPhone: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">E-posta</label>
                          <input value={editContactInfo.parentEmail} onChange={e => setEditContactInfo({...editContactInfo, parentEmail: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                  </div>
              </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h4 className="text-sm font-semibold text-slate-700 mb-4">2. Veli</h4>
              <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Veli Adı Soyadı</label>
                          <input value={editContactInfo.parent2Name} onChange={e => setEditContactInfo({...editContactInfo, parent2Name: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Yakınlık Derecesi</label>
                          <select value={editContactInfo.parent2Relationship} onChange={e => setEditContactInfo({...editContactInfo, parent2Relationship: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
                              <option value="">Seçiniz</option>
                              {editContactInfo.parent2Relationship && !PARENT_RELATIONSHIP_OPTIONS.includes(editContactInfo.parent2Relationship) && <option value={editContactInfo.parent2Relationship}>{editContactInfo.parent2Relationship}</option>}
                              {PARENT_RELATIONSHIP_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
                          </select>
                      </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">Telefon</label>
                          <input value={editContactInfo.parent2Phone} onChange={e => setEditContactInfo({...editContactInfo, parent2Phone: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                      <div>
                          <label className="block text-sm text-slate-600 mb-1">E-posta</label>
                          <input value={editContactInfo.parent2Email} onChange={e => setEditContactInfo({...editContactInfo, parent2Email: e.target.value})} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"/>
                      </div>
                  </div>
              </div>
          </div>
      </div>
  );

  const renderEditSocial = () => (
      <div className="space-y-6 animate-fade-in">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
               <h4 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
                   <Users className="w-4 h-4 text-indigo-500" />
                   Sosyal & Dışı Faaliyetler
               </h4>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div className="space-y-4">
                       <div>
                           <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2">
                               <Activity className="w-3.5 h-3.5 text-slate-400" />
                               Spor Faaliyetleri
                           </label>
                           <input 
                                type="text"
                                value={editForm.social.sports || ''}
                                onChange={(e) => updateEditField('social', 'sports', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                                placeholder="Lisanslı sporcu mu? Branş?"
                            />
                       </div>
                       <div>
                           <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2">
                               <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                               Sanat / Müzik
                           </label>
                           <input 
                                type="text"
                                value={editForm.social.arts || ''}
                                onChange={(e) => updateEditField('social', 'arts', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                                placeholder="Enstrüman, Resim vb."
                            />
                       </div>
                   </div>
                   <div className="space-y-4">
                       <div>
                           <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2">
                               <Globe className="w-3.5 h-3.5 text-slate-400" />
                               Sosyal Sorumluluk
                           </label>
                           <input 
                                type="text"
                                value={editForm.social.socialWork || ''}
                                onChange={(e) => updateEditField('social', 'socialWork', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                                placeholder="Gönüllülük projeleri"
                            />
                       </div>
                       <div>
                           <label className="block text-sm font-medium text-slate-700 mb-1.5 flex items-center gap-2">
                               <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                               Projeler / Sertifikalar
                           </label>
                           <textarea 
                                value={editForm.social.projects || ''}
                                onChange={(e) => updateEditField('social', 'projects', e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm resize-none h-[88px]"
                                placeholder="TÜBİTAK, Erasmus vb."
                            />
                       </div>
                   </div>
               </div>
          </div>
      </div>
  );

  const renderEditBudget = () => (
    <div className="space-y-6 animate-fade-in">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <h4 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2">
                 <Coins className="w-4 h-4 text-emerald-500" />
                 Yıllık Eğitim Bütçesi (Yaşam Hariç)
             </h4>
             <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tuitionRanges.map((option) => {
                    const isSelected = editForm.budget?.range === option || editForm.budget?.ranges?.includes(option);
                    return (
                        <label key={option} className={`flex items-center gap-3 p-4 border rounded-xl cursor-pointer transition-all ${
                            isSelected 
                            ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500' 
                            : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
                        }`}>
                            <input
                                type="radio"
                                name="budget_range_edit"
                                checked={isSelected}
                                onChange={() => {
                                    updateEditField('budget', 'range', option);
                                    updateEditField('budget', 'ranges', [option]);
                                }}
                                className="w-5 h-5 text-emerald-600 border-slate-300 focus:ring-emerald-500"
                            />
                            <span className={`text-sm font-medium ${isSelected ? 'text-emerald-900' : 'text-slate-700'}`}>
                                {option}
                            </span>
                        </label>
                    );
                })}
             </div>
             <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                 <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5" />
                 <div>
                     <p className="text-sm font-semibold text-amber-900">Bütçe Hakkında Not</p>
                     <p className="text-xs text-amber-700 mt-1">
                         Belirtilen bütçe aralıkları sadece yıllık eğitim ücretini (tuition) kapsammaktadır. 
                         Konaklama, yemek ve diğer yaşam giderleri bu tutarlara dahil değildir.
                     </p>
                 </div>
             </div>
        </div>
    </div>
  );

  const MissingProfileValue = () => (
    <span className="inline-flex items-center gap-1.5 font-bold text-rose-600">
      <AlertCircle className="h-4 w-4 shrink-0" /> Bilgi girilmedi
    </span>
  );

  const DisplayField = ({ label, value, fullWidth = false }: { label: string, value?: string | number, fullWidth?: boolean }) => (
    <div className={`${fullWidth ? 'col-span-2' : ''}`}>
        <label className="block text-xs font-medium text-slate-500 uppercase mb-1">{label}</label>
        {value !== undefined && value !== null && value !== '' ? (
          <p className="text-sm font-medium text-slate-800 break-words">{value}</p>
        ) : (
          <p className="text-sm"><MissingProfileValue /></p>
        )}
    </div>
  );

  const renderProfileDepartmentResearch = () => {
    const normalize = (value?: string) => (value || '').toLocaleLowerCase('tr-TR').trim();
    const preferredCountries = [
      student.analysis?.preferences?.country1,
      student.analysis?.preferences?.country2,
      student.analysis?.preferences?.country3,
    ].filter(Boolean) as string[];
    const preferredPrograms = [
      student.analysis?.preferences?.program1,
      student.analysis?.preferences?.program2,
    ].filter(Boolean) as string[];
    const normalizedFilter = normalize(suggestedUniversityFilter);
    const programMatches = (program: any) => {
      if (preferredPrograms.length === 0) return true;
      const values = [program.name, ...(program.groupNames || []), ...(program.matched_departments || [])].map(normalize);
      return preferredPrograms.some(preference => values.some(value => value === normalize(preference) || value.includes(normalize(preference))));
    };
    const matchingUniversities = allUniversities.map((university: any) => {
      const countryMatches = preferredCountries.length === 0
        || (university.countries || []).some((country: string) => preferredCountries.includes(country));
      if (!countryMatches) return null;
      const universityMatchesFilter = !normalizedFilter
        || [university.name, ...(university.countries || [])].some(value => normalize(value).includes(normalizedFilter));
      const programs = (university.programs || []).filter(programMatches).filter((program: any) => (
        universityMatchesFilter
        || [program.name, ...(program.groupNames || []), ...(program.matched_departments || [])]
          .some(value => normalize(value).includes(normalizedFilter))
      ));
      return programs.length > 0 ? { university, programs } : null;
    }).filter(Boolean) as Array<{ university: any; programs: any[] }>;
    const selectionId = (university: any, program: any) => `${university.id || university.name}::${program.id || program.name}`;
    const selectedOffers: SuggestedProgramOffer[] = matchingUniversities.flatMap(({ university, programs }) => programs
      .filter(program => selectedSuggestedProgramIds.includes(selectionId(university, program)))
      .map(program => ({
        id: selectionId(university, program),
        universityName: university.name,
        country: (university.countries || [])[0] || '',
        programName: program.name,
        programType: program.type,
        tuitionRange: program.tuitionRange,
        programLink: program.link,
      })));

    return (
      <div className="border-t border-emerald-100 bg-white p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={suggestedUniversityFilter}
              onChange={event => setSuggestedUniversityFilter(event.target.value)}
              placeholder="Okul veya bölüm filtrele..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-xs font-semibold outline-none focus:border-indigo-300 sm:w-72"
            />
          </div>
          <button
            type="button"
            onClick={() => void addSuggestedProgramsAsOffers(selectedOffers)}
            disabled={selectedOffers.length === 0}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            Üniversite Önerilerine Ekle ({selectedOffers.length})
          </button>
        </div>
        {matchingUniversities.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {matchingUniversities.map(({ university, programs }) => {
              const country = (university.countries || [])[0] || '';
              const countryCode = getCountryCode(country);
              return (
                <article key={university.id || university.name} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-center gap-3">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white p-2 shadow-sm">
                      {university.logo ? <img src={university.logo} alt="" className="h-full w-full object-contain" /> : <GraduationCap className="h-8 w-8 text-slate-300" />}
                    </div>
                    <div className="min-w-0">
                      <h4 className="line-clamp-2 text-sm font-black text-slate-900">{university.name}</h4>
                      {country && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-1 text-[10px] font-black text-indigo-600">
                        {countryCode && <img src={`https://flagcdn.com/w20/${countryCode.toLowerCase()}.png`} alt="" className="h-3 w-4 rounded-sm object-cover" />}{country}
                      </span>}
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                    {programs.map(program => {
                      const id = selectionId(university, program);
                      const isAdded = universityOffers.some(offer => offer.universityName === university.name && offer.programName === program.name);
                      const isSelected = selectedSuggestedProgramIds.includes(id);
                      return <label key={id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2.5 ${isAdded ? 'border-emerald-100 bg-emerald-50' : isSelected ? 'border-indigo-200 bg-indigo-50' : 'border-slate-100 hover:bg-slate-50'}`}>
                        <input
                          type="checkbox"
                          checked={isAdded || isSelected}
                          disabled={isAdded}
                          onChange={event => setSelectedSuggestedProgramIds(previous => event.target.checked ? Array.from(new Set([...previous, id])) : previous.filter(value => value !== id))}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                        />
                        <span className="min-w-0 text-[11px] font-bold leading-4 text-slate-700">{program.name}{isAdded && <span className="block text-[9px] text-emerald-600">Önerilere eklendi</span>}</span>
                      </label>;
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        ) : <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">Tercihlere uyan bölüm bulunamadı.</div>}
      </div>
    );
  };

  const toggleAnalysisReportSection = (sectionKey: string) => {
    setHiddenAnalysisReportSections(prev => ({
      ...prev,
      [sectionKey]: !prev[sectionKey]
    }));
  };

  const AnalysisReportSection = ({
    sectionKey,
    title,
    className,
    children
  }: {
    key?: string;
    sectionKey: string;
    title: string;
    className: string;
    children: React.ReactNode;
  }) => {
    const isHidden = !!hiddenAnalysisReportSections[sectionKey];

    if (isHidden) {
      return (
        <div data-pdf-hidden="true" className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 print:hidden">
          <span className="text-xs font-bold text-slate-500">{title} gizlendi.</span>
          <button
            type="button"
            onClick={() => toggleAnalysisReportSection(sectionKey)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-600 shadow-sm ring-1 ring-indigo-100 transition hover:bg-indigo-50"
          >
            <Eye className="h-3.5 w-3.5" />
            Göster
          </button>
        </div>
      );
    }

    return (
      <div className={`relative ${className}`}>
        <button
          data-pdf-hidden="true"
          type="button"
          onClick={() => toggleAnalysisReportSection(sectionKey)}
          className="absolute right-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:bg-rose-50 hover:text-rose-600 hover:ring-rose-100 print:hidden"
        >
          <EyeOff className="h-3.5 w-3.5" />
          Gizle
        </button>
        {children}
      </div>
    );
  };

  const ReportDefinitionField = ({ label, value }: { label: string, value?: string }) => {
    if (!value) return null;

    return (
      <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 print:border-slate-300 print:bg-white">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{value}</p>
      </div>
    );
  };

  const renderCountryEducationReport = () => {
    const reportItems = getCountryEducationReportItems();

    if (reportItems.length === 0) return null;

    if (hiddenAnalysisReportSections['country-education']) {
      return (
        <AnalysisReportSection
          sectionKey="country-education"
          title="ÜLKE BAZLI EĞİTİM BİLGİLERİ"
          className=""
        >
          {null}
        </AnalysisReportSection>
      );
    }

    return (
      <>
        <div data-analysis-keep-with-next="true">
        <AnalysisReportSection
          sectionKey="country-education"
          title="ÜLKE BAZLI EĞİTİM BİLGİLERİ"
          className="analysis-print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-slate-300 print:shadow-none"
        >
          <div className="flex flex-col gap-2 pr-24 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-sky-800">
                <Globe className="h-5 w-5 text-sky-600" />
                ÜLKE BAZLI EĞİTİM BİLGİLERİ
              </h3>
            </div>
            <span className="inline-flex w-fit rounded-full bg-indigo-50 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-indigo-600 ring-1 ring-indigo-100">
              {reportItems.length} Ülke
            </span>
          </div>
        </AnalysisReportSection>
        </div>

        {reportItems.map(({ countryName, country, educationLevel, selectedPrograms }) => {
            const displayCountryName = country?.name || countryName;
            const countryCode = getCountryCode(displayCountryName);
            const educationTypes = educationLevel === 'master'
              ? country?.masterTypes || []
              : educationLevel === 'bachelor'
                ? country?.bachelorTypes || []
                : [];
            const requirementFields = educationLevel === 'bachelor'
              ? [
                  { label: 'YKS Şartları', value: country?.yksRequirement },
                  { label: 'Başvuru Kriterleri ve Sınavlar', value: country?.generalApplicationRequirements },
                  { label: 'Uluslararası Diplomalar (IB, AP, vb.)', value: country?.examRequirements },
                  { label: 'Foundation Bilgisi', value: country?.foundationRequirements },
                ]
              : educationLevel === 'master'
                ? [
                    { label: 'Başvuru Kriterleri ve Sınavlar', value: country?.generalApplicationRequirements },
                    { label: 'Uluslararası Diplomalar (IB, AP, vb.)', value: country?.examRequirements },
                  ]
                : [
                    { label: 'Öğrenci Çalışma İzni', value: country?.studentWorkPermit },
                    { label: 'Mezuniyet Sonrası Çalışma', value: country?.postGradWorkPermit },
                    { label: 'Popüler Sektörler', value: country?.popularSectors },
                  ];

            return (
              <AnalysisReportSection
                key={`${countryName}-${educationLevel}`}
                sectionKey={`country-${countryName}-${educationLevel}`}
                title={`${displayCountryName} ${getCountryEducationLevelLabel(educationLevel)} bilgileri`}
                className="analysis-print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:border-slate-300 print:shadow-none"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="analysis-print-flag inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-lg">
                      {isImageUrl(country?.flag) ? (
                        <img src={country?.flag} alt={displayCountryName} className="h-full w-full object-cover" />
                      ) : countryCode ? (
                        <img src={`https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`} alt={displayCountryName} className="h-full w-full object-cover" />
                      ) : (
                        country?.flag || getFlagEmoji(displayCountryName)
                      )}
                    </span>
                    <div>
                      <h4 className="font-black text-slate-900">{displayCountryName}</h4>
                      <p className="text-xs font-bold text-indigo-600">{getCountryEducationLevelLabel(educationLevel)} bilgileri</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {selectedPrograms.length > 0 && selectedPrograms.map(program => (
                      <span key={program} className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-600 ring-1 ring-indigo-100">
                        {program}
                      </span>
                    ))}
                    {country?.currency && (
                      <span className="inline-flex rounded-full bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-500 ring-1 ring-slate-100">{country.currency}</span>
                    )}
                  </div>
                </div>

                {!country ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-800">
                    Bu ülke için System Settings içinde ülke tanımı bulunamadı.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.1fr_1.4fr]">
                      <ReportDefinitionField label="Eğitim Sistemi" value={country.educationSystemDescription} />

                      {educationTypes.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                            {educationLevel === 'master' ? 'Master Eğitim Türleri' : 'Lisans Eğitim Türleri'}
                          </p>
                          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                            {educationTypes.map((type, index) => (
                              <div key={`${type.duration}-${index}`} className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 print:border-slate-300 print:bg-white">
                                <p className="text-xs font-black text-slate-800">{type.duration || '-'}</p>
                                <p className="mt-1 text-xs leading-relaxed text-slate-600">{type.description || '-'}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-4">
                      {requirementFields.map(field => (
                        <React.Fragment key={field.label}>
                          <ReportDefinitionField label={field.label} value={field.value} />
                        </React.Fragment>
                      ))}
                    </div>

                    {(educationLevel === 'bachelor' || educationLevel === 'master') && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <ReportDefinitionField label="Öğrenci Çalışma İzni" value={country.studentWorkPermit} />
                        <ReportDefinitionField label="Mezuniyet Sonrası Çalışma" value={country.postGradWorkPermit} />
                      </div>
                    )}
                  </div>
                )}
              </AnalysisReportSection>
            );
        })}
      </>
    );
  };

  const getProgramLogo = (programName: string) => {
    const normalizedName = programName.toLocaleLowerCase('tr-TR');

    if (normalizedName.includes('yaz') || normalizedName.includes('summer') || normalizedName.includes('kamp')) {
      return { Icon: Sun, bg: 'bg-amber-50', color: 'text-amber-600', border: 'border-amber-100', withStar: false };
    }

    if (normalizedName.includes('yüksek lisans') || normalizedName.includes('master') || normalizedName.includes('graduate')) {
      return { Icon: GraduationCap, bg: 'bg-purple-50', color: 'text-purple-600', border: 'border-purple-100', withStar: true };
    }

    if (normalizedName.includes('dil') || normalizedName.includes('language')) {
      return { Icon: MessageCircle, bg: 'bg-sky-50', color: 'text-sky-600', border: 'border-sky-100', withStar: false };
    }

    if (normalizedName.includes('lise') || normalizedName.includes('high school') || normalizedName.includes('secondary')) {
      return { Icon: School, bg: 'bg-emerald-50', color: 'text-emerald-600', border: 'border-emerald-100', withStar: false };
    }

    if (normalizedName.includes('üniversite') || normalizedName.includes('universite') || normalizedName.includes('university') || normalizedName.includes('lisans') || normalizedName.includes('undergraduate')) {
      return { Icon: GraduationCap, bg: 'bg-indigo-50', color: 'text-indigo-600', border: 'border-indigo-100', withStar: false };
    }

    return { Icon: Briefcase, bg: 'bg-slate-100', color: 'text-slate-600', border: 'border-slate-200', withStar: false };
  };

  const renderInterestedProgramsCard = () => (
    <div className="relative min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm print:border print:border-slate-300 print:shadow-none">
        <div className="flex min-w-0 items-center gap-2">
            <div className="flex shrink-0 items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-600 print:text-black" />
                <h3 className="whitespace-nowrap text-xs font-bold text-slate-800">İlgilendiği Programlar</h3>
                <button
                    type="button"
                    onClick={() => setShowProgramAddForm(prev => !prev)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white shadow-sm transition-colors hover:bg-indigo-700 print:hidden"
                    title="Program tanımları"
                    aria-label="Program tanımlarını aç veya kapat"
                >
                    <Plus className={`h-4 w-4 transition-transform ${showProgramAddForm ? 'rotate-45' : ''}`} />
                </button>
            </div>

            {(student.targetPrograms || []).length > 0 && (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                {(student.targetPrograms || []).map((program, index) => {
                    const logo = getProgramLogo(program);
                    const ProgramLogoIcon = logo.Icon;

                    return (
                    <div key={`${program}-${index}`} className="flex min-w-[108px] max-w-[150px] items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 print:border-slate-300 print:bg-white">
                        <div className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${logo.bg} ${logo.color} ${logo.border} shadow-sm print:bg-white`}>
                            <ProgramLogoIcon className="h-3 w-3" />
                            {logo.withStar && (
                                <Star className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-white fill-amber-400 p-0.5 text-amber-400 shadow-sm" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-[11px] font-semibold text-slate-800" title={program}>{program}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleRemoveTargetProgram(program)}
                            disabled={isSavingTargetProgram}
                            className="ml-auto rounded p-0.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
                            title="Programı kaldır"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </div>
                    );
                })}
            </div>
            )}
        </div>

        {showProgramAddForm && <div className="absolute left-0 top-[calc(100%+6px)] z-50 w-[min(720px,90vw)] rounded-2xl border border-slate-200 bg-slate-50 p-3 shadow-xl print:hidden">
            <div className="mb-3 flex items-center justify-between gap-3">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500">Program Tanımları</p>
                <span className="text-[10px] font-bold text-slate-400">{(student.targetPrograms || []).length}/3 seçili</span>
            </div>
            {allPrograms.filter(program => !(student.targetPrograms || []).some(selected => selected.toLocaleLowerCase('tr-TR') === program.toLocaleLowerCase('tr-TR'))).length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                    {allPrograms
                        .filter(program => !(student.targetPrograms || []).some(selected => selected.toLocaleLowerCase('tr-TR') === program.toLocaleLowerCase('tr-TR')))
                        .map(program => {
                            const logo = getProgramLogo(program);
                            const ProgramLogoIcon = logo.Icon;

                            return (
                                <button
                                    key={program}
                                    type="button"
                                    onClick={() => handleAddTargetProgram(program)}
                                    disabled={isSavingTargetProgram || (student.targetPrograms || []).length >= 3}
                                    className="flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition-all hover:border-indigo-200 hover:bg-indigo-50/40 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${logo.bg} ${logo.color} ${logo.border}`}>
                                        <ProgramLogoIcon className="h-3.5 w-3.5" />
                                        {logo.withStar && (
                                            <Star className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-white fill-amber-400 p-0.5 text-amber-400 shadow-sm" />
                                        )}
                                    </span>
                                    <span className="text-xs font-bold text-slate-700">{program}</span>
                                </button>
                            );
                        })}
                </div>
            ) : (
                <p className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-sm text-slate-400">Tüm program tipleri seçilmiş.</p>
            )}
        </div>}
    </div>
  );

  const renderCitizenshipCard = () => (
    <div className="flex min-h-[110px] h-full flex-col rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 shadow-sm print:border-slate-300 print:bg-white">
        <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
                <Flag className="h-5 w-5 text-sky-600" />
                <h3 className="font-bold text-slate-800">Pasaport Bilgileri</h3>
            </div>
            <button onClick={() => openEditModal('citizenship')} className="rounded-lg p-1.5 text-sky-500 transition hover:bg-white/70 hover:text-sky-700 print:hidden" title="Düzenle">
                <Edit2 className="h-4 w-4" />
            </button>
        </div>
        <div className="mt-2 flex flex-1 items-center gap-2">
            <div className={`flex h-10 min-w-[96px] items-center justify-center rounded-xl px-2 text-center text-[11px] font-bold text-white shadow-sm ${citizenshipInfo?.isTurkishCitizen === false ? 'bg-blue-700' : hasGreenPassport ? 'bg-emerald-800' : citizenshipInfo?.hasBlackPassport ? 'bg-slate-950' : 'bg-[#7a1831]'}`}>
                {citizenshipInfo?.isTurkishCitizen === false ? 'TC Vatandaşı Değil' : hasGreenPassport ? 'Yeşil Pasaport' : citizenshipInfo?.hasBlackPassport ? 'Siyah Pasaport' : 'Bordo Pasaport'}
            </div>
            <div className="min-w-0 flex-1 text-xs text-slate-600">
                <p><span className="font-bold text-slate-700">Doğum:</span> {formatBirthDate(student.dob)}{studentAge !== null ? ` (${studentAge})` : ''}</p>
                {hasForeignCitizenship && <p className="mt-1 truncate" title={foreignCitizenshipNote}><span className="font-bold text-blue-700">Yabancı vatandaşlık:</span> {foreignCitizenshipNote || 'Var'}</p>}
                {citizenshipInfo?.hasResidencePermit && <p className="mt-1 truncate" title={citizenshipInfo.residencePermitNote}><span className="font-bold text-blue-700">Oturum izni:</span> {citizenshipInfo.residencePermitNote || 'Var'}</p>}
            </div>
        </div>
        {studentAge !== null && studentAge < 18 && <p className="mt-2 text-[10px] font-bold text-amber-700">Guardian Ayarlanmalı</p>}
        {citizenshipInfo?.notes && <p className="mt-2 truncate text-[10px] text-slate-500" title={citizenshipInfo.notes}>Not: {citizenshipInfo.notes}</p>}
    </div>
  );

  const getLanguageLevelColor = (level?: string) => {
      if (!level || level === '-') return 'bg-slate-100 text-slate-600 border-slate-200';
      const warningLevels = ['A1', 'A2', 'B1'];
      const successLevels = ['B2', 'C1', 'C2', 'C2+'];
      
      const baseLevel = level.split(' ')[0]; 
      
      if (warningLevels.includes(baseLevel)) {
          return 'bg-amber-50 text-amber-700 border-amber-200 ring-1 ring-amber-100/50';
      }
      if (successLevels.includes(baseLevel)) {
          return 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-100/50';
      }
      return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6 h-full flex flex-col student-detail-container">
       <style>{`
        @media print {
            @page { margin: 0.5cm; size: portrait; }
            body { 
                visibility: hidden; 
                background: white;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
            .student-detail-container {
                visibility: visible;
                position: absolute;
                left: 0;
                top: 0;
                width: 100%;
                margin: 0;
                padding: 0;
                background: white;
                height: auto !important;
                display: block !important;
            }
            .student-detail-container * {
                visibility: visible;
            }
            aside, nav, .print\\:hidden, button:not(.print\\:show) {
                display: none !important;
            }
            .overflow-y-auto, .overflow-hidden, .h-screen, .h-full, .flex-1 {
                height: auto !important;
                overflow: visible !important;
                flex: none !important;
                width: 100% !important;
            }
            .student-content-area {
                padding-bottom: 0 !important;
                overflow: visible !important;
                display: block !important;
            }
            .bg-slate-50, .bg-indigo-50, .bg-emerald-50, .bg-amber-50 {
                background-color: white !important;
                border: 1px solid #e2e8f0 !important; 
            }
            .text-indigo-600, .text-emerald-600, .text-amber-600 {
                color: #000 !important;
            }
        }
      `}</style>
      
      {/* Compact Header */}
      <div className="sticky top-0 z-40 border-b border-slate-200 bg-white pb-2 print:static print:border-none">
        <div className="w-full overflow-x-auto rounded-xl border border-indigo-900/60 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 px-3 py-2 shadow-sm print:border-slate-300 print:bg-white">
            <div className="grid min-w-[1180px] grid-cols-[260px_1px_125px_1px_minmax(210px,1fr)_1px_500px] items-center gap-x-2 text-[12px] text-slate-300 print:text-slate-600">
                <div className="flex min-w-0 items-center gap-1.5">
                    <button onClick={() => onBack(currentStage)} className="shrink-0 rounded-full p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white print:hidden">
                        <ArrowLeft className="h-4 w-4" />
                    </button>
                    <h2 className="truncate text-lg font-bold text-white print:text-slate-800">{student.firstName} {student.lastName}</h2>
                    <button
                        onClick={() => openEditModal('contact')}
                        className="flex shrink-0 items-center justify-center rounded-md p-1.5 text-slate-400 transition-all hover:bg-white/10 hover:text-white print:hover:bg-slate-100 print:hover:text-indigo-600"
                        title="Düzenle"
                    >
                        <Edit2 className="h-4 w-4" />
                    </button>
                </div>
                <span className="h-5 w-px bg-white/15 print:bg-slate-200" />
                <span className="flex items-center gap-1.5 whitespace-nowrap font-bold text-slate-100 print:text-slate-800">
                    <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                    {formatPhone(student.phone) || <MissingProfileValue />}
                </span>
                <span className="h-5 w-px bg-white/15 print:bg-slate-200" />
                <span className="flex min-w-0 items-center gap-1.5 pl-6 font-bold text-slate-100 print:text-slate-800">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate">{student.email || <MissingProfileValue />}</span>
                </span>
                 <span className="h-5 w-px bg-white/15 print:hidden" />
                 <StudentAssignmentEditor
                  studentId={student.id}
                  branchId={student.branchId}
                  assignedUserId={student.assignedUserId}
                  representativeUserId={student.representativeUserId}
                  onAssigned={assignment => setStudent(previous => ({ ...previous, ...assignment }))}
                />

            </div>
            {(student.parentInfo?.fullName || student.parent2Info?.fullName) && (
                <div className="mt-2 flex min-w-[1180px] items-center gap-5 border-t border-white/10 pt-2 text-[11px] text-slate-200 print:border-slate-200 print:text-slate-700">
                    {[student.parentInfo, student.parent2Info].map((parent, index) => parent?.fullName ? (
                        <div key={index} className="flex min-w-0 items-center gap-2">
                            <Users className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-indigo-200 print:bg-indigo-50 print:text-indigo-600">Veli {index + 1}</span>
                            <span className="font-semibold text-white print:text-slate-800">{parent.relationship || 'Veli'}: {parent.fullName}</span>
                            {parent.phone && <span className="text-slate-300 print:text-slate-600">{formatPhone(parent.phone)}</span>}
                            {parent.email && <span className="max-w-[220px] truncate text-slate-300 print:text-slate-600">{parent.email}</span>}
                        </div>
                    ) : null)}
                </div>
            )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-stretch gap-3 border-b border-slate-200 pb-2 print:hidden">
        {renderInterestedProgramsCard()}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
            <div className="relative shrink-0">
              <select
                value={currentStage}
                onChange={(e) => handleStageChange(e.target.value as PipelineStage)}
                className={`h-7 appearance-none cursor-pointer rounded-md border border-transparent py-1 pl-2.5 pr-7 text-[11px] font-bold uppercase tracking-wider outline-none transition-all hover:brightness-95 ${
                  currentStage === PipelineStage.STUDENT ? 'bg-emerald-100 text-emerald-700 focus:ring-emerald-500' :
                  currentStage === PipelineStage.ENROLLMENT ? 'bg-purple-100 text-purple-700 focus:ring-purple-500' :
                  currentStage === PipelineStage.NOT_INTERESTED ? 'bg-slate-200 text-slate-700 focus:ring-slate-500' :
                  'bg-indigo-100 text-indigo-700 focus:ring-indigo-500'
                }`}
              >
                {Object.values(PipelineStage).filter(stage => stage !== PipelineStage.FOLLOW).map((stage) => <option key={stage} value={stage}>{stage}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50" />
            </div>
            {[
              { id: 'profile', label: 'Profil', icon: User, visible: true },
              { id: 'ai-advisor', label: 'AI Danışman', icon: BrainCircuit, visible: canUseAIAdvisor },
              { id: 'analysis', label: 'Analiz', icon: Sparkles, visible: currentStage === PipelineStage.ANALYSE || currentStage === PipelineStage.PROCESS },
              { id: 'application', label: 'Başvurular', icon: Globe, visible: canViewDocuments },
              { id: 'enrollment', label: 'Kabul & İşlem', icon: CheckCircle, visible: currentStage === PipelineStage.ENROLLMENT || currentStage === PipelineStage.STUDENT },
            ].filter(t => t.visible).map((tab) => (
                <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors ${activeTab === tab.id ? 'bg-indigo-100 text-indigo-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}
                >
                    <tab.icon className="h-3.5 w-3.5" />
                    {tab.label}
                </button>
            ))}
        </div>
      </div>

      {/* Content Area */}
      <div id="student-printable-area" className="flex flex-1 flex-col overflow-y-auto pr-2 pb-10 student-content-area">
        {activeTab === 'ai-advisor' && canUseAIAdvisor && (
          <AIAdvisorPanel key={student.id} student={student} profileNotes={profileNotes} profileNotesLoading={isLoadingProfileNotes} onFollowUpSaved={note => { if (currentStudentIdRef.current === note.studentId) { setProfileNotes(previous => [note, ...previous.filter(item => item.id !== note.id)]); setShowProfileNotes(true); } }} />
        )}
        {activeTab === 'profile' && (
          <div className="flex flex-col gap-4 animate-fade-in print:block print:space-y-6">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {currentStage === PipelineStage.PROCESS && <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveTab('application')}
                  onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setActiveTab('application');
                      }
                  }}
                  className={`flex min-h-[110px] h-full cursor-pointer flex-col rounded-2xl border p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${getProgressBg(documentStatus.percentage)} print:border-slate-300 print:bg-white`}
                  aria-label="Başvurular sayfasındaki belgelere git"
              >
                  <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                          <PieChart className={`h-5 w-5 ${getProgressColor(documentStatus.percentage).split(' ')[0]}`} />
                          <h3 className="font-bold text-slate-800">Evrak Durumu</h3>
                      </div>
                      <span className={`text-lg font-bold ${getProgressColor(documentStatus.percentage).split(' ')[0]}`}>{documentStatus.percentage}%</span>
                  </div>
                  <div className="mt-auto">
                      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                          <span>{documentStatus.completed} tamamlandı</span>
                          <span>{documentStatus.missing.length} eksik</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/60 print:border print:border-slate-200 print:bg-slate-100">
                          <div className={`h-2 rounded-full transition-all duration-500 ${getProgressColor(documentStatus.percentage).split(' ')[1]} print:bg-slate-600`} style={{ width: `${documentStatus.percentage}%` }} />
                      </div>
                  </div>
              </div>}
              {shouldShowProfileBox('citizenship') && <div>{renderCitizenshipCard()}</div>}
              {currentStage === PipelineStage.PROCESS && (() => {
                  const applications = student.applications || [];
                  const visibleApplications = applications.slice(0, 3);
                  const remainingApplicationCount = Math.max(0, applications.length - visibleApplications.length);
                  const getStatusClass = (status: ApplicationStatus) => status === 'Kabul'
                      ? 'bg-emerald-100 text-emerald-700'
                      : status === 'Red'
                          ? 'bg-rose-100 text-rose-700'
                          : status === 'Şartlı Kabul'
                              ? 'bg-amber-100 text-amber-700'
                              : status === 'Başvuru Aşamasında'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-indigo-100 text-indigo-700';
                  return (
                      <button
                          type="button"
                          onClick={() => setActiveTab('application')}
                          className="flex min-h-[156px] h-full flex-col rounded-2xl border border-violet-200 bg-violet-50/70 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md lg:col-span-3 print:border-slate-300 print:bg-white"
                      >
                          <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2">
                                  <GraduationCap className="h-5 w-5 text-violet-600" />
                                  <h3 className="font-bold text-slate-800">Başvurular</h3>
                              </div>
                              <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-bold text-violet-700">{student.applications?.length || 0}</span>
                          </div>
                          {visibleApplications.length > 0 ? (
                              <div className="mt-3 grid flex-1 grid-cols-1 gap-2 sm:grid-cols-3">
                                  {visibleApplications.map(application => {
                                      const university = allUniversities.find((item: any) => item.name === application.universityName);
                                      return (
                                          <div key={application.id} className="flex min-w-0 flex-col rounded-xl border border-violet-100 bg-white/80 p-2.5">
                                              <div className="flex min-h-12 items-center gap-2">
                                                  <div className="flex h-10 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
                                                      {university?.logo ? <img src={university.logo} alt="" className="h-full w-full object-contain" /> : <GraduationCap className="h-5 w-5 text-violet-300" />}
                                                  </div>
                                                  <p className="line-clamp-2 min-w-0 text-xs font-bold leading-4 text-slate-800" title={application.universityName}>{application.universityName}</p>
                                              </div>
                                              <span className={`mt-2 line-clamp-2 min-h-8 rounded-lg px-2 py-1 text-center text-[9px] font-bold leading-3 ${getStatusClass(application.status)}`}>
                                                  {getApplicationStatusLabel(application.status)}
                                              </span>
                                          </div>
                                      );
                                  })}
                                  {remainingApplicationCount > 0 && (
                                      <span className="col-span-full justify-self-end rounded-full bg-violet-100 px-2.5 py-1 text-[10px] font-black text-violet-700">+{remainingApplicationCount} okul</span>
                                  )}
                              </div>
                          ) : (
                              <div className="flex flex-1 items-center justify-center text-sm text-violet-500">Henüz okul başvurusu yok.</div>
                          )}
                      </button>
                  );
              })()}
          </div>
          {currentStage !== PipelineStage.PROCESS && <div ref={universityOffersRef} className="overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/60 shadow-sm">
              <div className="flex flex-col gap-3 border-b border-emerald-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-emerald-600" />
                      <h3 className="font-black uppercase tracking-wider text-emerald-900">Üniversite Önerileri</h3>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-emerald-700">{universityOffers.length}</span>
                  </div>
                  <button
                      type="button"
                      onClick={() => setShowProfileDepartmentResearch(previous => !previous)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white transition hover:bg-indigo-700 print:hidden"
                  >
                      <Search className="h-4 w-4" /> Bölüm Araştır
                      <ChevronDown className={`h-4 w-4 transition-transform ${showProfileDepartmentResearch ? 'rotate-180' : ''}`} />
                  </button>
              </div>
              {universityOffers.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
                      {universityOffers.slice(0, 6).map(offer => {
                          const university = allUniversities.find((item: any) => item.name === offer.universityName);
                          const country = offer.country || university?.countries?.[0] || '';
                          const countryCode = getCountryCode(country);
                          return <div key={offer.id} className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
                              <div className="flex items-center gap-4 p-4">
                                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white p-2 shadow-sm">
                                      {university?.logo ? <img src={university.logo} alt="" className="h-full w-full object-contain" /> : <GraduationCap className="h-8 w-8 text-slate-300" />}
                                  </div>
                                  <div className="min-w-0">
                                      <p className="line-clamp-2 text-sm font-black leading-5 text-slate-900" title={offer.universityName}>{offer.universityName}</p>
                                      {country && <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-1 text-[10px] font-black text-indigo-600">
                                          {countryCode && <img src={`https://flagcdn.com/w20/${countryCode.toLowerCase()}.png`} alt="" className="h-3 w-4 rounded-sm object-cover" />}{country}
                                      </span>}
                                  </div>
                              </div>
                              <div className="border-t border-slate-100 bg-slate-50/60 p-4">
                                  <p className="text-[10px] font-black uppercase tracking-widest text-indigo-500">Seçilen Bölüm</p>
                                  {offer.programLink ? <a href={offer.programLink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-black text-slate-900 hover:text-indigo-600 hover:underline">{offer.programName}<ExternalLink className="h-3 w-3" /></a> : <p className="mt-1 text-xs font-black text-slate-900">{offer.programName}</p>}
                                  <div className="mt-3 flex flex-wrap gap-1.5">
                                      <span className="rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-bold text-indigo-600">{offer.programType || 'Bachelor'}</span>
                                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">Yıllık Yaklaşık Ücret: {offer.tuitionRange || 'Belirtilmedi'}</span>
                                  </div>
                              </div>
                          </div>;
                      })}
                      {universityOffers.length > 6 && <span className="self-center text-xs font-black text-emerald-700">+{universityOffers.length - 6} öneri</span>}
                  </div>
              ) : (
                  <div className="p-5 text-sm font-semibold text-emerald-800/70">Henüz üniversite önerisi eklenmedi. Uygun bölümleri araştırarak seçim yapabilirsiniz.</div>
              )}
              {showProfileDepartmentResearch && renderProfileDepartmentResearch()}
          </div>}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-6 print:block print:space-y-6">
            
            <div className="contents">
                 {/* Academic Info */}
                 <div className="order-1 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/70 shadow-sm xl:col-span-3 print:border-slate-300 print:bg-white print:shadow-none">
                  {shouldShowProfileBox('academic') && <div className="p-6">
                    <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <GraduationCap className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Akademik Bilgiler</h3>
                        </div>
                        <button
                            onClick={() => openEditModal('academic')}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all print:hidden"
                            title="Düzenle"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="flex flex-col gap-5">
                        <div className="flex flex-col gap-1.5">
                            <label className="block text-xs font-medium text-slate-500 uppercase mb-1">Eğitim Durumu</label>
                            <div className="flex flex-wrap items-center gap-1 text-base font-medium text-slate-800">
                                {(() => {
                                    const statusMap: Record<string, string> = {
                                        'Primary': 'İlköğretim',
                                        'High School': 'Lise',
                                        'University': 'Üniversite',
                                        'Master': 'Yüksek Lisans',
                                        'Graduate': 'Mezun'
                                    };
                                    return statusMap[student.educationStatus || ''] || student.educationStatus || <MissingProfileValue />;
                                })()}
                                {student.schoolName && (
                                    <>
                                        <span className="mx-1">&nbsp;&nbsp;</span>
                                        {student.schoolName}
                                    </>
                                )}
                                {student.currentGrade && (
                                    <>
                                        <span className="mx-1">&nbsp;&nbsp;</span>
                                        {student.currentGrade}
                                    </>
                                )}
                                {student.analysis?.academic?.educationField && (
                                    <>
                                        <span className="mx-1">&nbsp;&nbsp;</span>
                                        {student.analysis.academic.educationField}
                                    </>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 text-[15px] text-slate-600">
                                <span>Yaklaşık Not Ortalaması: <strong className="text-slate-800">{student.analysis?.academic?.gpa || <MissingProfileValue />}</strong></span>
                            </div>
                        </div>
                        {student.analysis?.academic?.academicNotes?.trim() && (
                            <div className="col-span-2">
                                <label className="mb-1 block text-xs font-medium uppercase text-slate-500">Akademik Notlar</label>
                                <p className="break-words text-base font-medium text-slate-800">{student.analysis.academic.academicNotes}</p>
                            </div>
                        )}
                    </div>
                </div>}

                {shouldShowProfileBox('exams') && hasAcademicExams && <div className="border-t border-slate-100 p-6">
                    <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <FileText className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Sınavlar</h3>
                        </div>
                    </div>

                    <div className="space-y-4">
                            {Object.entries(student.analysis.academic.exams as Record<string, ExamDetails>).map(([examName, details]) => {
                                if (!details.selected) return null;
                                return (
                                    <div key={examName} className="bg-slate-50 p-3.5 rounded-xl border border-slate-100 print:bg-white print:border-slate-300">
                                        <div className="flex justify-between items-start">
                                            <span className="font-bold text-slate-700">{examName}</span>
                                            {examName !== 'AP' && examName !== 'IB' && (
                                                <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${details.status === 'Taken' ? 'bg-emerald-100 text-emerald-700 print:bg-emerald-50 print:border print:border-emerald-200' : 'bg-amber-100 text-amber-700 print:bg-amber-50 print:border print:border-amber-200'}`}>
                                                    {details.status === 'Taken' ? 'Girdi' : 'Hazırlanıyor'}
                                                </span>
                                            )}
                                        </div>
                                        
                                        {examName === 'AP' ? (
                                            <div className="mt-2.5 pt-2.5 border-t border-slate-200/60 space-y-2">
                                                {(details.apSubjects?.length ? details.apSubjects : (details.subject ? [{ subject: details.subject, status: details.status || '', grade: '' }] : [])).map((sub, idx) => sub.subject && (
                                                    <div key={idx} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-100 shadow-sm gap-2">
                                                        <span className="text-xs font-bold text-slate-700 flex-1">{sub.subject}</span>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            {sub.grade && (
                                                                <span className="text-[10px] px-2 py-0.5 rounded font-bold border bg-slate-50 text-slate-600 border-slate-200">
                                                                    {sub.grade}
                                                                </span>
                                                            )}
                                                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${sub.status === 'Hazırlanıyor' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                                                {sub.status || '-'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : examName === 'IB' ? (
                                            <div className="mt-2.5 pt-2.5 border-t border-slate-200/60 space-y-2">
                                                {(details.ibSubjects?.length ? details.ibSubjects : []).map((sub, idx) => sub.subject && (
                                                    <div key={idx} className="flex justify-between items-center bg-white p-2 rounded-lg border border-slate-100 shadow-sm gap-2">
                                                        <span className="text-xs font-bold text-slate-700 flex-1 min-w-0 truncate">{sub.subject.replace(/^IB /, '')}</span>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            {sub.level && (
                                                                <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${sub.level === 'HL' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                                                                    {sub.level}
                                                                </span>
                                                            )}
                                                            {sub.status && (
                                                                <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${sub.status === 'Hazırlanıyor' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                                                    {sub.status}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                                <div className="mt-2.5 pt-2.5 border-t border-slate-200/60 grid grid-cols-2 gap-y-2.5 gap-x-2">
                                                    {details.subject && (
                                                        <div className="col-span-2">
                                                            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-wider mb-0.5">Branş / Konu</p>
                                                            <p className="text-xs font-medium text-slate-800">{details.subject}</p>
                                                        </div>
                                                    )}
                                                    {details.date && (
                                                        <div>
                                                            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-wider mb-0.5">Tarih</p>
                                                            <p className="text-xs font-medium text-slate-800">{formatExamDate(details.date)}</p>
                                                        </div>
                                                    )}
                                                    {details.score && (
                                                        <div>
                                                            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-wider mb-0.5">Alınan Skor / Hedef</p>
                                                            <p className="text-xs font-bold text-indigo-600">{details.score}</p>
                                                        </div>
                                                    )}
                                                    {details.notes && (
                                                        <div className="col-span-2">
                                                            <p className="text-[10px] uppercase text-slate-400 font-bold tracking-wider mb-0.5">Not / Detay</p>
                                                            <p className="text-xs text-slate-700 mt-1 whitespace-pre-line">{details.notes}</p>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        }
                                    </div>
                                )
                            })}
                    </div>
                </div>}


                {shouldShowProfileBox('language') && <div className="border-t border-amber-200 bg-amber-50/70 p-6 print:bg-white">
                     <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <Globe className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Dil Yeterliliği</h3>
                        </div>
                        <button
                            onClick={() => openEditModal('language')}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all print:hidden"
                            title="Düzenle"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-4">

                        {student.analysis?.language?.hasTakenExam ? (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className={`p-3 rounded-lg border print:bg-white print:border-slate-300 ${isExamExpired(student.analysis.language.pastExamDate) ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
                                    <p className={`text-[10px] font-bold uppercase mb-1 print:text-slate-600 ${isExamExpired(student.analysis.language.pastExamDate) ? 'text-red-600' : 'text-emerald-600'}`}>Sınav 1</p>
                                    <p className={`text-sm font-bold print:text-black ${isExamExpired(student.analysis.language.pastExamDate) ? 'text-red-800' : 'text-emerald-800'}`}>{formatLanguageExamResult(student.analysis.language.examType, student.analysis.language.examScore, student.analysis.language.examOtherNote)}</p>
                                    <p className={`text-xs mt-1 print:text-slate-500 ${isExamExpired(student.analysis.language.pastExamDate) ? 'text-red-600' : 'text-emerald-600'}`}>{formatExamDate(student.analysis.language.pastExamDate)} {isExamExpired(student.analysis.language.pastExamDate) && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-black text-red-700">Süresi Doldu</span>}</p>
                                </div>
                                {(student.analysis.language.examType2 || student.analysis.language.examScore2 || student.analysis.language.pastExamDate2) && (
                                    <div className={`p-3 rounded-lg border print:bg-white print:border-slate-300 ${isExamExpired(student.analysis.language.pastExamDate2) ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
                                        <p className={`text-[10px] font-bold uppercase mb-1 print:text-slate-600 ${isExamExpired(student.analysis.language.pastExamDate2) ? 'text-red-600' : 'text-emerald-600'}`}>Sınav 2</p>
                                        <p className={`text-sm font-bold print:text-black ${isExamExpired(student.analysis.language.pastExamDate2) ? 'text-red-800' : 'text-emerald-800'}`}>{formatLanguageExamResult(student.analysis.language.examType2, student.analysis.language.examScore2, student.analysis.language.examOtherNote2)}</p>
                                        <p className={`text-xs mt-1 print:text-slate-500 ${isExamExpired(student.analysis.language.pastExamDate2) ? 'text-red-600' : 'text-emerald-600'}`}>{formatExamDate(student.analysis.language.pastExamDate2)} {isExamExpired(student.analysis.language.pastExamDate2) && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-black text-red-700">Süresi Doldu</span>}</p>
                                    </div>
                                )}
                                {(student.analysis.language.examType3 || student.analysis.language.examScore3 || student.analysis.language.pastExamDate3) && (
                                    <div className={`p-3 rounded-lg border print:bg-white print:border-slate-300 ${isExamExpired(student.analysis.language.pastExamDate3) ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-100'}`}>
                                        <p className={`text-[10px] font-bold uppercase mb-1 print:text-slate-600 ${isExamExpired(student.analysis.language.pastExamDate3) ? 'text-red-600' : 'text-emerald-600'}`}>Sınav 3</p>
                                        <p className={`text-sm font-bold print:text-black ${isExamExpired(student.analysis.language.pastExamDate3) ? 'text-red-800' : 'text-emerald-800'}`}>{formatLanguageExamResult(student.analysis.language.examType3, student.analysis.language.examScore3, student.analysis.language.examOtherNote3)}</p>
                                        <p className={`text-xs mt-1 print:text-slate-500 ${isExamExpired(student.analysis.language.pastExamDate3) ? 'text-red-600' : 'text-emerald-600'}`}>{formatExamDate(student.analysis.language.pastExamDate3)} {isExamExpired(student.analysis.language.pastExamDate3) && <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-black text-red-700">Süresi Doldu</span>}</p>
                                    </div>
                                )}
                            </div>
                        ) : (
                             <div className="flex items-center gap-2">
                                 <label className="text-xs font-medium text-slate-500 uppercase">Tahmini Seviye</label>
                                 <span className={`inline-block px-3 py-1.5 font-bold rounded-lg border shadow-sm transition-all ${getLanguageLevelColor(student.analysis?.language?.estimatedLevel)}`}>
                                     {student.analysis?.language?.estimatedLevel || '-'}
                                 </span>
                             </div>
                        )}

                        {student.analysis?.language?.otherLanguages && student.analysis.language.otherLanguages.length > 0 && (
                            <div className="mt-4 pb-2">
                                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Bildiğin Farklı Diller</p>
                                <div className="flex flex-wrap gap-2">
                                    {student.analysis.language.otherLanguages.map((lang, i) => (
                                        <div key={i} className="flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl shadow-sm hover:shadow-indigo-500/5 transition-all group">
                                            <div className="p-1.5 bg-slate-50 rounded-lg group-hover:bg-indigo-50 transition-colors">
                                                <Globe className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500" />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">DİL</span>
                                                <span className="text-sm font-bold text-slate-700 leading-none">{lang.language}</span>
                                            </div>
                                            <div className="w-px h-6 bg-slate-100 mx-1" />
                                            <div className="flex flex-col text-right">
                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">SEVİYE</span>
                                                <span className="text-xs font-extrabold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md leading-none">{lang.level}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {student.analysis?.language?.isPreparingForExam && (
                            <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 mt-2">
                                <p className="text-[10px] font-bold text-slate-400 uppercase mb-2 text-indigo-600">Sınav Hazırlığı</p>
                                <div className="flex flex-wrap gap-4">
                                    {student.analysis.language.targetExam && (
                                        <div>
                                             <div className="flex items-baseline gap-2">
                                                 <p className="text-[10px] text-slate-500 uppercase">Hedeflenen Sınav</p>
                                                 <p className="text-sm font-bold text-slate-800">{student.analysis.language.targetExam}</p>
                                             </div>
                                             {student.analysis.language.recommendedLatestExamMonth && (
                                                 <div className="mt-2 flex items-baseline gap-2">
                                                     <p className="text-[10px] text-slate-500 uppercase">Tavsiye Edilen En Geç Sınav Tarihi</p>
                                                     <p className="text-sm font-bold text-slate-800">{student.analysis.language.recommendedLatestExamMonth}</p>
                                                 </div>
                                             )}
                                             {student.analysis.language.preparationNotes?.trim() && (
                                                <div className="mt-3 rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-md shadow-yellow-200/60">
                                                    <p className="text-sm font-black uppercase tracking-widest text-amber-700">Hazırlık Notları</p>
                                                    <p className="mt-1 text-base italic leading-relaxed text-amber-950">{student.analysis.language.preparationNotes}</p>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {student.analysis?.language?.languageNotes && (
                            <div className="bg-indigo-50/30 p-4 rounded-xl border border-indigo-100/50 mt-2">
                                <p className="text-[10px] font-bold text-indigo-400 uppercase mb-1">Dil Yeterliliği Notları</p>
                                <p className="text-xs text-indigo-900 leading-relaxed">{student.analysis.language.languageNotes}</p>
                            </div>
                        )}

                        {student.analysis?.language?.wantsTutoring && (
                            <div className="p-4 bg-violet-50 border border-violet-100 rounded-xl flex items-start gap-3 print:bg-white print:border-slate-300 shadow-sm ring-1 ring-violet-500/10">
                                <div className="p-1.5 bg-white rounded-lg shadow-sm text-violet-600">
                                    <Sparkles className="w-4 h-4" />
                                </div>
                                <div className="flex-1">
                                     <p className="text-sm text-violet-900 font-bold leading-tight">Deneme Sınavına Katılmak ve Özel Ders istiyor</p>
                                 </div>
                            </div>
                        )}
                    </div>
                </div>}
                </div>

                {/* Preferences */}
                {shouldShowProfileBox('preferences') && <div className="order-2 rounded-2xl border border-blue-200 bg-blue-50/70 p-6 shadow-sm xl:col-span-3 print:border print:border-slate-300 print:bg-white print:shadow-none">
                     <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <BookOpen className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Akademik Eğitim Tercihleri</h3>
                        </div>
                        <button 
                            onClick={() => openEditModal('preferences')}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all print:hidden"
                            title="Düzenle"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div>
                            <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Bölüm Tercihleri</label>
                            <div className="space-y-2.5">
                                {student.analysis?.preferences?.program1 ? (
                                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-700 flex items-center gap-3 print:bg-transparent print:border-slate-300">
                                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold shadow-sm">1</div>
                                         <div className="flex flex-col">
                                             <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-tight">1. Tercih</span>
                                             <span className="font-medium">{student.analysis.preferences.program1}</span>
                                             {student.analysis.preferences.program1Note && (
                                                 <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">{student.analysis.preferences.program1Note}</p>
                                             )}
                                         </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 italic">Bölüm tercihi girilmedi.</p>
                                )}
                                 {student.analysis?.preferences?.program2 && (
                                    <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 text-sm text-slate-700 flex items-center gap-3 print:bg-transparent print:border-slate-300">
                                        <div className="w-6 h-6 rounded-lg bg-slate-400 text-white flex items-center justify-center text-[10px] font-bold shadow-sm">2</div>
                                         <div className="flex flex-col">
                                             <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">2. Tercih</span>
                                             <span className="font-medium">{student.analysis.preferences.program2}</span>
                                             {student.analysis.preferences.program2Note && (
                                                 <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">{student.analysis.preferences.program2Note}</p>
                                             )}
                                         </div>
                                     </div>
                                 )}
                             </div>
                         </div>
                         <div>
                              <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Ülke Tercihleri</label>
                              <div className="grid grid-cols-1 gap-2.5">
                                  {[1, 2, 3].map(index => {
                                      const country = (student.analysis?.preferences as any)?.[`country${index}`] as string | undefined;
                                      if (!country) return null;

                                      return (
                                          <div key={index} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 shadow-sm print:border-slate-300 print:shadow-none">
                                              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50">
                                                  {getCountryCode(country) ? (
                                                      <img src={`https://flagcdn.com/w40/${getCountryCode(country)}.png`} className="h-full w-full object-cover" alt={country} />
                                                  ) : (
                                                      <span className="text-xl">{getFlagEmoji(country)}</span>
                                                  )}
                                              </div>
                                              <div className="min-w-0 flex-1">
                                                  <span className="block text-[10px] font-bold uppercase text-slate-400">{index}. Ülke</span>
                                                  <span className="block truncate font-bold">{country}</span>
                                              </div>
                                          </div>
                                      );
                                  })}
                                  {!student.analysis?.preferences?.country1 && <p className="text-xs text-slate-400 italic">Ülke tercihi girilmedi.</p>}
                              </div>
                         </div>
                         {(() => {
                             const decisionStatus = student.analysis?.preferences?.departmentDecisionStatus
                                 || (student.analysis?.preferences?.isUndecidedAboutDepartment ? 'undecided' : undefined);
                             if (!decisionStatus) return null;

                             const decisionLabel = decisionStatus === 'undecided'
                                 ? 'Bölüm Konusunda Kararsız'
                                 : decisionStatus === 'exploring'
                                     ? 'Farklı Bölüm Fikirlerini Araştırabilir'
                                     : 'Bölüm Seçiminde Kararlı';

                             return (
                                 <div className={`rounded-xl border p-3.5 text-sm md:col-span-2 ${decisionStatus === 'decided' ? 'border-blue-200 bg-blue-50 text-blue-900' : 'border-violet-200 bg-violet-50 text-violet-900'}`}>
                                     <div className="flex items-center gap-2 font-bold">
                                         <Sparkles className={`h-4 w-4 ${decisionStatus === 'decided' ? 'text-blue-600' : 'text-violet-600'}`} />
                                         {decisionLabel}
                                     </div>
                                     <div className="mt-3 w-full rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-md shadow-yellow-200/60">
                                         <p className="text-sm font-black uppercase tracking-widest text-amber-700">Danışman Notu</p>
                                         <p className="mt-1 text-base italic leading-relaxed text-amber-950">
                                             {decisionStatus === 'decided' ? DEPARTMENT_DECIDED_RECOMMENDATION : DEPARTMENT_COACHING_RECOMMENDATION}
                                         </p>
                                     </div>
                                 </div>
                             );
                         })()}
                    </div>
                    {shouldShowProfileBox('budget') && (
                        <div className="mt-6 flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                            <div>
                                <label className="mb-1 block text-xs font-bold uppercase tracking-widest text-slate-400">Yıllık Bütçe Aralığı</label>
                                <p className="text-base font-bold text-slate-800">
                                    {student.analysis?.budget?.range || student.analysis?.budget?.ranges?.join(', ') || '-'}
                                </p>
                            </div>
                            <button
                                onClick={() => openEditModal('budget')}
                                className="rounded-lg p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-indigo-600 print:hidden"
                                title="Bütçe aralığını düzenle"
                            >
                                <Edit2 className="h-4 w-4" />
                            </button>
                        </div>
                    )}
                     {student.analysis?.preferences?.countryPreferenceNote && (
                         <div className="mt-6 pt-4 border-t border-slate-100">
                             <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Ülke Tercihi Notu</label>
                             <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{student.analysis.preferences.countryPreferenceNote}</p>
                         </div>
                     )}
                </div>}

                {showLanguageEducationProfileBox && <div className="order-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 xl:col-span-6 print:border print:border-slate-300 print:shadow-none">
                     <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <Globe className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Dil Eğitimi Tercihleri</h3>
                        </div>
                        <button 
                            onClick={() => openEditModal('languageProgramPreference')}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all print:hidden"
                            title="Düzenle"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <DisplayField label="Dil Eğitimi Program Tipi" value={student.analysis?.languageProgramPreference?.preferredProgramType} />
                        <DisplayField label="Ülke Seçimi" value={student.analysis?.languageProgramPreference?.preferredCountry} />
                        <DisplayField label="Süre Aralığı" value={student.analysis?.languageProgramPreference?.duration} />
                        <DisplayField label="Hafta Sayısı" value={student.analysis?.languageProgramPreference?.weekCount ? `${student.analysis.languageProgramPreference.weekCount} hafta` : undefined} />
                        <DisplayField label="Başlangıç Tarihi" value={formatExamDate(student.analysis?.languageProgramPreference?.startDate)} />
                        <DisplayField label="Notlar" value={student.analysis?.languageProgramPreference?.notes} fullWidth />
                    </div>
                </div>}
            </div>

            <div className="contents">
                {/* Social Activities */}
                {shouldShowProfileBox('social') && <div className="order-5 rounded-2xl border border-rose-200 bg-rose-50/70 p-6 shadow-sm xl:col-span-3 print:border print:border-slate-300 print:bg-white print:shadow-none">
                    <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            <Activity className="w-5 h-5 text-indigo-600 print:text-black" />
                            <h3 className="font-bold text-slate-800">Sosyal Faaliyetler</h3>
                        </div>
                        <button 
                            onClick={() => openEditModal('social')}
                            className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-all print:hidden"
                            title="Düzenle"
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>

                    </div>
                 <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-4">
                            <DisplayField label="Spor" value={student.analysis?.social?.sports} />
                            <DisplayField label="Sanat" value={student.analysis?.social?.arts} />
                        </div>
                        <div className="space-y-4">
                            <DisplayField label="Sosyal Çalışmalar" value={student.analysis?.social?.socialWork} />
                            <DisplayField label="Projeler" value={student.analysis?.social?.projects} />
                        </div>
                    </div>
                </div>}

            </div>

          </div>

          <div className="order-first">
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm print:border-slate-300 print:shadow-none">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-indigo-600 print:text-black" />
                  <h3 className="font-bold text-slate-800">Notlar</h3>
                  <button type="button" onClick={() => setNewProfileNoteType('reminder')} className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition print:hidden ${newProfileNoteType === 'reminder' ? 'border-amber-300 bg-amber-100 text-amber-800' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>
                    <Calendar className="mr-1.5 inline h-3.5 w-3.5" /> Hatırlatma Notu
                  </button>
                  <button type="button" onClick={() => setNewProfileNoteType('information')} className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition print:hidden ${newProfileNoteType === 'information' ? 'border-sky-300 bg-sky-100 text-sky-800' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>
                    <MessageCircle className="mr-1.5 inline h-3.5 w-3.5" /> Bilgi Notu
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-700">
                    {profileNotes.filter(note => note.noteType === 'reminder' && !note.completed).length} tamamlanmamış
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowArchivedProfileNotes(previous => !previous);
                      setShowProfileNotes(true);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition print:hidden ${showArchivedProfileNotes ? 'border-slate-400 bg-slate-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> Arşiv ({profileNotes.filter(note => note.completed).length})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileNotes(previous => !previous)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 print:hidden"
                  title={showProfileNotes ? 'Notları gizle' : 'Notları göster'}
                  aria-label={showProfileNotes ? 'Notları gizle' : 'Notları göster'}
                >
                  <ChevronDown className={`h-5 w-5 transition-transform ${showProfileNotes ? 'rotate-180' : ''}`} />
                </button>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <textarea
                  value={newProfileNote}
                  onChange={(event) => setNewProfileNote(event.target.value)}
                  rows={1}
                  maxLength={2000}
                  disabled={isSavingProfileNote}
                  className="min-w-0 flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-wait disabled:opacity-60"
                  placeholder={newProfileNoteType === 'reminder' ? 'Hatırlatma notunu yazın...' : 'Bilgi notunu yazın...'}
                />
                {newProfileNoteType === 'reminder' && (
                  <input aria-label="Hatırlatma tarihi" type="date" value={reminderDateInput} onChange={(event) => setReminderDateInput(event.target.value)} disabled={isSavingReminderDate} className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 text-sm font-semibold text-slate-700 outline-none focus:border-indigo-400" />
                )}
                <button type="button" onClick={() => void handleSaveNotesSection()} disabled={isLoadingProfileNotes || isSavingReminderDate || isSavingProfileNote || pendingProfileNoteId !== null || (!newProfileNote.trim() && (newProfileNoteType !== 'reminder' || reminderDateInput === (student.reminderDate || '')))} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {isSavingReminderDate || isSavingProfileNote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Kaydet
                </button>
              </div>
              {profileNoteError && <p className="mt-1.5 text-xs font-semibold text-rose-600">{profileNoteError}</p>}

              {showProfileNotes && (isLoadingProfileNotes ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin text-indigo-500" /> Notlar yükleniyor...</div>
              ) : visibleProfileNotes.length > 0 ? (
                <div className="mt-3 max-h-52 space-y-2 overflow-y-auto border-t border-slate-100 pt-3 pr-1">
                  {visibleProfileNotes.map(note => (
                    <div key={note.id} className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 print:bg-white">
                      <button type="button" onClick={() => void handleSetProfileNoteCompleted(note.id, !note.completed)} disabled={pendingProfileNoteId !== null || isSavingProfileNote} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 print:hidden ${note.completed ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-white text-amber-700 hover:bg-amber-50'}`}>
                        {pendingProfileNoteId === note.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : note.completed ? <CheckCircle className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
                        {note.completed ? (note.noteType === 'information' ? 'Arşivden Çıkar' : 'Yeniden Aç') : (note.noteType === 'information' ? 'Arşivle' : 'Tamamla')}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2">
                          <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${note.noteType === 'reminder' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}`}>{note.noteType === 'reminder' ? 'Hatırlatma' : 'Bilgi'}</span>
                        </div>
                        <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${note.noteType === 'reminder' && note.completed ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{note.text}</p>
                        <p className="mt-1.5 text-[11px] font-medium text-slate-400">{formatNoteDateTime(note.createdAt)} - {note.authorName}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 border-t border-slate-100 pt-3 text-sm italic text-slate-400">{showArchivedProfileNotes ? 'Arşivlenmiş not bulunmuyor.' : 'Henüz aktif not girilmedi.'}</p>)}
            </div>
          </div>
          </div>
        )}

        {activeTab === 'application' && canViewDocuments && (
            <div className="order-2 mt-6 animate-fade-in">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-slate-300 print:shadow-none">
                    <div className="mb-5 flex items-center justify-between gap-3 overflow-x-auto pb-1">
                        <h3 className="shrink-0 font-bold text-slate-800">Başvuru İçin Gerekli Belgeler</h3>
                        <div className="flex shrink-0 items-center gap-2 print:hidden">
                                <button
                                    type="button"
                                    onClick={() => void handleViewAllDocumentsAsPdf()}
                                    disabled={isGeneratingDocumentsPdf || studentDocuments.length === 0}
                                    title="Tüm belgeleri PDF olarak görüntüle"
                                    aria-label="Tüm belgeleri PDF olarak görüntüle"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {isGeneratingDocumentsPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowAdditionalDocumentPicker(previous => !previous)}
                                    title="Ek belge ekle"
                                    aria-label="Ek belge ekle"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 transition-colors hover:bg-amber-100"
                                >
                                    <Plus className="h-4 w-4" />
                                </button>
                                {googleDriveFolderId ? (
                                    <a
                                        href={`https://drive.google.com/drive/folders/${encodeURIComponent(googleDriveFolderId)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        title="Öğrencinin Drive klasörünü aç"
                                        aria-label="Öğrencinin Drive klasörünü aç"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100"
                                    >
                                        <FolderOpen className="h-4 w-4" />
                                    </a>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        title="Drive klasörü ilk belge yüklendikten sonra oluşur"
                                        aria-label="Drive klasörü henüz oluşmadı"
                                        className="inline-flex h-9 w-9 cursor-not-allowed items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-300"
                                    >
                                        <FolderOpen className="h-4 w-4" />
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setShowWhatsAppDocumentList(previous => !previous)}
                                    disabled={documentStatus.definitions.length === 0}
                                    title="WhatsApp belge listesini aç"
                                    aria-label="WhatsApp belge listesini aç"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-600 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
                                        <path d="M12.04 2a9.84 9.84 0 0 0-8.52 14.76L2 22l5.38-1.41A9.96 9.96 0 1 0 12.04 2Zm0 17.92a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-3.19.84.85-3.11-.2-.32a8.08 8.08 0 1 1 6.97 3.9Zm4.43-6.06c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.95-1.2a7.31 7.31 0 0 1-1.35-1.68c-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.39 1.37.5.58.18 1.1.16 1.51.1.46-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
                                    </svg>
                                </button>
                                <span title={`${documentStatus.completed} belge tamamlandı`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 text-xs font-bold text-emerald-700">
                                    <CheckCircle className="h-4 w-4" /> {documentStatus.completed}
                                </span>
                                <span title={`${documentStatus.missing.length} belge eksik`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-50 px-2.5 text-xs font-bold text-rose-700">
                                    <CircleX className="h-4 w-4" /> {documentStatus.missing.length}
                                </span>
                        </div>
                    </div>
                    {showWhatsAppDocumentList && (
                        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 print:hidden">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h4 className="text-sm font-black text-slate-800">WhatsApp Belge Listesi</h4>
                                    <p className="mt-0.5 text-xs text-slate-500">Listeyi kopyalayıp istediğiniz görüşmeye yapıştırabilirsiniz.</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void navigator.clipboard.writeText(whatsAppDocumentMessage)}
                                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                                    >
                                        <Copy className="h-4 w-4" /> Listeyi Kopyala
                                    </button>
                                    <button type="button" onClick={() => setShowWhatsAppDocumentList(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="WhatsApp belge listesini kapat">
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>
                            <div className="space-y-2 rounded-xl border border-emerald-100 bg-white p-3">
                                {documentStatus.definitions.map(document => {
                                    const isUploaded = studentDocuments.some(uploaded => uploaded.documentTypeId === document.id && uploaded.status !== 'archived');
                                    return (
                                        <div key={document.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-700">
                                            {isUploaded
                                                ? <CheckCircle className="h-5 w-5 shrink-0 text-emerald-600" />
                                                : <CircleX className="h-5 w-5 shrink-0 text-rose-600" />}
                                            <span>{document.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                    {showAdditionalDocumentPicker && (
                        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 print:hidden">
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <div>
                                    <h4 className="text-sm font-black text-slate-800">Eklenebilecek Belgeler</h4>
                                    <p className="mt-0.5 text-xs text-slate-500">Ek Liste belgelerini veya daha önce listeden kaldırdığınız Genel Liste belgelerini yeniden ekleyin.</p>
                                </div>
                                <button type="button" onClick={() => setShowAdditionalDocumentPicker(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="Ek belge listesini kapat">
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            {documentStatus.available.length > 0 ? (
                                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {documentStatus.available.map(document => (
                                        <button
                                            key={document.id}
                                            type="button"
                                            disabled={savingDocumentRequirementId !== null}
                                            onClick={() => void updateDocumentVisibility(document.id, true)}
                                            className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-left transition hover:border-amber-300 hover:bg-amber-50 disabled:cursor-wait disabled:opacity-60"
                                        >
                                            <span className="min-w-0">
                                                <span className="block truncate text-xs font-bold text-slate-700">{document.label}</span>
                                                <span className="mt-0.5 block text-[10px] font-semibold text-slate-400">{document.listType === 'general' ? 'Genel Liste' : 'Ek Liste'}</span>
                                            </span>
                                            {savingDocumentRequirementId === document.id ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-600" /> : <Plus className="h-4 w-4 shrink-0 text-amber-600" />}
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="rounded-xl border border-dashed border-amber-200 bg-white/70 p-4 text-center text-xs text-slate-500">Eklenebilecek başka belge bulunmuyor.</p>
                            )}
                        </div>
                    )}
                    <div className="space-y-3">
                        {documentStatus.definitions.map(req => {
                            const savedNote = student.analysis?.documentRequirementNotes?.[req.id] || '';
                            const currentNote = documentRequirementNotes[req.id] || '';

                            return (
                                <div key={req.id} className="space-y-2">
                                 <DocumentUploadField
                                     documentTypeId={req.id}
                                    label={req.label}
                                     description={req.description}
                                     documents={studentDocuments}
                                      headerLeadingAccessory={(
                                          <button
                                              type="button"
                                              disabled={savingDocumentRequirementId !== null}
                                              onClick={() => {
                                                  if (window.confirm(`${req.label} belge listesinden kaldırılsın mı? Yüklenmiş dosyalar silinmeyecektir.`)) {
                                                      void updateDocumentVisibility(req.id, false);
                                                  }
                                              }}
                                              title="Belgeyi listeden kaldır"
                                              aria-label={`${req.label} belgesini listeden kaldır`}
                                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 transition hover:bg-rose-100 disabled:cursor-wait disabled:opacity-60"
                                          >
                                              {savingDocumentRequirementId === req.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                          </button>
                                      )}
                                      headerAccessory={(
                                         <div className="flex items-center gap-2">
                                           <button
                                              type="button"
                                              onClick={() => setExpandedDocumentNotes(previous => ({
                                                  ...previous,
                                                  [req.id]: !previous[req.id],
                                              }))}
                                              title={expandedDocumentNotes[req.id] ? 'Belge notunu kapat' : 'Belge notu ekle'}
                                              aria-label={`${req.label} belge notunu ${expandedDocumentNotes[req.id] ? 'kapat' : 'aç'}`}
                                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 transition hover:bg-amber-100"
                                          >
                                              {expandedDocumentNotes[req.id] ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                                          </button>
                                         </div>
                                      )}
                                     onUpload={(file, note) => uploadDocument(req.id, file, note)}
                                    onView={viewDocument}
                                    canDelete={!!currentUser && [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.BRANCH_MANAGER, UserRole.CONSULTANT].includes(currentUser.role)}
                                    onDelete={deleteDocument}
                                     onCreateShare={createDocumentShare}
                                     onRevokeShare={revokeDocumentShare}
                                 />
                                  {expandedDocumentNotes[req.id] && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                                     <label htmlFor={`document-note-${req.id}`} className="text-xs font-black uppercase tracking-wider text-amber-700">
                                         Belge Notu
                                     </label>
                                     <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                                         <textarea
                                             id={`document-note-${req.id}`}
                                             rows={2}
                                             value={currentNote}
                                             onChange={(event) => setDocumentRequirementNotes(previous => ({
                                                 ...previous,
                                                 [req.id]: event.target.value,
                                             }))}
                                             placeholder="Bu belge için öğrenciye özel not ekleyin..."
                                             className="min-h-16 flex-1 resize-y rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
                                         />
                                         <button
                                             type="button"
                                             onClick={() => void saveDocumentRequirementNote(req.id)}
                                             disabled={savingDocumentNoteId !== null || currentNote.trim() === savedNote}
                                             className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-black text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
                                         >
                                             {savingDocumentNoteId === req.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                              Notu Kaydet
                                          </button>
                                      </div>
                                  </div>}
                                 </div>
                            );
                        })}
                        {documentStatus.definitions.length === 0 && (
                            <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Aktif evrak türü tanımlanmamış.</p>
                        )}
                    </div>
                </div>
            </div>
        )}

        {activeTab === 'application' && (
            <div className="order-1 space-y-6 animate-fade-in">
                <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold text-slate-800">Okul Başvuruları</h3>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void handleDownloadApplicationReport()}
                            disabled={isGeneratingApplicationReport}
                            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
                        >
                            {isGeneratingApplicationReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                            {isGeneratingApplicationReport ? 'Hazırlanıyor...' : 'Rapor'}
                        </button>
                        <button 
                            onClick={() => { setApplicationError(''); setShowAppForm(true); }}
                            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 text-sm font-medium"
                        >
                            <Plus className="w-4 h-4" /> Başvuru Ekle
                        </button>
                    </div>
                </div>

                {showAppForm && (
                     <div className="space-y-5 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                         <div className="grid gap-4 md:grid-cols-3">
                             <label className="space-y-1.5 text-xs font-bold text-slate-600">
                                 Ülke
                                 <select value={newApp.country || ''} onChange={event => setNewApp({ ...newApp, country: event.target.value, universityName: '', programName: '', programLink: '' })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-indigo-400">
                                     <option value="">Ülke seçin</option>
                                     {applicationCountries.map(country => <option key={String(country)} value={String(country)}>{String(country)}</option>)}
                                 </select>
                             </label>
                              <div className="space-y-1.5 text-xs font-bold text-slate-600">
                                  <p>Üniversite</p>
                                  <SearchableApplicationSelect
                                      disabled={!newApp.country}
                                      value={newApp.universityName || ''}
                                      options={applicationUniversities.map((university: any) => ({ value: university.name, label: university.name }))}
                                      placeholder="Üniversite seçin"
                                      searchPlaceholder="Üniversite ara..."
                                      emptyMessage="Üniversite bulunamadı."
                                      onChange={universityName => setNewApp({ ...newApp, universityName, programName: '', programLink: '' })}
                                  />
                              </div>
                              <div className="space-y-1.5 text-xs font-bold text-slate-600">
                                  <p>Bölüm</p>
                                  <SearchableApplicationSelect
                                      disabled={!newApp.universityName}
                                      value={newApp.programName || ''}
                                      options={applicationPrograms.map((program: any) => ({ value: program.name, label: program.name }))}
                                      placeholder="Bölüm seçin"
                                      searchPlaceholder="Bölüm ara..."
                                      emptyMessage="Bölüm bulunamadı."
                                      onChange={programName => {
                                          const program = applicationPrograms.find((item: any) => item.name === programName);
                                          setNewApp({ ...newApp, programName, programLink: program?.link || '' });
                                      }}
                                  />
                              </div>
                         </div>
                         <div className="flex justify-end gap-2">
                             <button type="button" onClick={() => setShowAppForm(false)} className="rounded-xl px-4 py-2 text-sm font-bold text-slate-500 hover:bg-slate-100">Vazgeç</button>
                             <button type="button" disabled={isAddingApplication || !newApp.country || !newApp.universityName || !newApp.programName} onClick={() => void handleAddApplication()} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{isAddingApplication && <Loader2 className="h-4 w-4 animate-spin" />} Ekle</button>
                         </div>
                     </div>
                )}
                {applicationError && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{applicationError}</div>}

                <div className={`grid grid-cols-1 gap-4 ${(student.applications?.length || 0) <= 1 ? 'md:grid-cols-1' : 'md:grid-cols-2'} ${(student.applications?.length || 0) === 2 || (student.applications?.length || 0) === 4 ? 'xl:grid-cols-2' : (student.applications?.length || 0) >= 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-1'}`}>
                    {student.applications?.map(app => {
                        const statusOption = APPLICATION_STATUS_OPTIONS.find(option => option.value === app.status) || APPLICATION_STATUS_OPTIONS[0];
                        const StatusIcon = statusOption.Icon;
                        const applicationUniversity = allUniversities.find((university: any) => university.name === app.universityName);
                        const applicationProgram = (applicationUniversity?.programs || []).find((program: any) => program.name === app.programName);
                        const applicationProgramLink = app.programLink || applicationProgram?.link;
                        const applicationCountry = allCountriesData.find(country => country.name === app.country);
                        const applicationCountryCode = app.country ? getCountryCode(app.country) : '';
                        return (
                            <div key={app.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="flex flex-col gap-4">
                                    <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
                                        <div className="flex shrink-0 items-center gap-2">
                                            {applicationUniversity?.logo ? (
                                                <button
                                                    type="button"
                                                    onClick={() => setApplicationLogoPreview({ url: applicationUniversity.logo, universityName: app.universityName })}
                                                    title="Logoyu büyüt"
                                                    aria-label={`${app.universityName} logosunu büyüt`}
                                                    className="group flex h-24 w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-300"
                                                >
                                                    <img src={applicationUniversity.logo} alt={`${app.universityName} logosu`} className="h-full w-full object-contain transition group-hover:scale-105" />
                                                </button>
                                            ) : (
                                                <div className="flex h-24 w-36 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm">
                                                    <GraduationCap className="h-12 w-12 text-indigo-400" />
                                                </div>
                                            )}
                                            <div className="flex h-10 w-14 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50" title={app.country || 'Ülke bilgisi yok'}>
                                                {isImageUrl(applicationCountry?.flag) ? (
                                                    <img src={applicationCountry?.flag} alt={`${app.country} bayrağı`} className="h-full w-full object-cover" />
                                                ) : applicationCountryCode ? (
                                                    <img src={`https://flagcdn.com/w80/${applicationCountryCode.toLowerCase()}.png`} alt={`${app.country} bayrağı`} className="h-full w-full object-cover" />
                                                ) : (
                                                    <span className="text-xl">{app.country ? getFlagEmoji(app.country) : '🌐'}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="font-bold text-slate-900">{app.universityName}</h4>
                                            {applicationProgramLink ? (
                                                <a
                                                    href={applicationProgramLink}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className={`inline-flex items-start gap-1.5 text-sm transition hover:text-indigo-600 hover:underline ${app.status === 'Kabul' ? 'font-semibold text-slate-900' : 'text-slate-500'}`}
                                                >
                                                    {app.programName}
                                                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                </a>
                                            ) : (
                                                <p className={`text-sm ${app.status === 'Kabul' ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{app.programName}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${statusOption.badgeClass}`}>
                                            <StatusIcon className="h-4 w-4" />
                                            <select value={app.status} onChange={event => void updateAppStatus(app.id, event.target.value as ApplicationStatus)} className="bg-transparent text-xs font-bold outline-none">
                                                 {APPLICATION_STATUS_OPTIONS.map(option => <option key={option.value} value={option.value} className="bg-white text-slate-900">{option.label}</option>)}
                                            </select>
                                        </div>
                                        {(app.status === 'Kabul' || app.status === 'Şartlı Kabul') && (
                                            <button onClick={() => handleEnrollment(app.id)} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white shadow-md transition-all hover:bg-indigo-700">İşlem Sürecine Geç</button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={deletingApplicationId !== null}
                                            onClick={() => void handleDeleteApplication(app)}
                                            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                                            aria-label={`${app.universityName} başvurusunu sil`}
                                        >
                                            {deletingApplicationId === app.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                            Sil
                                        </button>
                                    </div>
                                </div>
                                <div className="mt-4 flex-1 border-t border-slate-100 pt-4">
                                    <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Başvuru Notları</p>
                                    <ul className="mb-3 space-y-2">
                                        {app.notes && <li className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><span className="mt-1 text-indigo-500">⬢</span><span className="flex-1 whitespace-pre-wrap">{app.notes}</span><button type="button" disabled={savingApplicationNoteId !== null} onClick={() => void deleteLegacyApplicationNote(app.id)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Notu sil"><Trash2 className="h-4 w-4" /></button></li>}
                                        {(app.noteItems || []).map(note => <li key={note.id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"><span className="mt-1 text-indigo-500">⬢</span><span className="flex-1 whitespace-pre-wrap">{note.text}</span><button type="button" disabled={savingApplicationNoteId !== null} onClick={() => void deleteApplicationNote(app.id, note.id)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Notu sil"><Trash2 className="h-4 w-4" /></button></li>)}
                                        {!app.notes && !(app.noteItems?.length) && <li className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-sm text-slate-400">Henüz başvuru notu eklenmedi.</li>}
                                    </ul>
                                    <div className="flex gap-2">
                                        <input
                                            value={applicationNoteInputs[app.id] || ''}
                                            onChange={event => setApplicationNoteInputs(previous => ({ ...previous, [app.id]: event.target.value }))}
                                            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void addApplicationNote(app.id); } }}
                                            placeholder="Bu okul için yeni not yazın..."
                                            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                                        />
                                        <button type="button" disabled={!applicationNoteInputs[app.id]?.trim() || savingApplicationNoteId !== null} onClick={() => void addApplicationNote(app.id)} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                                            {savingApplicationNoteId === app.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Not Ekle
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                  </div>

                 {applicationLogoPreview && createPortal(
                     <div
                         role="dialog"
                         aria-modal="true"
                         aria-label={`${applicationLogoPreview.universityName} logo önizlemesi`}
                         onClick={() => setApplicationLogoPreview(null)}
                         className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
                     >
                         <div
                             onClick={event => event.stopPropagation()}
                             className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
                         >
                             <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
                                 <h4 className="min-w-0 truncate font-bold text-slate-900">{applicationLogoPreview.universityName}</h4>
                                 <button
                                     type="button"
                                     onClick={() => setApplicationLogoPreview(null)}
                                     aria-label="Logo önizlemesini kapat"
                                     className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                                 >
                                     <X className="h-5 w-5" />
                                 </button>
                             </div>
                             <div className="flex min-h-[320px] items-center justify-center bg-slate-50 p-6 sm:min-h-[480px] sm:p-10">
                                 <img
                                     src={applicationLogoPreview.url}
                                     alt={`${applicationLogoPreview.universityName} logosu`}
                                     className="max-h-[65vh] max-w-full object-contain"
                                 />
                             </div>
                         </div>
                     </div>,
                     document.body
                 )}

                 <div aria-hidden="true" className="pointer-events-none fixed left-[-10000px] top-0 w-[1000px]">
                      <div ref={applicationReportRef} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                           <div
                               data-application-report-page-header="true"
                               className="flex items-end justify-between gap-4 border-b border-slate-200 pb-4"
                           >
                               <div>
                                   <p className="text-xs font-black uppercase tracking-widest text-indigo-600">Başvuru Raporu</p>
                                   <h2 className="mt-1 text-2xl font-black text-slate-900">{student.firstName} {student.lastName}</h2>
                               </div>
                               <div className="shrink-0 text-right">
                                   <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Rapor Tarihi</p>
                                   <p className="mt-1 text-sm font-bold text-slate-700">{new Intl.DateTimeFormat('tr-TR').format(new Date())}</p>
                               </div>
                           </div>

                           <section>
                               <div
                                   data-application-report-block="true"
                                   data-application-report-block-id="application-report-applications-heading"
                                   data-application-report-gap-mm="6"
                                   data-application-report-keep-with-next="true"
                                   className="mb-3 flex items-center gap-2"
                               >
                                  <GraduationCap className="h-5 w-5 text-indigo-600" />
                                  <h4 className="text-sm font-black uppercase tracking-widest text-indigo-800">Okul Başvuruları</h4>
                              </div>
                              <div className="space-y-3">
                                  {student.applications?.map(application => {
                                      const university = allUniversities.find((item: any) => item.name === application.universityName);
                                      const country = allCountriesData.find(item => item.name === application.country);
                                      const countryCode = application.country ? getCountryCode(application.country) : '';
                                      const hasNotes = Boolean(application.notes || application.noteItems?.length);
                                      return (
                                           <div
                                               key={application.id}
                                               data-application-report-block="true"
                                               data-application-report-block-id={`application-report-application-${application.id}`}
                                               data-application-report-gap-mm="3"
                                               className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                                           >
                                              <div className="flex items-center justify-between gap-4">
                                                  <div className="flex min-w-0 items-center gap-4">
                                                      <div className="flex shrink-0 items-center gap-2">
                                                          <div className="flex h-28 w-48 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                                              {university?.logo ? (
                                                                  <img src={university.logo} alt={`${application.universityName} logosu`} className="h-full w-full object-contain" />
                                                              ) : (
                                                                  <GraduationCap className="h-12 w-12 text-indigo-400" />
                                                              )}
                                                          </div>
                                                          <div className="flex h-10 w-14 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50" title={application.country || 'Ülke bilgisi yok'}>
                                                              {isImageUrl(country?.flag) ? (
                                                                  <img src={country?.flag} alt={`${application.country} bayrağı`} className="h-full w-full object-cover" />
                                                              ) : countryCode ? (
                                                                  <img src={`https://flagcdn.com/w80/${countryCode.toLowerCase()}.png`} alt={`${application.country} bayrağı`} className="h-full w-full object-cover" />
                                                              ) : (
                                                                  <span className="text-xl">{application.country ? getFlagEmoji(application.country) : '🌐'}</span>
                                                              )}
                                                          </div>
                                                      </div>
                                                      <div className="min-w-0">
                                                          <p className="font-bold text-slate-900">{application.universityName}</p>
                                                          <p className={`text-sm ${application.status === 'Kabul' ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{application.programName}</p>
                                                          {(application.programLink || university?.programs?.find((program: any) => program.name === application.programName)?.link) && (
                                                              <p className="mt-1 break-all text-xs font-semibold text-indigo-600">
                                                                  {application.programLink || university?.programs?.find((program: any) => program.name === application.programName)?.link}
                                                              </p>
                                                          )}
                                                      </div>
                                                  </div>
                                                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${application.status === 'Kabul' ? 'bg-emerald-100 text-emerald-700' : application.status === 'Red' ? 'bg-rose-100 text-rose-700' : application.status === 'İptal' ? 'bg-slate-100 text-slate-700' : application.status === 'Şartlı Kabul' ? 'bg-amber-100 text-amber-700' : application.status === 'Başvuru Aşamasında' ? 'bg-rose-100 text-rose-700' : 'bg-indigo-100 text-indigo-700'}`}>
                                                      {getApplicationStatusLabel(application.status)}
                                                  </span>
                                              </div>
                                              <div className="mt-4 border-t border-slate-100 pt-3">
                                                  <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Başvuru Notları</p>
                                                  <ul className="space-y-1.5 text-sm text-slate-700">
                                                      {application.notes && <li className="whitespace-pre-wrap">⬢ {application.notes}</li>}
                                                      {(application.noteItems || []).map(note => <li key={note.id} className="whitespace-pre-wrap">⬢ {note.text}</li>)}
                                                      {!hasNotes && <li className="text-slate-400">Henüz başvuru notu eklenmedi.</li>}
                                                  </ul>
                                              </div>
                                          </div>
                                      );
                                  })}
                                  {(!student.applications || student.applications.length === 0) && (
                                      <p
                                          data-application-report-block="true"
                                          data-application-report-block-id="application-report-empty-applications"
                                          data-application-report-gap-mm="3"
                                          className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500"
                                      >Henüz başvuru yapılan okul bulunmuyor.</p>
                                  )}
                              </div>
                          </section>

                          <section>
                             <div
                                 data-application-report-block="true"
                                 data-application-report-block-id="application-report-documents-heading"
                                 data-application-report-gap-mm="6"
                                 data-application-report-keep-with-next="true"
                                 className="mb-3 flex items-center gap-2"
                             >
                                 <FileCheck className="h-5 w-5 text-emerald-600" />
                                 <h4 className="text-sm font-black uppercase tracking-widest text-emerald-800">Başvuru İçin Gerekli Belgeler</h4>
                             </div>
                             <div
                                 data-application-report-block="true"
                                 data-application-report-block-id="application-report-counsellor-note"
                                 data-application-report-gap-mm="3"
                                 className="mb-4 rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-sm shadow-yellow-200/60"
                             >
                                 <p className="text-sm font-black uppercase tracking-widest text-amber-700">Danışman Notu</p>
                                 <p className="mt-1 text-base italic leading-relaxed text-amber-950">
                                     {student.firstName}, aşağıdaki belgeleri taratılmış şekilde PDF formatında{' '}
                                     <span className="font-bold not-italic text-orange-600">{currentUser?.email || 'E-posta adresi tanımlanmamış'}</span>
                                     {' '}adresine mail atabilirsin.
                                 </p>
                             </div>
                             <div className="space-y-2">
                                  {documentStatus.definitions.map(document => {
                                         const isUploaded = studentDocuments.some(uploaded => uploaded.documentTypeId === document.id && uploaded.status !== 'archived');
                                         const documentNote = student.analysis?.documentRequirementNotes?.[document.id]?.trim();
                                         return (
                                             <div
                                                 key={document.id}
                                                 data-application-report-block="true"
                                                 data-application-report-block-id={`application-report-document-${document.id}`}
                                                 data-application-report-gap-mm="2"
                                                 className={`rounded-xl border p-3 ${isUploaded ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}
                                             >
                                                 <div className="flex items-start gap-3">
                                                     {isUploaded
                                                         ? <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                                                         : <CircleX className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />}
                                                     <div className="min-w-0 flex-1">
                                                         <p className="text-sm font-bold text-slate-800">{document.label}</p>
                                                         {document.description && <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{document.description}</p>}
                                                         {documentNote && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-amber-100 px-3 py-2 text-sm italic text-amber-950">{documentNote}</p>}
                                                     </div>
                                                 </div>
                                             </div>
                                         );
                                     })}
                                  {documentStatus.definitions.length === 0 && (
                                     <p
                                         data-application-report-block="true"
                                         data-application-report-block-id="application-report-empty-documents"
                                         data-application-report-gap-mm="2"
                                         className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500"
                                     >Başvuru için belge seçilmedi.</p>
                                 )}
                             </div>
                         </section>

                      </div>
                 </div>
             </div>
         )}

        {activeTab === 'enrollment' && (
            <div className="space-y-5 animate-fade-in">
                <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6">
                    <div className="flex items-center gap-3">
                        <CheckCircle className="h-8 w-8 text-emerald-600" />
                        <div>
                            <h3 className="text-xl font-bold text-emerald-900">Kabul & İşlem Süreci</h3>
                            <p className="mt-1 text-sm text-emerald-700">Seçilen okul için kayıt ve vize işlemleri başlatılmıştır.</p>
                        </div>
                    </div>
                </div>
                {enrollmentApplication ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-4">
                                <div className="flex shrink-0 items-center gap-2">
                                    <div className="flex h-12 w-16 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                        {isImageUrl(enrollmentCountry?.flag) ? (
                                            <img src={enrollmentCountry?.flag} alt={`${enrollmentApplication.country} bayrağı`} className="h-full w-full object-cover" />
                                        ) : enrollmentCountryCode ? (
                                            <img src={`https://flagcdn.com/w80/${enrollmentCountryCode.toLowerCase()}.png`} alt={`${enrollmentApplication.country} bayrağı`} className="h-full w-full object-cover" />
                                        ) : (
                                            <span className="text-2xl">{enrollmentApplication.country ? getFlagEmoji(enrollmentApplication.country) : '🌐'}</span>
                                        )}
                                    </div>
                                    <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                                        {enrollmentUniversity?.logo ? (
                                            <img src={enrollmentUniversity.logo} alt={`${enrollmentApplication.universityName} logosu`} className="h-full w-full object-contain" />
                                        ) : (
                                            <GraduationCap className="h-10 w-10 text-indigo-400" />
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{enrollmentApplication.country}</p>
                                    <h4 className="mt-1 text-xl font-black text-slate-900">{enrollmentApplication.universityName}</h4>
                                    <p className="mt-1 font-semibold text-slate-700">{enrollmentApplication.programName}</p>
                                    {enrollmentProgramLink && (
                                        <a
                                            href={enrollmentProgramLink}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                                        >
                                            Bölüm Linki <ExternalLink className="h-4 w-4" />
                                        </a>
                                    )}
                                </div>
                            </div>
                            <div className={`inline-flex items-center gap-2 self-start rounded-xl border px-3 py-2 text-sm font-bold sm:self-center ${enrollmentStatusOption.badgeClass}`}>
                                <enrollmentStatusOption.Icon className="h-5 w-5" />
                                <select
                                    value={enrollmentApplication.status}
                                    onChange={event => void updateAppStatus(enrollmentApplication.id, event.target.value as ApplicationStatus)}
                                    className="bg-transparent text-sm font-bold outline-none"
                                    aria-label="Kabul ve işlem durumu"
                                >
                                    {(ENROLLMENT_STATUS_OPTIONS.includes(enrollmentApplication.status) ? ENROLLMENT_STATUS_OPTIONS : [enrollmentApplication.status, ...ENROLLMENT_STATUS_OPTIONS]).map(status => (
                                        <option key={status} value={status} className="bg-white text-slate-900">{getApplicationStatusLabel(status)}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="mt-5 border-t border-slate-100 pt-4">
                            <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-500">Başvuru Notları</p>
                            {(enrollmentApplication.notes || (enrollmentApplication.noteItems?.length || 0) > 0) && (
                                <ul className="mb-3 space-y-2">
                                    {enrollmentApplication.notes && (
                                        <li className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                                            <span className="mt-1 text-indigo-500">•</span>
                                            <span className="flex-1 whitespace-pre-wrap">{enrollmentApplication.notes}</span>
                                            <button type="button" disabled={savingApplicationNoteId !== null} onClick={() => void deleteLegacyApplicationNote(enrollmentApplication.id)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Notu sil"><Trash2 className="h-4 w-4" /></button>
                                        </li>
                                    )}
                                    {(enrollmentApplication.noteItems || []).map(note => (
                                        <li key={note.id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                                            <span className="mt-1 text-indigo-500">•</span>
                                            <span className="flex-1 whitespace-pre-wrap">{note.text}</span>
                                            <button type="button" disabled={savingApplicationNoteId !== null} onClick={() => void deleteApplicationNote(enrollmentApplication.id, note.id)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Notu sil"><Trash2 className="h-4 w-4" /></button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <div className="flex gap-2">
                                <input
                                    value={applicationNoteInputs[enrollmentApplication.id] || ''}
                                    onChange={event => setApplicationNoteInputs(previous => ({ ...previous, [enrollmentApplication.id]: event.target.value }))}
                                    onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void addApplicationNote(enrollmentApplication.id); } }}
                                    placeholder="Yeni not yazın..."
                                    className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                                />
                                <button type="button" disabled={!applicationNoteInputs[enrollmentApplication.id]?.trim() || savingApplicationNoteId !== null} onClick={() => void addApplicationNote(enrollmentApplication.id)} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
                                    {savingApplicationNoteId === enrollmentApplication.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Not Ekle
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">İşlem süreci için seçilmiş okul bulunmuyor.</div>
                )}
            </div>
        )}

        {activeTab === 'enrollment' && (
            <div className="mt-6 space-y-6 animate-fade-in">
                <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-100/50">
                    <div className="flex items-center gap-3 mb-8 pb-4 border-b border-slate-50">
                        <div className="p-3 bg-indigo-50 rounded-2xl">
                             <CreditCard className="w-6 h-6 text-indigo-600" />
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-slate-800 tracking-tight">Vize Durum Takibi</h3>
                            <p className="text-slate-500 text-sm font-medium">Öğrencinin vize başvuru sürecini buradan yönetebilirsiniz.</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        {/* 1. Country Selection */}
                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Globe className="w-4 h-4" />
                                Ülke
                            </label>
                             <select
                                 value={student.visaCountry || ''}
                                onChange={async (e) => {
                                    const country = e.target.value;
                                    const countryVisaTypes = allCountriesData.find(c => c.name === country)?.visaTypes || [];
                                    const isCurrentVisaTypeValid = countryVisaTypes.some(vt => vt.name === student.visaType);
                                    setStudent(prev => ({ 
                                        ...prev, 
                                        visaCountry: country,
                                        visaType: isCurrentVisaTypeValid ? prev.visaType : ''
                                    }));
                                    try {
                                        await studentService.update(student.id, { 
                                            visaCountry: country,
                                            visaType: isCurrentVisaTypeValid ? student.visaType : ''
                                        });
                                    } catch (err) { console.error(err); }
                                 }}
                                 disabled={Boolean(enrollmentApplication?.country)}
                                 className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all appearance-none cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-100"
                             >
                                <option value="">Seçiniz...</option>
                                {allCountries.map(c => <option key={c} value={c}>{c}</option>)}
                             </select>
                             {enrollmentApplication?.country && <p className="text-xs font-medium text-slate-400">İşlem yapılan okulun ülkesinden otomatik alınır.</p>}
                        </div>

                        {/* 2. Visa Type */}
                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <FileText className="w-4 h-4" />
                                Vize Tipi
                            </label>
                            <select 
                                value={student.visaType || ''} 
                                 onChange={async (e) => {
                                     const type = e.target.value;
                                     const isVisaExempt = type === 'Vizeden Muaf';
                                     const updates: Partial<Student> = isVisaExempt
                                         ? { visaType: type, visaStatus: 'Approved', pipelineStage: PipelineStage.STUDENT }
                                         : student.visaType === 'Vizeden Muaf'
                                             ? { visaType: type, visaStatus: 'Pending', pipelineStage: PipelineStage.ENROLLMENT }
                                             : { visaType: type };
                                     if (updates.pipelineStage) setCurrentStage(updates.pipelineStage);
                                     setStudent(prev => ({ ...prev, ...updates }));
                                     try {
                                         await studentService.update(student.id, updates);
                                     } catch (err) { console.error(err); }
                                }}
                                disabled={!student.visaCountry}
                                className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all appearance-none cursor-pointer disabled:bg-slate-100 disabled:text-slate-400"
                            >
                                <option value="">Vize Tipi Seçiniz...</option>
                                 {allCountriesData.find(c => c.name === student.visaCountry)?.visaTypes?.map((vt) => (
                                     <option key={vt.id} value={vt.name}>{vt.name}</option>
                                 ))}
                                 <option value="Vizeden Muaf">Vizeden Muaf</option>
                             </select>
                        </div>

                        {/* 3. Visa Status Selection */}
                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <Activity className="w-4 h-4" />
                                Vize Durum
                            </label>
                             <select
                                 value={student.visaStatus || 'Pending'}
                                onChange={async (e) => {
                                    const status = e.target.value as 'Pending' | 'Approved' | 'Rejected';
                                    const updates: Partial<Student> = { visaStatus: status };
                                    if (status === 'Approved') {
                                        updates.pipelineStage = PipelineStage.STUDENT;
                                        setCurrentStage(PipelineStage.STUDENT);
                                    }
                                    setStudent(prev => ({ ...prev, ...updates }));
                                    try {
                                        await studentService.update(student.id, updates);
                                    } catch (err) { console.error(err); }
                                 }}
                                 disabled={student.visaType === 'Vizeden Muaf'}
                                 className={`w-full px-5 py-3.5 border rounded-2xl text-sm font-bold focus:ring-4 outline-none transition-all appearance-none cursor-pointer ${
                                    student.visaStatus === 'Approved' ? 'bg-emerald-50 border-emerald-200 text-emerald-700 focus:ring-emerald-500/10' : 
                                    student.visaStatus === 'Rejected' ? 'bg-rose-50 border-rose-200 text-rose-700 focus:ring-rose-500/10' : 
                                    'bg-amber-50 border-amber-200 text-amber-700 focus:ring-amber-500/10'
                                }`}
                             >
                                 <option value="Pending">Beklemede</option>
                                 <option value="Rejected">Reddedildi</option>
                                 <option value="Approved">Onaylandı</option>
                             </select>
                        </div>

                        {/* 4. Date Selection - Only if not Pending */}
                        {(student.visaStatus && student.visaStatus !== 'Pending' && student.visaType !== 'Vizeden Muaf') && (
                            <div className="space-y-3">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                    <Calendar className="w-4 h-4" />
                                    Vize Başvuru Tarihi (Zorunlu)
                                </label>
                                <input 
                                    type="date" 
                                    required
                                    value={student.visaApplicationDate || ''} 
                                    onChange={async (e) => {
                                        const date = e.target.value;
                                        setStudent(prev => ({ ...prev, visaApplicationDate: date }));
                                        try {
                                            await studentService.update(student.id, { visaApplicationDate: date });
                                        } catch (err) { console.error(err); }
                                    }}
                                    className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl text-slate-700 font-medium focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* Visa Kontrol Formu - Expandable Table */}
                {student.visaCountry && student.visaType && student.visaType !== 'Vizeden Muaf' && (
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-100/50 overflow-hidden">
                        <div 
                            className="p-5 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors"
                            onClick={() => setVisaChecklistExpanded(!visaChecklistExpanded)}
                        >
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-indigo-50 rounded-xl">
                                    <CheckSquare className="w-5 h-5 text-indigo-600" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">Vize Kontrol Formu</h3>
                                    <p className="text-xs text-slate-500">
                                        {visaItems.length > 0 ? `${visaItems.filter(i => checkedItems[i.id!]).length}/${visaItems.length} belge tamamlandı` : 'Belge listesi yükleniyor...'}
                                    </p>
                                </div>
                            </div>
                            <ChevronDown className={`w-5 h-5 text-slate-400 transition-transform ${visaChecklistExpanded ? 'rotate-180' : ''}`} />
                        </div>

                        {visaChecklistExpanded && (
                            <div className="border-t border-slate-100 animate-fade-in">
                                {isLoadingVisaItems ? (
                                    <div className="p-8 text-center">
                                        <Loader2 className="w-6 h-6 text-indigo-600 animate-spin mx-auto" />
                                        <p className="text-sm text-slate-500 mt-2">Belge listesi yükleniyor...</p>
                                    </div>
                                ) : visaItems.length === 0 ? (
                                    <div className="p-8 text-center">
                                        <FileWarning className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                        <p className="text-sm text-slate-500">Bu ülke ve vize tipi için belge tanımlanmamış.</p>
                                    </div>
                                ) : (
                                    <div>
                                        {VISA_CHECKLIST_CATEGORIES.map((category) => {
                                            const categoryItems = visaItems.filter(item => item.category === category);
                                            if (categoryItems.length === 0) return null;
                                            
                                            return (
                                                <div key={category} className="border-b border-slate-100 last:border-b-0">
                                                    <div className="px-5 py-3 bg-slate-50 flex items-center justify-between sticky top-0">
                                                        <h4 className="text-sm font-bold text-slate-700">{category}</h4>
                                                        <span className="text-xs text-slate-400">
                                                            {categoryItems.filter(i => checkedItems[i.id!]).length}/{categoryItems.length}
                                                        </span>
                                                    </div>
                                                    <div className="divide-y divide-slate-100">
                                                        {categoryItems.map(item => {
                                                            const isChecked = checkedItems[item.id!] || false;
                                                            return (
                                                                <div 
                                                                    key={item.id}
                                                                    onClick={() => toggleVisaCheck(item.id)}
                                                                    className={`flex items-start gap-3 px-5 py-3 cursor-pointer transition-colors ${
                                                                        isChecked ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                                                                    }`}
                                                                >
                                                                    <div className="mt-0.5">
                                                                        {isChecked ? (
                                                                            <CheckSquare className="w-4 h-4 text-emerald-500" />
                                                                        ) : (
                                                                            <Square className="w-4 h-4 text-slate-300" />
                                                                        )}
                                                                    </div>
                                                                    <div className="flex-1 min-w-0">
                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                            <p className={`text-sm font-medium ${isChecked ? 'text-emerald-700 line-through' : 'text-slate-700'}`}>
                                                                                {item.task}
                                                                            </p>
                                                                            {item.translation_required && (
                                                                                <span className="text-[9px] font-bold uppercase text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">Çeviri</span>
                                                                            )}
                                                                        </div>
                                                                        {item.description && (
                                                                            <p className={`text-xs mt-1 ${isChecked ? 'text-emerald-500/70' : 'text-slate-400'}`}>
                                                                                {item.description}
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Save Button */}
                                {visaItems.length > 0 && (
                                    <div className="p-4 border-t border-slate-200 bg-slate-50 flex gap-3">
                                        <button
                                            onClick={handleSaveVisaChecklist}
                                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all active:scale-95 shadow-lg shadow-indigo-100"
                                        >
                                            <Save className="w-4 h-4" />
                                            Kaydet
                                        </button>
                                        
                                        <button
                                            onClick={async () => {
                                                const reportText = generateVisaReportText();
                                                try {
                                                    await navigator.clipboard.writeText(reportText);
                                                    alert("Rapor kopyalandı! WhatsApp'a yapıştırabilirsiniz.");
                                                } catch (err) {
                                                    console.error("Failed to copy", err);
                                                }
                                            }}
                                            className="flex items-center justify-center p-3 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-all active:scale-95 shadow-sm"
                                            title="WhatsApp için Kopyala"
                                        >
                                            <MessageSquare className="w-5 h-5" />
                                        </button>

                                        <button
                                            onClick={() => downloadVisaReportPDF()}
                                            className="flex items-center justify-center p-3 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl hover:bg-rose-100 transition-all active:scale-95 shadow-sm"
                                            title="PDF Olarak İndir"
                                        >
                                            <Download className="w-5 h-5" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Previous Reports */}
                {student.visaReports && student.visaReports.length > 0 && (
                    <div className="mt-8 pt-8 border-t border-slate-100">
                        <h4 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                            <FileText className="w-5 h-5 text-indigo-600" />
                            Kaydedilen Vize Kontrol Raporları
                        </h4>
                        <div className="space-y-4">
                            {student.visaReports.map(report => (
                                <div key={report.id} className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
                                    <div className="flex justify-between items-start mb-3 border-b border-slate-200 pb-3">
                                        <div>
                                            <p className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                                <Globe className="w-4 h-4 text-indigo-500" /> {report.country}
                                            </p>
                                            <p className="text-xs text-slate-500 mt-1">{report.visaType}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs font-medium text-slate-400">
                                                {new Date(report.createdAt).toLocaleString('tr-TR')}
                                            </p>
                                            <p className="text-xs font-bold text-emerald-600 mt-1">
                                                Tamamlanan: {report.completedItems} / {report.totalItems}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="bg-white border border-slate-100 rounded-xl p-4 max-h-60 overflow-y-auto whitespace-pre-wrap text-xs text-slate-700 shadow-inner">
                                        {report.missingItemsReport}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )}

        {activeTab === 'contracts' && (
             <div className="p-10 text-center bg-slate-50 border border-slate-200 rounded-2xl">
                 <FileText className="w-12 h-12 text-slate-400 mx-auto mb-4" />
                 <h3 className="text-xl font-bold text-slate-800">Sözleşme Bölümü</h3>
                 <p className="text-slate-500 mt-2">Bu bölümdeki sözleşmeler ve finansal belgeler yakında eklenecek.</p>
             </div>
        )}

        {activeTab === 'enrollment' && (
             <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                 <div className="mb-6 flex items-center gap-3 border-b border-slate-100 pb-4">
                     <div className="rounded-2xl bg-indigo-50 p-3"><BookOpen className="h-6 w-6 text-indigo-600" /></div>
                     <div>
                         <h3 className="text-xl font-bold text-slate-800">Konaklama</h3>
                         <p className="mt-1 text-sm text-slate-500">Öğrencinin konaklama sürecini takip edin.</p>
                     </div>
                 </div>
                 {enrollmentApplication ? (
                     <div className="grid gap-6 md:grid-cols-2">
                         <div className="space-y-3">
                             <label className="text-xs font-bold uppercase tracking-widest text-slate-400">Konaklama Durumu</label>
                             <select
                                 value={enrollmentApplication.accommodationStatus || 'Beklemede'}
                                 disabled={isSavingAccommodation}
                                 onChange={event => void updateAccommodationStatus(event.target.value as 'Beklemede' | 'Tamamlandı')}
                                 className={`w-full rounded-2xl border px-5 py-3.5 text-sm font-bold outline-none transition focus:ring-4 disabled:cursor-wait disabled:opacity-60 ${
                                     enrollmentApplication.accommodationStatus === 'Tamamlandı'
                                         ? 'border-emerald-200 bg-emerald-50 text-emerald-700 focus:ring-emerald-500/10'
                                         : 'border-amber-200 bg-amber-50 text-amber-700 focus:ring-amber-500/10'
                                 }`}
                             >
                                 <option value="Beklemede">Beklemede</option>
                                 <option value="Tamamlandı">Tamamlandı</option>
                             </select>
                         </div>
                         <div className="space-y-3">
                             <label htmlFor="accommodation-note" className="text-xs font-bold uppercase tracking-widest text-slate-400">Konaklama Notu</label>
                             <textarea
                                 id="accommodation-note"
                                 rows={3}
                                 value={accommodationNoteInput}
                                 onChange={event => setAccommodationNoteInput(event.target.value)}
                                 placeholder="Konaklama bilgisi veya süreç notu yazın..."
                                 className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10"
                             />
                             <div className="flex justify-end">
                                 <button
                                     type="button"
                                     disabled={isSavingAccommodation || accommodationNoteInput.trim() === (enrollmentApplication.accommodationNote || '')}
                                     onClick={() => void saveAccommodationNote()}
                                     className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                                 >
                                     {isSavingAccommodation ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                     Notu Kaydet
                                 </button>
                             </div>
                         </div>
                     </div>
                 ) : (
                     <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Konaklama takibi için işlem yapılacak okul seçilmelidir.</p>
                 )}
             </div>
        )}

        {activeTab === 'analysis' && (
           <div className="space-y-6 animate-fade-in">
                    <FullscreenPortal active={isPrintPreviewOpen}>
                    <div
                        className={isPrintPreviewOpen
                            ? 'fixed !inset-0 !m-0 flex !h-[100dvh] !w-full !max-w-[100vw] flex-col overflow-hidden bg-slate-900/80 backdrop-blur-sm z-[10000] print:static print:block print:h-auto print:w-full print:bg-white'
                            : ''}
                        role={isPrintPreviewOpen ? 'dialog' : undefined}
                        aria-modal={isPrintPreviewOpen ? true : undefined}
                        aria-label={isPrintPreviewOpen ? 'A4 analiz raporu önizlemesi' : undefined}
                    >
                    <div className={isPrintPreviewOpen
                        ? 'flex shrink-0 items-center justify-between border-b border-white/10 bg-slate-900 px-4 py-3 text-white print:hidden sm:px-6'
                        : 'flex justify-end print:hidden'}>
                        {isPrintPreviewOpen && (
                            <div>
                                <h3 className="text-sm font-black sm:text-base">A4 Baskı Önizleme</h3>
                                <p className="text-xs text-slate-400">{student.firstName} {student.lastName} analiz raporu</p>
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            {isPrintPreviewOpen && (
                                <button
                                    type="button"
                                    onClick={() => setIsPrintPreviewOpen(false)}
                                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"
                                >
                                    <X className="h-4 w-4" />
                                    Kapat
                                </button>
                            )}
                            <button
                                 type="button"
                                 onClick={isPrintPreviewOpen ? handlePrintAnalysisReport : () => setIsPrintPreviewOpen(true)}
                                 disabled={isGeneratingPDF || (isPrintPreviewOpen && !isPrintPreviewReady)}
                                className={isPrintPreviewOpen
                                    ? 'inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-rose-500 disabled:cursor-wait disabled:opacity-60'
                                    : 'inline-flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-2 text-xs font-black text-rose-600 shadow-sm ring-1 ring-rose-100 transition hover:bg-rose-100'}
                            >
                                 {isGeneratingPDF || (isPrintPreviewOpen && !isPrintPreviewReady) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                                 {isGeneratingPDF || (isPrintPreviewOpen && !isPrintPreviewReady) ? 'Hazırlanıyor...' : 'Yazdır / PDF'}
                            </button>
                        </div>
                    </div>

                    <div className={isPrintPreviewOpen
                        ? 'flex-1 overflow-auto bg-slate-200 p-3 print:overflow-visible print:bg-white print:p-0 sm:p-8'
                        : ''}>

                     <div id="unic-analysis-report-area" className={`analysis-print-report space-y-6 ${isPrintPreviewOpen ? 'pointer-events-none fixed left-[-10000px] top-0 box-border w-[210mm] max-w-none bg-white p-[12mm]' : ''}`}>
                      <UniversityRoadmap
                          studentFirstName={student.id === initialStudent.id ? student.firstName : undefined}
                          selectedCountries={student.id === initialStudent.id
                              ? [
                                  student.analysis?.preferences?.country1,
                                  student.analysis?.preferences?.country2,
                                  student.analysis?.preferences?.country3,
                                  student.analysis?.preferences?.country4,
                                  student.analysis?.preferences?.country5,
                              ].filter((country): country is string => Boolean(country))
                              : []}
                          selectedPrograms={student.id === initialStudent.id
                              ? [
                                  student.analysis?.preferences?.program1,
                                  student.analysis?.preferences?.program2,
                              ].filter((program): program is string => Boolean(program))
                              : []}
                          printLayout={isPrintPreviewOpen}
                      />
                      <div className="analysis-print-card analysis-print-header rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:border-slate-300 print:shadow-none">
                           <p className="text-[15px] font-black uppercase tracking-widest text-slate-400">Öğrenci Analiz Raporu</p>
                           <h2 className="mt-2 text-[29px] font-black text-slate-900">{student.firstName} {student.lastName}</h2>
                          <p className="mt-1 whitespace-nowrap text-[clamp(12px,2vw,17px)] text-slate-700">
                              <span className="font-bold">{getReportAcademicSummary().school}</span>
                              <span className="ml-3 font-semibold text-slate-600">{getReportAcademicSummary().detail}</span>
                          </p>
                      </div>

                      {getReportableInterviewAdvice(student.analysis).length > 0 && (
                          <AnalysisReportSection
                              sectionKey="interview-advice"
                              title="ÖĞRENCİYE TAVSİYELERİM"
                              className="analysis-print-card rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm"
                          >
                              <div className="mb-4 flex items-center gap-2">
                                  <MessageSquare className="h-5 w-5 text-amber-700" />
                                  <h3 className="text-sm font-black uppercase tracking-widest text-amber-900">ÖĞRENCİYE TAVSİYELERİM</h3>
                              </div>
                              <div className="space-y-3">
                                  {getReportableInterviewAdvice(student.analysis).map(advice => (
                                      <div key={advice.questionId} className="rounded-xl border border-amber-100 bg-white p-4">
                                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">{advice.question}</p>
                                          <p className="mt-1 text-sm font-bold text-slate-800">{advice.answer}</p>
                                          <div className="mt-3 border-t border-amber-100 pt-3">
                                              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Öğrenciye tavsiyem</p>
                                              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-amber-950">{advice.text}</p>
                                          </div>
                                      </div>
                                  ))}
                              </div>
                          </AnalysisReportSection>
                      )}

                     <AnalysisReportSection
                         sectionKey="language-proficiency"
                         title="DİL YETERLİLİĞİ"
                         className="analysis-print-card rounded-2xl border border-sky-100 bg-sky-50/60 p-5 shadow-sm"
                     >
                         <div className="mb-4 flex items-center gap-2">
                             <MessageCircle className="h-5 w-5 text-sky-600" />
                              <h3 className="text-sm font-black uppercase tracking-widest text-sky-800">DİL YETERLİLİĞİ</h3>
                         </div>
                         <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                             {student.analysis?.language?.hasTakenExam && [
                                 { type: student.analysis.language.examType, score: student.analysis.language.examScore, otherNote: student.analysis.language.examOtherNote, date: student.analysis.language.pastExamDate },
                                 { type: student.analysis.language.examType2, score: student.analysis.language.examScore2, otherNote: student.analysis.language.examOtherNote2, date: student.analysis.language.pastExamDate2 },
                                 { type: student.analysis.language.examType3, score: student.analysis.language.examScore3, otherNote: student.analysis.language.examOtherNote3, date: student.analysis.language.pastExamDate3 }
                             ].filter(exam => exam.type || exam.score || exam.date).map((exam, index) => (
                                 <div key={index} className={`rounded-xl border bg-white p-3 ${isExamExpired(exam.date) ? 'border-red-200' : 'border-emerald-100'}`}>
                                     <p className={`text-[10px] font-black uppercase tracking-widest ${isExamExpired(exam.date) ? 'text-red-600' : 'text-emerald-600'}`}>Sınav {index + 1}</p>
                                     <p className="mt-1 text-sm font-black text-slate-800">{formatLanguageExamResult(exam.type, exam.score, exam.otherNote)}</p>
                                     {exam.date && (
                                         <p className={`mt-1 text-xs font-semibold ${isExamExpired(exam.date) ? 'text-red-600' : 'text-slate-500'}`}>
                                             {formatExamDate(exam.date)}
                                             {isExamExpired(exam.date) && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-[9px] font-black uppercase text-red-700">Süresi Doldu</span>}
                                         </p>
                                     )}
                                 </div>
                             ))}
                              {(student.analysis?.language?.estimatedLevel || (student.analysis?.language?.otherLanguages?.length ?? 0) > 0) && (
                                  <div className="rounded-xl border border-sky-100 bg-white p-3">
                                      {student.analysis?.language?.estimatedLevel && (
                                          <div className="flex items-center gap-2">
                                              <p className="text-[10px] font-black uppercase tracking-widest text-sky-600">Tahmini İngilizce Seviyesi</p>
                                              <span className={`inline-block rounded-lg border px-3 py-1.5 text-sm font-black ${getLanguageLevelColor(student.analysis.language.estimatedLevel)}`}>
                                                  {student.analysis.language.estimatedLevel}
                                              </span>
                                          </div>
                                      )}
                                      {student.analysis?.language?.otherLanguages?.map((language, index) => (
                                          <div
                                              key={`${language.language}-${index}`}
                                              className={`${student.analysis?.language?.estimatedLevel || index > 0 ? 'mt-2 border-t border-sky-100 pt-2' : ''} flex items-center gap-2`}
                                          >
                                              <p className="text-[10px] font-black uppercase tracking-widest text-sky-600">Tahmini {language.language} Seviyesi</p>
                                              <span className="rounded-lg border border-sky-100 bg-sky-50 px-3 py-1.5 text-sm font-black text-sky-700">{language.level}</span>
                                          </div>
                                      ))}
                                  </div>
                              )}
                              {student.analysis?.language?.targetExam && (
                                  <div className="rounded-xl border border-violet-100 bg-white p-3">
                                       <div className="flex items-baseline gap-2">
                                           <p className="text-[10px] font-black uppercase tracking-widest text-violet-600">Hedeflenen Sınav</p>
                                           <p className="text-sm font-black text-slate-800">{student.analysis.language.targetExam}</p>
                                       </div>
                                       {student.analysis.language.recommendedLatestExamMonth && (
                                           <div className="mt-2 flex items-baseline gap-2 border-t border-violet-100 pt-2">
                                               <p className="text-[10px] font-black uppercase tracking-widest text-violet-600">Tavsiye Edilen En Geç Sınav Tarihi</p>
                                               <p className="text-sm font-black text-slate-800">{student.analysis.language.recommendedLatestExamMonth}</p>
                                           </div>
                                       )}
                                   </div>
                              )}
                              {student.analysis?.language?.preparationNotes?.trim() && (
                                  <div className="rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-md shadow-yellow-200/60 sm:col-span-2 lg:col-span-3">
                                      <p className="text-sm font-black uppercase tracking-widest text-amber-700">Hazırlık Notları</p>
                                      <p className="mt-1 text-base italic leading-relaxed text-amber-950">{student.analysis.language.preparationNotes}</p>
                                  </div>
                              )}
                         </div>
                         {student.analysis?.language?.languageNotes && (
                             <div className="mt-3 rounded-xl border border-sky-100 bg-white p-3">
                                 <p className="text-[10px] font-black uppercase tracking-widest text-sky-600">Dil Yeterliliği Notları</p>
                                 <p className="mt-1 text-xs leading-relaxed text-slate-700">{student.analysis.language.languageNotes}</p>
                             </div>
                         )}
                         {!student.analysis?.language?.hasTakenExam &&
                          !student.analysis?.language?.estimatedLevel &&
                          !student.analysis?.language?.targetExam &&
                          !student.analysis?.language?.otherLanguages?.length &&
                          !student.analysis?.language?.languageNotes && (
                             <p className="rounded-xl border border-dashed border-sky-200 bg-white/70 p-4 text-sm text-slate-500">Dil yeterliliği bilgisi girilmedi.</p>
                         )}
                     </AnalysisReportSection>

                      {(() => {
                           const selectedCountries = getSelectedPreferenceCountries().slice(0, 3);
                          const selectedDegrees: Array<{ degreeName: string; degreeNote?: string; preferenceNumber: number }> = [];
                          if (student.analysis?.preferences?.program1) {
                              selectedDegrees.push({
                                  degreeName: student.analysis.preferences.program1,
                                  degreeNote: student.analysis.preferences.program1Note,
                                  preferenceNumber: 1,
                              });
                          }
                          if (student.analysis?.preferences?.program2) {
                              selectedDegrees.push({
                                  degreeName: student.analysis.preferences.program2,
                                  degreeNote: student.analysis.preferences.program2Note,
                                  preferenceNumber: 2,
                              });
                          }
                          const departmentDecisionStatus = student.analysis?.preferences?.departmentDecisionStatus
                              || (student.analysis?.preferences?.isUndecidedAboutDepartment ? 'undecided' : undefined);
                          const showDepartmentRecommendation = !!departmentDecisionStatus;
                           const departmentRecommendation = departmentDecisionStatus === 'decided'
                               ? DEPARTMENT_DECIDED_RECOMMENDATION
                               : DEPARTMENT_COACHING_RECOMMENDATION;
                           const countryPreferenceNote = student.analysis?.preferences?.countryPreferenceNote?.trim();
                           const preferenceCount = selectedCountries.length + selectedDegrees.length;
                           const preferenceGridClass = preferenceCount >= 5
                               ? 'md:grid-cols-5'
                               : preferenceCount === 4
                                   ? 'md:grid-cols-4'
                                   : 'md:grid-cols-3';
                           const useCompactPreferenceCards = preferenceCount >= 4;

                           if (selectedCountries.length === 0 && selectedDegrees.length === 0 && !showDepartmentRecommendation && !countryPreferenceNote) return null;

                          return (
                              <AnalysisReportSection
                                  sectionKey="interested-education"
                                   title="ÜLKE VE BÖLÜM TERCİHLERİ"
                                  className="analysis-print-card analysis-print-preferences rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 shadow-sm"
                              >
                                  <div className="mb-4 flex items-center gap-2 pr-24">
                                      <Sparkles className="h-4 w-4 text-emerald-600" />
                                        <h3 className="text-sm font-black uppercase tracking-widest text-emerald-800">ÜLKE VE BÖLÜM TERCİHLERİ</h3>
                                   </div>

                                   <div className="space-y-3">
                                        {preferenceCount > 0 && (
                                            <div className={`grid grid-cols-1 gap-2 ${preferenceGridClass}`}>
                                               {selectedCountries.map(country => {
                                                   const countryCode = getCountryCode(country);
                                                   const configuredFlag = allCountriesData.find(item => (
                                                       item.name.toLocaleLowerCase('tr-TR') === country.toLocaleLowerCase('tr-TR')
                                                   ))?.flag;

                                                  return (
                                                        <div key={country} className={`analysis-print-country flex min-w-0 items-center rounded-xl border border-indigo-100 bg-white shadow-sm ${useCompactPreferenceCards ? 'gap-2 p-2' : 'gap-3 p-3'}`}>
                                                           <span className={`analysis-print-flag inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white text-xl shadow-sm ${useCompactPreferenceCards ? 'h-10 w-12' : 'h-14 w-20'}`}>
                                                               {isImageUrl(configuredFlag) ? (
                                                                   <img
                                                                      src={configuredFlag}
                                                                      alt={country}
                                                                      className="h-full w-full object-cover"
                                                                  />
                                                              ) : countryCode ? (
                                                                  <img
                                                                      src={`https://flagcdn.com/w80/${countryCode.toLowerCase()}.png`}
                                                                      alt={country}
                                                                      className="h-full w-full object-cover"
                                                                  />
                                                              ) : (
                                                                   getFlagEmoji(country)
                                                               )}
                                                           </span>
                                                           <span className={`${useCompactPreferenceCards ? 'text-xs' : 'text-sm'} min-w-0 break-words font-black leading-snug text-slate-800`}>{country}</span>
                                                       </div>
                                                   );
                                               })}
                                               {selectedDegrees.map(({ degreeName, degreeNote, preferenceNumber }) => {
                                                   const degree = mainDegreeDetails.find(item => normalizeDefinitionLookupValue(item.name) === normalizeDefinitionLookupValue(degreeName));

                                                   return (
                                                       <div key={`${preferenceNumber}-${degreeName}`} className={`flex min-w-0 items-center rounded-xl border border-indigo-100 bg-white shadow-sm ${useCompactPreferenceCards ? 'gap-2 p-2' : 'gap-3 p-3'}`}>
                                                           <div className={`aspect-square shrink-0 overflow-hidden rounded-xl border border-indigo-100 bg-indigo-50 ${useCompactPreferenceCards ? 'h-12 w-12' : 'h-20 w-20'}`}>
                                                               {degree?.imageUrl ? (
                                                                   <img src={degree.imageUrl} alt={degreeName} className="h-full w-full object-cover" />
                                                              ) : (
                                                                  <div className="flex h-full w-full items-center justify-center text-indigo-300">
                                                                      <GraduationCap className="h-7 w-7" />
                                                                  </div>
                                                              )}
                                                          </div>
                                                           <div className="min-w-0 flex-1">
                                                               <p className="mb-1 text-[10px] font-black uppercase tracking-widest text-indigo-500">{preferenceNumber}. Tercih</p>
                                                               <h4 className={`${useCompactPreferenceCards ? 'text-xs' : 'text-sm'} break-words font-black leading-snug text-slate-800`}>{degreeName}</h4>
                                                               {degreeNote && <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">{degreeNote}</p>}
                                                           </div>
                                                        </div>
                                                   );
                                               })}
                                            </div>
                                        )}
                                        {countryPreferenceNote && (
                                            <div className="rounded-xl border border-indigo-100 bg-white p-3 shadow-sm">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-500">Ülke Tercihi Notu</p>
                                                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">{countryPreferenceNote}</p>
                                            </div>
                                        )}
                                        {showDepartmentRecommendation && (
                                                 <div className="rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-md shadow-yellow-200/60">
                                                     <p className="text-sm font-black uppercase tracking-widest text-amber-700">Danışman Notu</p>
                                                     <p className="mt-1 text-base italic leading-relaxed text-amber-950">{departmentRecommendation}</p>
                                                </div>
                                        )}
                                   </div>
                               </AnalysisReportSection>
                          );
                      })()}

                    {renderCountryEducationReport()}

                     {/* Preferred Degrees Details */}
                     {student.analysis?.preferences && (
                        <div className="analysis-print-degree-grid grid grid-cols-1 gap-6 mb-6">
                            {[student.analysis.preferences.program1, student.analysis.preferences.program2]
                                .filter((p): p is string => !!p)
                                .map((progName) => {
                                    const degree = mainDegreeDetails.find(d => d.name === progName);
                                    if (!degree) return null;
                                    return (
                                        <AnalysisReportSection
                                            key={progName}
                                            sectionKey={`degree-${progName}`}
                                            title={`${progName} bölüm detayları`}
                                            className="analysis-print-card analysis-print-degree-card bg-white p-6 rounded-2xl border border-slate-200 shadow-sm print:border-slate-300 print:shadow-none h-full"
                                        >
                                            <div className="analysis-print-degree-header flex items-center gap-3 mb-4 pb-2 border-b border-slate-100">
                                                <div className="analysis-print-degree-image h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600 flex items-center justify-center">
                                                    {degree.imageUrl ? (
                                                        <img src={degree.imageUrl} alt={degree.name} className="h-full w-full object-cover" />
                                                    ) : (
                                                        <GraduationCap className="w-5 h-5" />
                                                    )}
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-slate-800">{degree.name}</h3>
                                                </div>
                                            </div>
                                            <div className="space-y-4">
                                                <div>
                                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Açıklama</label>
                                                    <p className="text-sm text-slate-600 leading-relaxed">{degree.description}</p>
                                                </div>
                                                <div className="grid grid-cols-1 gap-4">
                                                    <div>
                                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Kariyer Fırsatları</label>
                                                        <p className="text-sm text-slate-600">{degree.careerOpportunities}</p>
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Lisans Bölümleri</label>
                                                        <p className="text-sm text-slate-600 italic">{degree.aiImpact}</p>
                                                    </div>
                                                </div>

                                                <div className="pt-3 border-t border-slate-100">
                                                     <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Türkiye'de Sektör Durumu</label>
                                                     <p className="text-sm text-slate-600">{degree.sectorStatusTR}</p>
                                                </div>
                                            </div>
                                        </AnalysisReportSection>
                                    );
                                })}
                        </div>
                    )}

                    {currentStage !== PipelineStage.PROCESS && <div ref={universityOffersRef} className="scroll-mt-4">
                      <AnalysisReportSection
                          sectionKey="university-offers"
                          title="ÜNİVERSİTE ÖNERİLERİ"
                          className="analysis-print-card overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:border-slate-300 print:shadow-none"
                      >
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
                            <div>
                                <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-emerald-800">
                                    <GraduationCap className="h-5 w-5 text-emerald-600" />
                                    ÜNİVERSİTE ÖNERİLERİ
                                </h3>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2" data-pdf-hidden="true">
                                {universityOffers.length > 0 && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => setSelectedUniversityOfferIds(
                                                selectedUniversityOfferIds.length === universityOffers.length
                                                    ? []
                                                    : universityOffers.map(offer => offer.id)
                                            )}
                                            disabled={isRemovingSelectedOffers || removingUniversityOfferId !== null}
                                            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {selectedUniversityOfferIds.length === universityOffers.length ? 'Seçimi Kaldır' : 'Hepsini Seç'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => void removeSelectedUniversityOffers()}
                                            disabled={selectedUniversityOfferIds.length === 0 || isRemovingSelectedOffers || removingUniversityOfferId !== null}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            {isRemovingSelectedOffers
                                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                : <Trash2 className="h-3.5 w-3.5" />}
                                            Seçilenleri Sil ({selectedUniversityOfferIds.length})
                                        </button>
                                    </>
                                )}
                                <span className="rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-600">
                                    {universityOffers.length} Öneri
                                </span>
                            </div>
                        </div>

                        {universityOffers.length > 0 ? (
                            <>
                            <div className="mx-6 mt-6 rounded-sm border border-yellow-200 bg-yellow-100 p-4 shadow-md shadow-yellow-200/60">
                                <p className="text-sm font-black uppercase tracking-widest text-amber-700">Danışman Notu</p>
                                <p className="mt-1 text-base italic leading-relaxed text-amber-950">
                                    {student.firstName}, taleplerin doğrultusunda aşağıdaki okulları hazırladım. Bölüm linklerine tıklayarak içerikleri inceleyip başvuru yapma konusunda kararını bana iletir misin?
                                </p>
                            </div>
                            <div className="grid grid-cols-1 gap-4 p-6 lg:grid-cols-2">
                                {universityOffers.map(offer => {
                                    const university = allUniversities.find((item: any) => item.name === offer.universityName);
                                    const countryName = offer.country
                                        || university?.countries?.[0]
                                        || '';
                                    const countryCode = getCountryCode(countryName);
                                    const normalizedOfferProgramName = offer.programName.toLocaleLowerCase('tr-TR').trim();
                                    const program = (university?.programs || []).find((item: any) => {
                                        const normalizedProgramName = String(item.name || '').toLocaleLowerCase('tr-TR').trim();
                                        return normalizedProgramName === normalizedOfferProgramName
                                            || normalizedProgramName.includes(normalizedOfferProgramName);
                                    });
                                    const programName = program?.name || offer.programName;
                                    const programType = offer.programType || program?.type;
                                    const tuitionRange = offer.tuitionRange || program?.tuitionRange || university?.tuitionRange;
                                    const programLink = offer.programLink || program?.link;
                                    const currency = allCountriesData.find(country => (
                                        country.name.toLocaleLowerCase('tr-TR') === countryName.toLocaleLowerCase('tr-TR')
                                    ))?.currency || '';
                                    const isOfferSelected = selectedUniversityOfferIds.includes(offer.id);

                                    return (
                                        <div key={offer.id} className={`analysis-print-university-row flex h-full flex-col rounded-2xl border bg-gradient-to-br from-white to-indigo-50/40 p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${isOfferSelected ? 'border-indigo-400 ring-2 ring-indigo-100' : 'border-indigo-100 hover:border-indigo-200'}`}>
                                            <div className="flex items-start gap-3">
                                                <div className={`analysis-print-flag analysis-print-university-flag flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-white shadow-sm ${isPrintPreviewOpen ? 'h-24 w-24 p-1' : 'h-16 w-16 p-2'}`}>
                                                    {university?.logo ? (
                                                        <img src={university.logo} className="h-full w-full object-contain" alt={`${offer.universityName} logosu`} />
                                                    ) : (
                                                        <GraduationCap className="h-5 w-5 text-slate-300" />
                                                    )}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-black leading-snug text-slate-900">{offer.universityName}</p>
                                                    {countryName && (
                                                        <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                                                            {countryCode && <img src={`https://flagcdn.com/w20/${countryCode.toLowerCase()}.png`} alt="" className="h-3 w-4 rounded-sm object-cover" />}
                                                            {countryName}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex shrink-0 items-center gap-2" data-pdf-hidden="true">
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`${offer.universityName} - ${programName} önerisini seç`}
                                                        checked={isOfferSelected}
                                                        disabled={isRemovingSelectedOffers || removingUniversityOfferId !== null}
                                                        onChange={() => setSelectedUniversityOfferIds(previous => isOfferSelected
                                                            ? previous.filter(id => id !== offer.id)
                                                            : [...previous, offer.id])}
                                                        className="h-5 w-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => void removeUniversityOffer(offer.id)}
                                                        disabled={removingUniversityOfferId !== null || isRemovingSelectedOffers}
                                                        title="Önerilerden çıkar"
                                                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-500 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-50"
                                                    >
                                                        {removingUniversityOfferId === offer.id
                                                            ? <Loader2 className="h-4 w-4 animate-spin" />
                                                            : <Trash2 className="h-4 w-4" />}
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="mt-4 flex flex-1 flex-col rounded-xl border border-white bg-white/90 p-4 shadow-sm">
                                                <p className="mb-1 text-[10px] font-black uppercase tracking-widest text-indigo-500">Seçilen Bölüm</p>
                                                {programLink ? (
                                                    <a
                                                        href={programLink}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="inline-flex items-start gap-1.5 text-sm font-black leading-snug text-slate-900 transition hover:text-indigo-600 hover:underline"
                                                    >
                                                        {programName}
                                                        <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                                                    </a>
                                                ) : (
                                                    <div className="text-sm font-black leading-snug text-slate-900">{programName}</div>
                                                )}
                                                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                                                    <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${programType === 'Master' ? 'bg-purple-50 text-purple-600' : 'bg-blue-50 text-blue-600'}`}>
                                                        {programType || 'Bachelor'}
                                                    </span>
                                                    <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">
                                                        Yıllık Yaklaşık Ücret: {tuitionRange || 'Belirtilmedi'}{currency ? ` ${currency}` : ''}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            </>
                        ) : (
                            <div className="px-6 py-10 text-center">
                                <p className="text-sm font-semibold text-slate-500">Henüz üniversite önerisi eklenmedi.</p>
                                <p className="mt-1 text-xs text-slate-400">Aşağıdaki kartlardan okul ve bölümleri seçip “Üniversite Önerilerine Ekle” butonunu kullanın.</p>
                            </div>
                        )}
                      </AnalysisReportSection>
                    </div>}

                    {/* Suggested Universities – filtered from system */}
                     {!isPrintPreviewOpen && (() => {
                        const prefCountries = [
                            student.analysis?.preferences?.country1,
                            student.analysis?.preferences?.country2,
                            student.analysis?.preferences?.country3,
                        ].filter(Boolean) as string[];

                        const prefPrograms = [
                            student.analysis?.preferences?.program1,
                            student.analysis?.preferences?.program2,
                        ].filter(Boolean) as string[];

                        const prefBudget = student.analysis?.preferences?.budget || student.budget;
                        const normalizeProgramMatchValue = (value?: string) => (value || '').toLocaleLowerCase('tr-TR').trim();
                        const normalizedSuggestedFilter = normalizeProgramMatchValue(suggestedUniversityFilter);

                        const programMatchesPreferences = (program: any) => {
                            if (prefPrograms.length === 0) return true;

                            const programValues = [
                                program.name,
                                ...(program.groupNames || []),
                                ...(program.matched_departments || []),
                            ].map(normalizeProgramMatchValue);

                            return prefPrograms.some(prefProgram => {
                                const normalizedPreference = normalizeProgramMatchValue(prefProgram);

                                return programValues.some(value => value === normalizedPreference || value.includes(normalizedPreference));
                            });
                        };

                        const programMatchesSuggestedFilter = (program: any) => {
                            if (!normalizedSuggestedFilter) return true;

                            return [
                                program.name,
                                ...(program.groupNames || []),
                                ...(program.matched_departments || []),
                                program.type,
                                program.tuitionRange,
                            ].some(value => normalizeProgramMatchValue(value).includes(normalizedSuggestedFilter));
                        };

                        // Parse budget ceiling from student's budget range string
                        const budgetCeiling = (() => {
                            if (typeof prefBudget === 'number') return prefBudget;
                            if (typeof prefBudget === 'string') {
                                const m = String(prefBudget).replace(/\./g, '').match(/\d+/g);
                                if (m) return parseInt(m[m.length - 1], 10);
                            }
                            return Infinity;
                        })();

                        const filteredUnis = allUniversities.filter((uni: any) => {
                            const uniCountries: string[] = uni.countries || [];
                            const matchesCountry = prefCountries.length === 0 || 
                                uniCountries.some(c => prefCountries.includes(c));

                            const uniPrograms: any[] = uni.programs || [];
                            const matchesProgram = uniPrograms.some(programMatchesPreferences);

                            const uniTuition = uni.tuitionRange || '';
                            const matchesBudget = (() => {
                                if (!uniTuition || budgetCeiling === Infinity) return true;
                                const nums = uniTuition.replace(/\./g, '').match(/\d+/g);
                                if (!nums) return true;
                                const minTuition = parseInt(nums[0], 10);
                                return minTuition <= budgetCeiling;
                            })();

                            return matchesCountry && matchesProgram && matchesBudget;
                        });
                        const visibleFilteredUnis = normalizedSuggestedFilter
                            ? filteredUnis.filter((uni: any) => {
                                const universityMatchesFilter = [
                                    uni.name,
                                    ...(uni.countries || []),
                                ].some(value => normalizeProgramMatchValue(value).includes(normalizedSuggestedFilter));
                                const matchingPrograms = (uni.programs || []).filter(programMatchesPreferences);

                                return universityMatchesFilter || matchingPrograms.some(programMatchesSuggestedFilter);
                            })
                            : filteredUnis;
                        const getSuggestedProgramSelectionId = (uni: any, program: any) => `${uni.id || uni.name}::${program.id || program.name}`;
                        const selectedSuggestedProgramOffers = filteredUnis.flatMap((uni: any) => {
                            const country = (uni.countries || [])[0] || '';

                            return (uni.programs || [])
                                .filter(programMatchesPreferences)
                                .filter((program: any) => selectedSuggestedProgramIds.includes(getSuggestedProgramSelectionId(uni, program)))
                                .map((program: any) => ({
                                    id: getSuggestedProgramSelectionId(uni, program),
                                    universityName: uni.name,
                                    country,
                                    programName: program.name,
                                    programType: program.type,
                                    tuitionRange: program.tuitionRange,
                                    programLink: program.link,
                                }));
                        });
                        const visibleSuggestedProgramCards = visibleFilteredUnis.flatMap((uni: any) => {
                            const universityMatchesFilter = !normalizedSuggestedFilter || [
                                uni.name,
                                ...(uni.countries || []),
                            ].some(value => normalizeProgramMatchValue(value).includes(normalizedSuggestedFilter));
                            const allMatchingPrograms = (uni.programs || []).filter(programMatchesPreferences);
                            const matchingPrograms = universityMatchesFilter
                                ? allMatchingPrograms
                                : allMatchingPrograms.filter(programMatchesSuggestedFilter);

                            return matchingPrograms.map((program: any) => ({
                                uni,
                                program,
                                selectionId: getSuggestedProgramSelectionId(uni, program),
                                countryName: (uni.countries || [])[0] || '',
                            }));
                        });

                        return (
                            <div ref={suggestedUniversitiesRef} className="scroll-mt-4">
                            <AnalysisReportSection
                                sectionKey="suggested-universities"
                                title="UYGUN BÖLÜMLER"
                                className="analysis-print-card bg-white p-6 rounded-2xl border border-slate-200 shadow-sm print:border-slate-300 print:shadow-none"
                            >
                                    <div className="flex flex-col gap-4 mb-5 lg:flex-row lg:items-center lg:justify-between">
                                     <div>
                                         <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-sky-800">
                                               <GraduationCap className="w-5 h-5 text-sky-600" />
                                               UYGUN BÖLÜMLER
                                         </h3>
                                         <p className="text-xs text-slate-400 mt-0.5">Üniversite Araştırması sonuçları gibi kartlardan okul ve bölüm seçin</p>
                                     </div>
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center" data-pdf-hidden="true">
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                                            <input
                                                value={suggestedUniversityFilter}
                                                onChange={(event) => setSuggestedUniversityFilter(event.target.value)}
                                                placeholder="Okul veya bölüm filtrele..."
                                                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold text-slate-700 outline-none transition focus:border-indigo-300 focus:bg-white sm:w-64"
                                            />
                                        </div>
                                         <button
                                             type="button"
                                             onClick={() => addSuggestedProgramsAsOffers(selectedSuggestedProgramOffers)}
                                             disabled={selectedSuggestedProgramOffers.length === 0}
                                             className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-black text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                                         >
                                             Üniversite Önerilerine Ekle ({selectedSuggestedProgramOffers.length})
                                         </button>
                                         <span className="text-[10px] font-bold bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-full border border-indigo-100 uppercase tracking-wider">
                                             {visibleSuggestedProgramCards.length} Bölüm · {visibleFilteredUnis.length} Okul
                                         </span>
                                     </div>
                                 </div>

                                 {visibleSuggestedProgramCards.length === 0 ? (
                                     <div className="flex flex-col items-center justify-center py-10 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                         <AlertCircle className="w-8 h-8 text-slate-300 mb-2" />
                                         <p className="text-sm text-slate-500 italic">Tercihlerinize uyan üniversite ve bölüm bulunamadı.</p>
                                         <p className="text-[11px] text-slate-400 mt-1">Üniversite Arama'dan manuel ekleyebilirsiniz.</p>
                                     </div>
                                 ) : (
                                     <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                                         {visibleFilteredUnis.map((uni: any) => {
                                             const countryName = (uni.countries || [])[0] || '';
                                             const countryCode = getCountryCode(countryName);
                                             const currency = allCountriesData.find(country => (
                                                 country.name.toLocaleLowerCase('tr-TR') === countryName.toLocaleLowerCase('tr-TR')
                                             ))?.currency || '';
                                             const universityMatchesFilter = !normalizedSuggestedFilter || [
                                                 uni.name,
                                                 ...(uni.countries || []),
                                             ].some(value => normalizeProgramMatchValue(value).includes(normalizedSuggestedFilter));
                                             const allMatchingPrograms = (uni.programs || []).filter(programMatchesPreferences);
                                             const matchingPrograms = universityMatchesFilter
                                                 ? allMatchingPrograms
                                                 : allMatchingPrograms.filter(programMatchesSuggestedFilter);
                                             const selectableProgramIds = matchingPrograms
                                                 .filter((program: any) => !universityOffers.some(offer => offer.universityName === uni.name && offer.programName === program.name))
                                                 .map((program: any) => getSuggestedProgramSelectionId(uni, program));
                                             const isUniversitySelected = selectableProgramIds.length > 0
                                                 && selectableProgramIds.every((id: string) => selectedSuggestedProgramIds.includes(id));
                                             const isFullyAdded = matchingPrograms.length > 0 && selectableProgramIds.length === 0;
                                             const tuitionRange = uni.tuitionRange || matchingPrograms.find((program: any) => program.tuitionRange)?.tuitionRange;

                                             const toggleUniversitySelection = () => {
                                                 setSelectedSuggestedProgramIds(previous => isUniversitySelected
                                                     ? previous.filter(id => !selectableProgramIds.includes(id))
                                                     : Array.from(new Set([...previous, ...selectableProgramIds])));
                                             };

                                             return (
                                                 <article
                                                     key={uni.id || uni.name}
                                                     className={`analysis-print-university-row group flex min-h-[410px] flex-col rounded-[24px] border bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                                                         isUniversitySelected ? 'border-indigo-300 ring-2 ring-indigo-100' : isFullyAdded ? 'border-emerald-200' : 'border-slate-200'
                                                     }`}
                                                 >
                                                     <div className="flex items-start justify-between gap-4">
                                                         <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 p-3">
                                                             {uni.logo ? (
                                                                 <img src={uni.logo} alt={`${uni.name} logosu`} className="h-full w-full object-contain" />
                                                             ) : (
                                                                 <GraduationCap className="h-9 w-9 text-slate-300" />
                                                             )}
                                                         </div>
                                                         <input
                                                             data-pdf-hidden="true"
                                                             type="checkbox"
                                                             aria-label={`${uni.name} ve uygun bölümlerini seç`}
                                                             checked={isUniversitySelected || isFullyAdded}
                                                             disabled={isFullyAdded}
                                                             onChange={toggleUniversitySelection}
                                                             className="mt-10 h-5 w-5 shrink-0 rounded-full border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                                                         />
                                                     </div>

                                                     <h4 className="mt-4 text-sm font-black leading-snug text-slate-900">{uni.name}</h4>
                                                     <div className="mt-2 flex w-fit flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[10px] font-bold">
                                                         {countryCode && (
                                                             <img src={`https://flagcdn.com/w20/${countryCode.toLowerCase()}.png`} alt="" className="h-3.5 w-5 rounded-sm object-cover" />
                                                         )}
                                                         <span className="text-slate-600">{countryName || 'Ülke belirtilmedi'}</span>
                                                         {currency && <><span className="text-slate-300">⬢</span><span className="text-indigo-600">{currency}</span></>}
                                                         {tuitionRange && <><span className="text-slate-300">|</span><span className="text-emerald-600">{tuitionRange}</span></>}
                                                     </div>

                                                     <div className="mt-4 flex-1">
                                                         <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">Eşleşen Bölümler</p>
                                                         <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                                                             {matchingPrograms.map((program: any) => {
                                                                 const isProgramAdded = universityOffers.some(offer => offer.universityName === uni.name && offer.programName === program.name);
                                                                 const programSelectionId = getSuggestedProgramSelectionId(uni, program);
                                                                 const isProgramSelected = selectedSuggestedProgramIds.includes(programSelectionId);
                                                                 return (
                                                                     <div key={program.id || program.name} className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 transition ${isProgramAdded ? 'border-emerald-100 bg-emerald-50/60' : isProgramSelected ? 'border-indigo-200 bg-indigo-50' : 'border-transparent hover:border-slate-200 hover:bg-slate-50'}`}>
                                                                         <input
                                                                             data-pdf-hidden="true"
                                                                             type="checkbox"
                                                                             aria-label={`${program.name} bölümünü seç`}
                                                                             checked={isProgramSelected || isProgramAdded}
                                                                             disabled={isProgramAdded}
                                                                             onChange={(event) => {
                                                                                 const checked = event.target.checked;
                                                                                 setSelectedSuggestedProgramIds(previous => checked
                                                                                     ? Array.from(new Set([...previous, programSelectionId]))
                                                                                     : previous.filter(id => id !== programSelectionId));
                                                                             }}
                                                                             className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
                                                                         />
                                                                         <div className="min-w-0 flex-1">
                                                                             {program.link ? (
                                                                                 <a href={program.link} target="_blank" rel="noreferrer" className="block text-[11px] font-bold leading-snug text-slate-700 hover:text-indigo-600 hover:underline">
                                                                                     {program.name}
                                                                                 </a>
                                                                             ) : (
                                                                                 <p className="text-[11px] font-bold leading-snug text-slate-700">{program.name}</p>
                                                                             )}
                                                                             <p className="mt-0.5 text-[9px] font-semibold uppercase text-slate-400">
                                                                                 {program.type || 'Bachelor'}{program.tuitionRange ? ` ⬢ ${program.tuitionRange}` : ''}
                                                                                 {isProgramAdded ? ' • Önerilere eklendi' : ''}
                                                                             </p>
                                                                         </div>
                                                                     </div>
                                                                 );
                                                             })}
                                                         </div>
                                                     </div>

                                                     <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-4">
                                                         {uni.websiteUrl && (
                                                             <a href={uni.websiteUrl} target="_blank" rel="noreferrer" title="Üniversite web sitesi" className="text-slate-400 transition hover:text-indigo-600">
                                                                 <Globe className="h-4 w-4" />
                                                             </a>
                                                         )}
                                                         {uni.rankingUrl && (
                                                             <a href={uni.rankingUrl} target="_blank" rel="noreferrer" title="Üniversite sıralaması" className="text-slate-400 transition hover:text-amber-500">
                                                                 <Star className="h-4 w-4" />
                                                             </a>
                                                         )}
                                                         {isFullyAdded && (
                                                             <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-black text-emerald-600">
                                                                 <CheckCircle className="h-3.5 w-3.5" /> Önerilere Eklendi
                                                             </span>
                                                         )}
                                                     </div>
                                                 </article>
                                             );
                                         })}
                                     </div>
                                 )}
                            </AnalysisReportSection>
                            </div>
                         );
                     })()}

                    </div>
                    {isPrintPreviewOpen && (
                        <div
                            ref={printPreviewPagesRef}
                            className="flex min-w-max flex-col items-center gap-8 pb-8"
                            aria-label="A4 analiz raporu sayfaları"
                        />
                    )}
                    </div>
                    </div>
                    </FullscreenPortal>
        </div>
    )}
  </div>




      {/* Edit Analysis Modal */}
      {isEditModalOpen && (
        <div className={`fixed inset-0 ${isSidebarCollapsed ? 'left-20' : 'left-64'} bg-black/60 backdrop-blur-md flex items-center justify-center z-[9999] p-4 animate-fade-in-only print:hidden transition-all duration-300`}>
             <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[calc(100vh-100px)] flex flex-col overflow-hidden animate-fade-in">
                <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-white">
                    <div className="flex items-center gap-3">
                         <div className="p-2 bg-indigo-100 rounded-lg text-indigo-600">
                             <BrainCircuit className="w-6 h-6" />
                         </div>
                         <div>
                             <h3 className="text-lg font-bold text-slate-800">Öğrenci Analizi</h3>
                             <p className="text-sm text-slate-500">{student.firstName} {student.lastName}</p>
                         </div>
                    </div>
                     <button onClick={closeEditModal} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                        <X className="w-6 h-6 text-slate-400" />
                    </button>
                </div>
                
                 <div className="flex flex-1 overflow-hidden">
                    <div className="w-64 bg-slate-50 border-r border-slate-200 p-4 space-y-2 overflow-y-auto">
                         {[
                              { id: 'contact', label: 'İletişim Bilgileri', icon: Phone },
                            { id: 'language', label: 'Dil Yeterliliği', icon: Globe },
                            { id: 'academic', label: 'Akademik Durum', icon: GraduationCap },
                            { id: 'citizenship', label: 'Vatandaşlık', icon: Flag },
                            { id: 'preferences', label: 'Akademik Tercih', icon: BookOpen, visible: showsAcademicPreference },
                            { id: 'languageProgramPreference', label: 'Dil Eğitimi Tercihleri', icon: BookOpen, visible: showsLanguageProgramPreference || showsLanguageEducationPreference || showLanguageEducationProfileBox },
                            { id: 'highSchoolProgramPreference', label: 'Lise Programı Tercihi', icon: School, visible: showsHighSchoolProgramPreference },
                            { id: 'social', label: 'Sosyal & Spor', icon: Activity },
                            { id: 'budget', label: 'Eğitim Bütçesi', icon: Coins },
                        ].filter(tab => tab.visible !== false).map(tab => (
                            <button
                                key={tab.id}
                                 onClick={() => switchEditTab(tab.id)}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                                    activeEditTab === tab.id 
                                    ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200' 
                                    : 'text-slate-500 hover:bg-white/50 hover:text-slate-700'
                                }`}
                            >
                                <tab.icon className="w-4 h-4" />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                     <div className="flex-1 overflow-y-auto p-8 bg-white">
                         {(['contact', 'language', 'academic', 'citizenship', 'preferences', 'languageProgramPreference', 'highSchoolProgramPreference', 'social', 'budget'] as const).includes(activeEditTab as any) && (
                              <InterviewFill
                                  section={activeEditTab as any}
                                  editForm={editForm}
                                 contactInfo={editContactInfo}
                                 academicInfo={editAcademicInfo}
                                 gpaScale={gpaScale}
                                 targetDegree={student.targetDegree}
                                 countries={allCountries}
                                 programs={allPrograms}
                                 budgetRanges={tuitionRanges}
                                 onApply={handleInterviewApply}
                                 onApproveAdvice={handleInterviewAdvice}
                                 onUpdateNote={handleInterviewNote}
                                 onPendingChange={setInterviewHasPendingDraft}
                              />
                          )}
                        {activeEditTab === 'contact' && renderEditContact()}
                        {activeEditTab === 'language' && renderEditLanguage()}
                        {activeEditTab === 'academic' && renderEditAcademic()}
                        {activeEditTab === 'citizenship' && renderEditCitizenship()}
                        {activeEditTab === 'preferences' && renderEditPreferences()}
                        {activeEditTab === 'languageProgramPreference' && renderEditLanguageProgramPreference()}
                        {activeEditTab === 'highSchoolProgramPreference' && renderEditHighSchoolProgramPreference()}
                        {activeEditTab === 'social' && renderEditSocial()}
                        {activeEditTab === 'budget' && renderEditBudget()}
                    </div>
                </div>

                <div className="p-5 border-t border-slate-200 bg-white flex justify-end gap-3">
                    <button onClick={closeEditModal} className="px-6 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-medium hover:bg-slate-50 transition-colors">Vazgeç</button>
                    <button onClick={handleSaveAnalysis} className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-700 shadow-lg shadow-indigo-500/30 transition-all flex items-center gap-2">
                        <Save className="w-4 h-4" /> Analizi Kaydet
                    </button>
                </div>
             </div>
        </div>
      )}
    </div>
  );
};

export default StudentDetail;
