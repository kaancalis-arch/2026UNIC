import { FunctionsHttpError } from '@supabase/supabase-js';
import { UserRole } from '../types';
import { supabase } from './supabaseClient';
import { invalidateStudentListCache } from './studentService';

export type StudentAssignmentBranch = {
  id: string;
  name: string;
};

export type StudentAssignmentUser = {
  id: string;
  fullName: string;
  role: UserRole;
  branchId: string;
  parentUserId?: string;
};

export type StudentAssignmentOptions = {
  branches: StudentAssignmentBranch[];
  users: StudentAssignmentUser[];
};

export type StudentAssignmentInput = {
  studentIds: string[];
  branchId?: string | null;
  assignedUserId?: string | null;
  representativeUserId?: string | null;
};

type EdgeResponse = {
  success?: boolean;
  code?: string;
  error?: string;
  branches?: unknown[];
  users?: unknown[];
  changed_count?: number;
};

const EDGE_ERROR_MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Oturumunuz sona erdi. Lütfen yeniden giriş yapın.',
  INVALID_TOKEN: 'Oturumunuz sona erdi. Lütfen yeniden giriş yapın.',
  ACTOR_INACTIVE: 'Hesabınız aktif olmadığı için bu işlemi yapamazsınız.',
  FORBIDDEN: 'Bu öğrenciler için atama yetkiniz bulunmuyor.',
  VALIDATION_ERROR: 'Atama bilgileri geçersiz. Seçimleri kontrol edin.',
  INVALID_BRANCH: 'Yalnız aktif bir şube seçilebilir.',
  INVALID_HIERARCHY: 'Öğrenci ve sorumlu kullanıcı aynı aktif şubede olmalıdır.',
  STUDENT_NOT_FOUND: 'Seçilen öğrencilerden biri bulunamadı.',
  CONFLICT: 'Atama başka bir işlem nedeniyle tamamlanamadı. Listeyi yenileyin.',
  INTERNAL_ERROR: 'Öğrenci ataması tamamlanamadı. Lütfen tekrar deneyin.',
};

async function requireAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  const session = data.session;
  const expired = session?.expires_at !== undefined && session.expires_at * 1000 <= Date.now();
  if (error || !session?.access_token || expired) {
    throw new Error('Oturumunuz sona erdi. Lütfen yeniden giriş yapın.');
  }
  return session.access_token;
}

async function parseEdgeError(error: unknown, data?: unknown): Promise<never> {
  let body = data as EdgeResponse | undefined;
  if (error instanceof FunctionsHttpError && error.context instanceof Response) {
    try {
      body = await error.context.clone().json();
    } catch {}
  }
  throw new Error((body?.code && EDGE_ERROR_MESSAGES[body.code]) || 'Öğrenci ataması tamamlanamadı. Lütfen tekrar deneyin.');
}

async function invoke(body: Record<string, unknown>): Promise<EdgeResponse> {
  const token = await requireAccessToken();
  const { data, error } = await supabase.functions.invoke('student-assignments', {
    headers: { Authorization: `Bearer ${token}` },
    body,
  });
  if (error || !data?.success) await parseEdgeError(error, data);
  return data as EdgeResponse;
}

function isBranch(value: unknown): value is { id: string; name: string } {
  if (!value || typeof value !== 'object') return false;
  const branch = value as Record<string, unknown>;
  return typeof branch.id === 'string' && typeof branch.name === 'string';
}

function isUser(value: unknown): value is { id: string; full_name: string; role: UserRole; branch_id: string; parent_user_id?: string | null } {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'string' && typeof user.full_name === 'string' &&
    typeof user.role === 'string' && typeof user.branch_id === 'string';
}

async function getOptionsDirectly(branchId?: string | null): Promise<StudentAssignmentOptions> {
  let branchQuery = supabase
    .from('branches')
    .select('id, name')
    .eq('status', 'active')
    .order('name');
  if (branchId) branchQuery = branchQuery.eq('id', branchId);

  const { data: branches, error: branchError } = await branchQuery;
  if (branchError) throw new Error(branchError.message || 'Şubeler yüklenemedi.');

  const branchIds = (branches || []).map(branch => branch.id);
  if (branchIds.length === 0) return { branches: [], users: [] };

  const { data: users, error: userError } = await supabase
    .from('system_users')
    .select('id, full_name, role, branch_id, parent_user_id')
    .eq('status', 'active')
    .in('role', [UserRole.BRANCH_MANAGER, UserRole.CONSULTANT, UserRole.REPRESENTATIVE, UserRole.STUDENT_REPRESENTATIVE])
    .in('branch_id', branchIds)
    .order('full_name');
  if (userError) throw new Error(userError.message || 'Danışmanlar yüklenemedi.');

  return {
    branches: branches || [],
    users: (users || []).map(user => ({
      id: user.id,
      fullName: user.full_name,
      role: user.role as UserRole,
      branchId: user.branch_id,
      parentUserId: user.parent_user_id || undefined,
    })),
  };
}

const OPTIONS_CACHE_MS = 2 * 60 * 1000;
const optionsCache = new Map<string, { value: StudentAssignmentOptions; expiresAt: number }>();
const pendingOptions = new Map<string, Promise<StudentAssignmentOptions>>();

async function loadOptions(branchId?: string | null): Promise<StudentAssignmentOptions> {
  try {
    const body: Record<string, unknown> = { action: 'options' };
    if (branchId !== undefined) body.branch_id = branchId;
    const response = await invoke(body);
    if (!Array.isArray(response.branches) || !response.branches.every(isBranch) ||
      !Array.isArray(response.users) || !response.users.every(isUser)) {
      throw new Error('Atama seçenekleri güvenli biçimde yüklenemedi.');
    }
    return {
      branches: response.branches.map(branch => ({ id: branch.id, name: branch.name })),
      users: response.users.map(user => ({
        id: user.id,
        fullName: user.full_name,
        role: user.role,
        branchId: user.branch_id,
        parentUserId: user.parent_user_id || undefined,
      })),
    };
  } catch (edgeError) {
    console.warn('Atama seçenekleri Edge Function üzerinden yüklenemedi; doğrudan sorgu deneniyor.', edgeError);
    return getOptionsDirectly(branchId);
  }
}

export const studentAssignmentService = {
  async getOptions(branchId?: string | null): Promise<StudentAssignmentOptions> {
    const cacheKey = branchId ?? '__all__';
    const cached = optionsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = pendingOptions.get(cacheKey);
    if (pending) return pending;

    const request = loadOptions(branchId).then(value => {
      optionsCache.set(cacheKey, { value, expiresAt: Date.now() + OPTIONS_CACHE_MS });
      return value;
    }).finally(() => pendingOptions.delete(cacheKey));
    pendingOptions.set(cacheKey, request);
    return request;
  },

  async assign(input: StudentAssignmentInput): Promise<{ changedCount: number }> {
    const body: Record<string, unknown> = { action: 'assign', student_ids: input.studentIds };
    if (Object.prototype.hasOwnProperty.call(input, 'branchId')) body.branch_id = input.branchId;
    if (Object.prototype.hasOwnProperty.call(input, 'assignedUserId')) {
      body.assigned_user_id = input.assignedUserId;
    }
    if (Object.prototype.hasOwnProperty.call(input, 'representativeUserId')) {
      body.representative_user_id = input.representativeUserId;
    }
    const response = await invoke(body);
    if (!Number.isInteger(response.changed_count) || (response.changed_count as number) < 0) {
      throw new Error('Atama sonucu doğrulanamadı. Listeyi yenileyin.');
    }
    invalidateStudentListCache();
    return { changedCount: response.changed_count as number };
  },
};
