import React from 'react';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Map,
  Settings as SettingsIcon,
  LogOut,
  User,
  ChevronRight,
  ChevronDown as ChevronDownIcon,
  ShieldCheck,
  ClipboardCheck,
  Award,
  CalendarDays,
  CheckCircle,
  UserRoundCog,
  FolderOpen,
} from 'lucide-react';
import { SystemUser, UserRole } from '../types';
import { canAccessPage } from '../auth/permissions';
import { getPublicStorageUrl } from '../services/supabaseClient';

const UNIC_DARK_LOGO_URL = getPublicStorageUrl('Unic_Main', 'UNIC Dark Logo.png');

const ResearchIcon: React.FC<{ className?: string }> = ({ className }) => (
  <span className={`${className || ''} inline-flex items-center justify-center text-base leading-none`}>📊</span>
);

interface SidebarProps {
  currentPage: string;
  setPage: (page: string) => void;
  currentUser: SystemUser;
  onLogout: () => void | Promise<void>;
  isCollapsed: boolean;
  onToggle: () => void;
  isMobileOpen: boolean;
  onMobileClose: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: any;
  subItems?: NavItem[];
}

const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  setPage,
  currentUser,
  onLogout,
  isCollapsed,
  onToggle,
  isMobileOpen,
  onMobileClose,
}: SidebarProps) => {
  const getSystemSettingsItems = (): NavItem[] => {
    const items: NavItem[] = [];
    if (canAccessPage(currentUser, 'settings')) {
      items.push({ id: 'settings', label: 'Genel Ayarlar', icon: SettingsIcon });
    }
    if (canAccessPage(currentUser, 'student-assignments')) {
      items.push({ id: 'student-assignments', label: 'Öğrenci Atamaları', icon: UserRoundCog });
    }
    if (canAccessPage(currentUser, 'university-research')) {
      items.push({ id: 'university-research', label: 'Üniversite Araştırma', icon: ResearchIcon });
    }
    if (canAccessPage(currentUser, 'user-management') && !canAccessPage(currentUser, 'settings')) {
      items.push({ id: 'user-management', label: 'Kullanıcı Yönetimi', icon: Users });
    }
    return items;
  };

  const getNavItems = (): NavItem[] => {
    const role = currentUser.role;
    const baseItems: NavItem[] = [];

    if (canAccessPage(currentUser, 'dashboard')) {
      baseItems.push({ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard });
    }

    if (canAccessPage(currentUser, 'students')) {
      baseItems.push({ id: 'students', label: 'CRM Öğrenci Takip', icon: Users });
    }

    if (role === UserRole.STUDENT) {
      baseItems.push({ id: 'my-profile', label: 'Profilim', icon: User });
      baseItems.push({ id: 'my-roadmap', label: 'Yol Haritam', icon: Map });
      baseItems.push({ id: 'files', label: 'Dosyalarım', icon: FolderOpen });
    } else {
      baseItems.push({ id: 'universities', label: 'Üniversite Araştırması', icon: GraduationCap });
      baseItems.push({ id: 'calendar', label: 'Takvim', icon: CalendarDays });
      baseItems.push({ id: 'roadmap', label: 'Yol Haritası', icon: Map });
    }

    baseItems.push({
      id: 'visa',
      label: 'Vize',
      icon: ShieldCheck,
      subItems: [
        { id: 'visa-results', label: 'Sonuçlar', icon: Award },
        { id: 'visa-checklist', label: 'Kontrol Listesi', icon: ClipboardCheck },
        { id: 'visa-control', label: 'Vize Kontrol Formu', icon: CheckCircle },
      ]
    });

    return baseItems
      .map((item) => ({
        ...item,
        subItems: item.subItems?.filter((subItem) => canAccessPage(currentUser, subItem.id)),
      }))
      .filter((item) => item.subItems ? item.subItems.length > 0 : canAccessPage(currentUser, item.id));
  };

  const navItems = getNavItems();
  const systemSettingsItems = getSystemSettingsItems();
  const [expandedItems, setExpandedItems] = React.useState<string[]>([]);

  const activeMenuPage = ({
    'student-detail': 'students',
    'university-detail': 'settings',
    'department-keyword-rules': 'settings',
    statistics: 'dashboard',
  } as Record<string, string>)[currentPage] || currentPage;

  const isNavItemActive = (item: NavItem) => (
    activeMenuPage === item.id
    || !!item.subItems?.some(subItem => subItem.id === activeMenuPage)
  );

  const toggleExpand = (id: string) => {
    setExpandedItems((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
  };

  return (
    <aside className={`fixed left-0 top-0 z-50 flex h-dvh w-72 flex-col bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 text-white shadow-2xl transition-all duration-300 md:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'} ${isCollapsed ? 'md:w-20' : 'md:w-64'}`}>
      <div className={`flex items-center justify-center border-b border-slate-800 p-4 transition-all duration-300 ${isCollapsed ? 'md:px-0' : ''}`}>
        <img
          src={UNIC_DARK_LOGO_URL}
          alt="UNIC logo"
          className={`h-24 w-auto max-w-[240px] shrink-0 rounded-2xl bg-transparent object-contain ${isCollapsed ? 'md:h-14 md:w-14' : 'md:h-28 md:max-w-[220px]'}`}
        />
      </div>

      <button
        type="button"
        onClick={onMobileClose}
        className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg text-2xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white md:hidden"
        aria-label="Menüyü kapat"
      >
        ×
      </button>

      <button
        onClick={onToggle}
        className="absolute -right-3 top-20 z-50 hidden h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition-colors hover:bg-indigo-500 md:flex"
        aria-label={isCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
      >
        {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rotate-180" />}
      </button>

      <div className="flex-1 space-y-1 overflow-x-hidden overflow-y-auto px-3 py-6">
        {navItems.map((item) => {
          const Icon = item.icon;
          const hasSubItems = item.subItems && item.subItems.length > 0;
          const isActive = isNavItemActive(item);
          const isExpanded = expandedItems.includes(item.id);

          return (
            <div key={item.id} className="space-y-1">
              <button
                onClick={() => {
                  if (hasSubItems) {
                    if (isCollapsed) {
                      setPage(item.subItems![0].id);
                    } else {
                      toggleExpand(item.id);
                    }
                  } else {
                    setPage(item.id);
                  }
                }}
                title={isCollapsed ? item.label : ''}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 ring-inset transition-all duration-200 ${isCollapsed ? 'md:justify-center md:gap-0 md:p-3' : ''} ${isActive ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg shadow-indigo-950/30 ring-1 ring-indigo-300/60' : 'text-slate-400 hover:bg-indigo-500/20 hover:text-white hover:ring-1 hover:ring-indigo-400/40'}`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className={`flex-1 truncate text-left text-sm font-semibold ${isCollapsed ? 'md:hidden' : ''}`}>{item.label}</span>
                {hasSubItems && (
                  <span className={isCollapsed ? 'md:hidden' : ''}>
                    {isExpanded ? <ChevronDownIcon className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </span>
                )}
              </button>

              {hasSubItems && isExpanded && (
                <div className={`ml-9 space-y-1 animate-fade-in ${isCollapsed ? 'md:hidden' : ''}`}>
                  {item.subItems.map((subItem) => {
                    const SubIcon = subItem.icon;
                    const isSubActive = activeMenuPage === subItem.id;

                    return (
                      <button
                        key={subItem.id}
                        onClick={() => setPage(subItem.id)}
                        aria-current={isSubActive ? 'page' : undefined}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 ring-inset transition-all duration-200 ${isSubActive ? 'bg-indigo-500/30 font-semibold text-white ring-1 ring-indigo-400/60' : 'text-slate-400 hover:bg-indigo-500/15 hover:text-white'}`}
                      >
                        <SubIcon className="h-4 w-4 shrink-0" />
                        <span className="truncate text-sm">{subItem.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className={`space-y-2 border-t border-slate-800 p-4 transition-all duration-300 ${isCollapsed ? 'md:px-2' : ''}`}>
        {systemSettingsItems.length > 0 && (
          <div className="space-y-1">
            <button
              onClick={() => {
                if (isCollapsed) {
                  setPage(systemSettingsItems[0].id);
                } else {
                  toggleExpand('system-settings');
                }
              }}
              title={isCollapsed ? 'Sistem Ayarları' : ''}
              aria-current={systemSettingsItems.some(item => item.id === activeMenuPage) ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 ring-inset transition-all ${isCollapsed ? 'md:justify-center md:gap-0 md:p-3' : ''} ${systemSettingsItems.some(item => item.id === activeMenuPage) ? 'bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg ring-1 ring-indigo-300/60' : 'text-slate-400 hover:bg-indigo-500/20 hover:text-white hover:ring-1 hover:ring-indigo-400/40'}`}
            >
              <SettingsIcon className="h-5 w-5 shrink-0" />
              <span className={`flex-1 text-left text-sm font-semibold ${isCollapsed ? 'md:hidden' : ''}`}>Sistem Ayarları</span>
              <span className={isCollapsed ? 'md:hidden' : ''}>
                {expandedItems.includes('system-settings') ? <ChevronDownIcon className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </span>
            </button>

            {expandedItems.includes('system-settings') && (
              <div className={`ml-9 space-y-1 animate-fade-in ${isCollapsed ? 'md:hidden' : ''}`}>
                {systemSettingsItems.map((item) => {
                  const ItemIcon = item.icon;
                  const isActive = activeMenuPage === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setPage(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 ring-inset transition-all duration-200 ${isActive ? 'bg-indigo-500/30 font-semibold text-white ring-1 ring-indigo-400/60' : 'text-slate-400 hover:bg-indigo-500/15 hover:text-white'}`}
                    >
                      <ItemIcon className="h-4 w-4 shrink-0" />
                      <span className="truncate text-sm">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div
          className={`flex w-full items-center gap-3 rounded-xl border border-slate-800 bg-slate-800/50 px-3 py-3 ${isCollapsed ? 'md:justify-center md:gap-0 md:p-2' : ''}`}
          title={isCollapsed ? `${currentUser.full_name} (${currentUser.role})` : undefined}
        >
          <div className="relative shrink-0">
            {currentUser.avatarUrl ? (
              <img src={currentUser.avatarUrl} alt="" className="h-8 w-8 rounded-full bg-slate-700 object-cover" />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-slate-300">
                <User className="h-4 w-4" />
              </div>
            )}
            <div className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-slate-900 ${
              currentUser.role === UserRole.SUPER_ADMIN ? 'bg-red-500' :
              currentUser.role === UserRole.ADMIN ? 'bg-purple-500' :
              currentUser.role === UserRole.BRANCH_MANAGER ? 'bg-blue-500' :
              currentUser.role === UserRole.CONSULTANT ? 'bg-indigo-500' :
              currentUser.role === UserRole.REPRESENTATIVE ? 'bg-green-500' :
              currentUser.role === UserRole.STUDENT_REPRESENTATIVE ? 'bg-yellow-500' :
              'bg-amber-500'
            }`} />
          </div>
          <div className={`min-w-0 flex-1 ${isCollapsed ? 'md:hidden' : ''}`}>
            <p className="truncate text-sm font-medium text-white">{currentUser.full_name}</p>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{currentUser.role}</p>
          </div>
        </div>

         <button
           onClick={() => void onLogout()}
           title={isCollapsed ? 'Çıkış Yap' : ''}
           className={`flex w-full items-center gap-3 rounded-xl px-4 py-2 text-xs font-medium text-rose-400 transition-colors hover:bg-slate-800 hover:text-rose-300 ${isCollapsed ? 'md:justify-center md:gap-0 md:p-3' : ''}`}
         >
           <LogOut className="h-4 w-4 shrink-0" />
           <span className={isCollapsed ? 'md:hidden' : ''}>Çıkış Yap</span>
         </button>
      </div>
    </aside>
  );
};

export default Sidebar;
