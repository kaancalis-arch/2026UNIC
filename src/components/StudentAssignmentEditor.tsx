import { useEffect, useMemo, useState } from 'react';
import { Building2, Loader2, Save, UserRoundCog, Users } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  studentAssignmentService,
  type StudentAssignmentOptions,
} from '../services/studentAssignmentService';
import { UserRole } from '../types';

type Props = {
  studentId: string;
  branchId?: string;
  assignedUserId?: string;
  representativeUserId?: string;
  onAssigned: (assignment: { branchId: string; assignedUserId: string; representativeUserId?: string }) => void;
};

const ADMIN_ROLES = new Set([UserRole.SUPER_ADMIN, UserRole.ADMIN]);
const PRIMARY_ROLES = new Set([UserRole.BRANCH_MANAGER, UserRole.CONSULTANT]);
const REPRESENTATIVE_ROLES = new Set([UserRole.REPRESENTATIVE, UserRole.STUDENT_REPRESENTATIVE]);

export default function StudentAssignmentEditor({
  studentId,
  branchId,
  assignedUserId,
  representativeUserId,
  onAssigned,
}: Props) {
  const { currentUser } = useAuth();
  const [options, setOptions] = useState<StudentAssignmentOptions>({ branches: [], users: [] });
  const [selectedBranchId, setSelectedBranchId] = useState(branchId || '');
  const [selectedPrimaryId, setSelectedPrimaryId] = useState(assignedUserId || '');
  const [selectedRepresentativeId, setSelectedRepresentativeId] = useState(representativeUserId || '');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');

  const isAdmin = !!currentUser && ADMIN_ROLES.has(currentUser.role);
  const canManage = !!currentUser && [
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.BRANCH_MANAGER,
  ].includes(currentUser.role);

  useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    setIsLoading(true);
    studentAssignmentService.getOptions(isAdmin ? undefined : currentUser?.branch_id || null).then(result => {
      if (cancelled) return;
      setOptions(result);
    }).catch(error => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : 'Atama seçenekleri yüklenemedi.');
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => { cancelled = true; };
  }, [canManage, currentUser?.branch_id, isAdmin]);

  useEffect(() => {
    setSelectedBranchId(branchId || currentUser?.branch_id || '');
    setSelectedPrimaryId(assignedUserId || (currentUser && PRIMARY_ROLES.has(currentUser.role) ? currentUser.id : ''));
    setSelectedRepresentativeId(representativeUserId || '');
  }, [studentId, branchId, assignedUserId, representativeUserId, currentUser]);

  const primaryUsers = useMemo(() => options.users.filter(user => (
    user.branchId === selectedBranchId && PRIMARY_ROLES.has(user.role)
  )), [options.users, selectedBranchId]);
  const representatives = useMemo(() => options.users.filter(user => (
    user.branchId === selectedBranchId
    && REPRESENTATIVE_ROLES.has(user.role)
  )), [options.users, selectedBranchId]);

  useEffect(() => {
    if (selectedRepresentativeId && !representatives.some(user => user.id === selectedRepresentativeId)) {
      setSelectedRepresentativeId('');
    }
  }, [representatives, selectedRepresentativeId]);

  if (!canManage) return null;

  const save = async () => {
    if (!selectedBranchId || !selectedPrimaryId) {
      setMessage('Şube ve Danışman seçimi zorunludur.');
      return;
    }
    setIsSaving(true);
    setMessage('');
    try {
      const assignment: Parameters<typeof studentAssignmentService.assign>[0] = {
        studentIds: [studentId],
        assignedUserId: selectedPrimaryId,
      };
      if (isAdmin) assignment.branchId = selectedBranchId;
      if ((selectedRepresentativeId || '') !== (representativeUserId || '')) {
        assignment.representativeUserId = selectedRepresentativeId || null;
      }
      await studentAssignmentService.assign(assignment);
      onAssigned({
        branchId: selectedBranchId,
        assignedUserId: selectedPrimaryId,
        representativeUserId: selectedRepresentativeId || undefined,
      });
      setMessage('Öğrenci ataması güncellendi.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Öğrenci ataması güncellenemedi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="w-fit max-w-full print:hidden">
      {isLoading ? <div className="flex items-center gap-2 px-1 text-sm text-slate-300"><Loader2 className="h-4 w-4 animate-spin" /> Seçenekler yükleniyor...</div> : (
        <div className="grid grid-cols-[128px_140px_132px_82px] items-center justify-start gap-1.5">
          <label className="block">
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-indigo-200" />
            <select value={selectedBranchId} disabled={!isAdmin || isSaving} onChange={event => {
              setSelectedBranchId(event.target.value);
              setSelectedPrimaryId('');
              setSelectedRepresentativeId('');
            }} className="h-8 w-full truncate rounded-lg border border-white/15 bg-white/10 py-1.5 pl-8 pr-2 text-[11px] text-white outline-none transition-colors hover:bg-white/15 disabled:bg-white/5 disabled:text-slate-300 [&>option]:text-slate-900">
              <option value="">Şube seçin</option>
              {options.branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
            </div>
          </label>
          <label className="block">
            <div className="relative">
              <Users className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-indigo-200" />
            <select value={selectedPrimaryId} disabled={!selectedBranchId || isSaving} onChange={event => {
              setSelectedPrimaryId(event.target.value);
              setSelectedRepresentativeId('');
            }} className="h-8 w-full truncate rounded-lg border border-white/15 bg-white/10 py-1.5 pl-8 pr-2 text-[11px] text-white outline-none transition-colors hover:bg-white/15 disabled:bg-white/5 disabled:text-slate-300 [&>option]:text-slate-900">
              <option value="">Danışman seçin</option>
              {primaryUsers.map(user => <option key={user.id} value={user.id}>{user.fullName}</option>)}
            </select>
            </div>
          </label>
          <label className="block">
            <div className="relative">
              <UserRoundCog className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-indigo-200" />
              <select value={selectedRepresentativeId} disabled={!selectedBranchId || isSaving} onChange={event => setSelectedRepresentativeId(event.target.value)} className={`h-8 w-full truncate rounded-lg border border-white/15 bg-white/10 py-1.5 pl-8 pr-2 text-[11px] outline-none transition-colors hover:bg-white/15 disabled:bg-white/5 disabled:text-slate-300 [&>option]:text-slate-900 ${selectedRepresentativeId ? 'text-white' : 'text-slate-400'}`}>
                <option value="">Temsilci seçin</option>
                {representatives.map(user => <option key={user.id} value={user.id}>{user.fullName}</option>)}
              </select>
            </div>
          </label>
          <button type="button" onClick={() => void save()} disabled={isSaving || !selectedBranchId || !selectedPrimaryId} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-white/25 disabled:opacity-50">
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}{isSaving ? 'Bekleyin' : 'Kaydet'}
          </button>
        </div>
      )}
      {message && <p className="mt-1 px-1 text-[10px] font-medium text-slate-300">{message}</p>}
    </section>
  );
}
