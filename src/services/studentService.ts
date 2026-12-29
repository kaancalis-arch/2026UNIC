
import { supabase } from './supabaseClient';
import { Student, PipelineStage } from '../types';

// Helpers to map snake_case DB columns to camelCase TS props
function mapDbToStudent(row: any): Student {
    return {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        phone: row.phone,
        dob: row.dob,
        reminderDate: row.reminder_date,
        pipelineStage: row.pipeline_stage as PipelineStage,
        gpa: row.gpa,
        targetDegree: row.target_degree,
        targetCountries: row.target_countries || [],
        budget: row.budget || 0,
        englishLevel: row.english_level,
        interests: row.interests || [],
        targetPrograms: row.target_programs || [],
        avatarUrl: row.avatar_url,
        schoolName: row.school_name,
        currentGrade: row.current_grade,
        educationStatus: row.education_status,

        // Map individual DB columns to the parentInfo object
        parentInfo: {
            fullName: row.parent_name || '',
            relationship: row.relationship || '',
            phone: row.parent_phone || '',
            email: row.parent_email || ''
        },
        parent2Info: {
            fullName: row.parent2_name || '',
            relationship: row.parent2_relationship || '',
            phone: row.parent2_phone || '',
            email: row.parent2_email || ''
        },

        hasForeignCitizenship: row.has_foreign_citizenship,
        foreignCitizenshipNote: row.foreign_citizenship_note,
        hasGreenPassport: row.has_green_passport,
        analysis: row.analysis,
        documents: row.analysis?.documents || [],
        counselorNotes: row.counselor_notes,
        branchId: row.branch_id,
        // counselor_id is retained in the database to avoid a risky column rename.
        assignedUserId: row.counselor_id,
        representativeUserId: row.representative_id,
        studentUserId: row.student_user_id,
        analyseStatus: row.analyse_status,
        applications: row.applications || [],
        visaStatus: row.visa_status,
        visaApplicationDate: row.visa_application_date,
        visaType: row.visa_type,
        visaCountry: row.visa_country,
        visaReports: row.visa_reports || []
    };
}

type StudentDateField = 'dob' | 'reminderDate' | 'visaApplicationDate';

const STUDENT_DATE_FIELD_LABELS: Record<StudentDateField, string> = {
    dob: 'Doğum tarihi',
    reminderDate: 'Hatırlatma tarihi',
    visaApplicationDate: 'Vize başvuru tarihi'
};

function mapOptionalStudentDate(student: Partial<Student>, key: StudentDateField): string | null | undefined {
    if (!Object.prototype.hasOwnProperty.call(student, key)) return undefined;

    const value = student[key];
    if (value === '' || value === null || value === undefined) return null;

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (match) {
        const [, year, month, day] = match;
        const date = new Date(`${value}T00:00:00Z`);
        if (
            !Number.isNaN(date.getTime())
            && Number(year) > 0
            && date.getUTCFullYear() === Number(year)
            && date.getUTCMonth() + 1 === Number(month)
            && date.getUTCDate() === Number(day)
        ) {
            return value;
        }
    }

    throw new Error(`${STUDENT_DATE_FIELD_LABELS[key]} YYYY-MM-DD biçiminde geçerli bir tarih olmalıdır.`);
}

function mapStudentToDb(student: Partial<Student>): any {
    const dbObj: any = {
        first_name: student.firstName,
        last_name: student.lastName,
        email: student.email,
        phone: student.phone,
        dob: mapOptionalStudentDate(student, 'dob'),
        reminder_date: mapOptionalStudentDate(student, 'reminderDate'),
        pipeline_stage: student.pipelineStage,
        gpa: student.gpa,
        target_degree: student.targetDegree,
        target_countries: student.targetCountries,
        budget: student.budget,
        english_level: student.englishLevel,
        interests: student.interests,
        target_programs: student.targetPrograms,
        avatar_url: student.avatarUrl,
        school_name: student.schoolName,
        current_grade: student.currentGrade,
        education_status: student.educationStatus,

        // Map parentInfo object properties to individual DB columns
        parent_name: student.parentInfo?.fullName,
        relationship: student.parentInfo?.relationship,
        parent_phone: student.parentInfo?.phone,
        parent_email: student.parentInfo?.email,

        parent2_name: student.parent2Info?.fullName,
        parent2_relationship: student.parent2Info?.relationship,
        parent2_phone: student.parent2Info?.phone,
        parent2_email: student.parent2Info?.email,

        has_foreign_citizenship: student.hasForeignCitizenship,
        foreign_citizenship_note: student.foreignCitizenshipNote,
        has_green_passport: student.hasGreenPassport,
        analysis: student.analysis || student.documents !== undefined
            ? {
                ...(student.analysis || {}),
                ...(student.documents !== undefined ? {
                    documents: student.documents.map(document => {
                        if (!document.storagePath) return document;
                        const { url: _signedUrl, ...storedDocument } = document;
                        return storedDocument;
                    })
                } : {})
            }
            : undefined,
        counselor_notes: student.counselorNotes,
        branch_id: student.branchId === '' ? null : student.branchId,
        counselor_id: student.assignedUserId === '' ? null : student.assignedUserId,
        representative_id: student.representativeUserId === '' ? null : student.representativeUserId,
        analyse_status: student.analyseStatus,
        applications: student.applications,
        visa_status: student.visaStatus,
        visa_application_date: mapOptionalStudentDate(student, 'visaApplicationDate'),
        visa_type: student.visaType,
        visa_country: student.visaCountry,
        visa_reports: student.visaReports
    };

    // Remove undefined keys to avoid overwriting with nulls if using patch
    Object.keys(dbObj).forEach(key => dbObj[key] === undefined && delete dbObj[key]);
    return dbObj;
}

const STUDENT_LIST_CACHE_MS = 60 * 1000;
let studentListCache: { value: Student[]; expiresAt: number } | null = null;
let pendingStudentList: Promise<Student[]> | null = null;
let studentSummaryCache: { value: Student[]; expiresAt: number } | null = null;
let pendingStudentSummaryList: Promise<Student[]> | null = null;
const studentDetailCache = new Map<string, { value: Student; expiresAt: number }>();

// Keep the CRM overview payload small. Large JSON columns such as analysis,
// applications and visa_reports are fetched only when a profile is opened.
const STUDENT_SUMMARY_COLUMNS = [
    'id', 'first_name', 'last_name', 'email', 'phone', 'reminder_date',
    'pipeline_stage', 'target_countries', 'interests', 'target_programs',
    'branch_id', 'counselor_id', 'representative_id'
].join(',');

export function invalidateStudentListCache(): void {
    studentListCache = null;
    pendingStudentList = null;
    studentSummaryCache = null;
    pendingStudentSummaryList = null;
    studentDetailCache.clear();
}

async function fetchStudentSummaries(): Promise<Student[]> {
    if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
    const { data, error } = await supabase
        .from('student_profiles')
        .select(STUDENT_SUMMARY_COLUMNS)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Öğrenci liste sorgusu başarısız:', error);
        // Older deployments can have a different student_profiles schema.
        // Preserve CRM availability while the optimized projection is unsupported.
        return fetchAllStudents();
    }
    return (data || []).map(mapDbToStudent);
}

async function fetchAllStudents(): Promise<Student[]> {
    if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
    const { data, error } = await supabase
        .from('student_profiles')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Öğrenci sorgusu başarısız:', error);
        throw new Error('Öğrenciler yüklenemedi. Lütfen tekrar deneyin.');
    }
    if (!data) throw new Error('Öğrenci verisi alınamadı. Lütfen tekrar deneyin.');
    return data.map(mapDbToStudent);
}

export const studentService = {
    async getMine(userId: string): Promise<Student | null> {
        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        if (sessionError || !accessToken) throw new Error('Oturumunuz sona erdi. Lütfen yeniden giriş yapın.');

        const { data, error } = await supabase.functions.invoke('student-self-service', {
            headers: { Authorization: `Bearer ${accessToken}` },
            body: { operation: 'profile' },
        });
        if (error || !data?.success) {
            throw new Error(data?.error || 'Öğrenci profiliniz yüklenemedi.');
        }
        if (!data.profile) return null;
        if (data.profile.student_user_id !== userId) {
            throw new Error('Öğrenci hesabı bağlantısı doğrulanamadı.');
        }
        return mapDbToStudent(data.profile);
    },

    async getAll(forceRefresh = false): Promise<Student[]> {
        if (!forceRefresh && studentListCache && studentListCache.expiresAt > Date.now()) {
            return studentListCache.value;
        }
        if (!forceRefresh && pendingStudentList) return pendingStudentList;

        const request = fetchAllStudents().then(value => {
            studentListCache = { value, expiresAt: Date.now() + STUDENT_LIST_CACHE_MS };
            return value;
        }).finally(() => {
            if (pendingStudentList === request) pendingStudentList = null;
        });
        pendingStudentList = request;
        return request;
    },

    async getList(forceRefresh = false): Promise<Student[]> {
        if (!forceRefresh && studentSummaryCache && studentSummaryCache.expiresAt > Date.now()) {
            return studentSummaryCache.value;
        }
        if (!forceRefresh && pendingStudentSummaryList) return pendingStudentSummaryList;

        const request = fetchStudentSummaries().then(value => {
            studentSummaryCache = { value, expiresAt: Date.now() + STUDENT_LIST_CACHE_MS };
            return value;
        }).finally(() => {
            if (pendingStudentSummaryList === request) pendingStudentSummaryList = null;
        });
        pendingStudentSummaryList = request;
        return request;
    },

    async getById(id: string, forceRefresh = false): Promise<Student> {
        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
        const cached = studentDetailCache.get(id);
        if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.value;

        const { data, error } = await supabase
            .from('student_profiles')
            .select('*')
            .eq('id', id)
            .single();
        if (error || !data) throw new Error(error?.message || 'Öğrenci profili yüklenemedi.');

        const value = mapDbToStudent(data);
        studentDetailCache.set(id, { value, expiresAt: Date.now() + STUDENT_LIST_CACHE_MS });
        return value;
    },

    async findDuplicateContact(email?: string, phone?: string, excludeId?: string): Promise<Student | null> {
        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');

        const normalizedEmail = email?.trim().toLowerCase();
        const normalizedPhone = phone?.trim();

        try {
            if (normalizedEmail) {
                let emailQuery = supabase
                    .from('student_profiles')
                    .select('*')
                    .ilike('email', normalizedEmail)
                    .limit(1);

                if (excludeId) {
                    emailQuery = emailQuery.neq('id', excludeId);
                }

                const { data: emailData, error: emailError } = await emailQuery;

                if (emailError) {
                    throw new Error(emailError.message || 'E-posta kontrolü başarısız oldu');
                }

                if (emailData && emailData.length > 0) {
                    return mapDbToStudent(emailData[0]);
                }
            }

            if (normalizedPhone) {
                let phoneQuery = supabase
                    .from('student_profiles')
                    .select('*')
                    .eq('phone', normalizedPhone)
                    .limit(1);

                if (excludeId) {
                    phoneQuery = phoneQuery.neq('id', excludeId);
                }

                const { data: phoneData, error: phoneError } = await phoneQuery;

                if (phoneError) {
                    throw new Error(phoneError.message || 'Telefon kontrolü başarısız oldu');
                }

                if (phoneData && phoneData.length > 0) {
                    return mapDbToStudent(phoneData[0]);
                }
            }

            return null;
        } catch (err: any) {
            console.error('Error in studentService.findDuplicateContact:', err);
            throw err;
        }
    },

    async create(student: Partial<Student>): Promise<Student> {
        if (!student.targetPrograms || student.targetPrograms.length === 0) {
            throw new Error('En az bir program seçilmelidir.');
        }

        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');

        const dbStudent = mapStudentToDb(student);
        try {
            const { data, error } = await supabase
                .from('student_profiles')
                .insert([dbStudent])
                .select()
                .single();

            if (error) {
                // Throw a readable error so the UI can display it
                throw new Error(error.message || "Database insert failed");
            }
            if (!data) throw new Error("No data returned from insert");

            const createdStudent = mapDbToStudent(data);
            invalidateStudentListCache();
            return createdStudent;
        } catch (err: any) {
            console.error('Error in studentService.create:', err);
            throw err; // Re-throw to be caught by the UI
        }
    },

    async update(id: string, updates: Partial<Student>): Promise<void> {
        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');

        const updatesAssignment = updates.assignedUserId !== undefined || updates.representativeUserId !== undefined || updates.branchId !== undefined;
        if (updatesAssignment) {
            const { data: currentStudent, error } = await supabase
                .from('student_profiles')
                .select('branch_id, counselor_id, representative_id')
                .eq('id', id)
                .single();

            if (error) throw new Error(error.message || 'Öğrenci atama bilgisi okunamadı.');
            const requestedBranchId = updates.branchId === undefined
                ? currentStudent.branch_id
                : updates.branchId || null;
            const requestedAssignedUserId = updates.assignedUserId === undefined
                ? currentStudent.counselor_id
                : updates.assignedUserId || null;
            const requestedRepresentativeId = updates.representativeUserId === undefined
                ? currentStudent.representative_id
                : updates.representativeUserId || null;
            if (requestedBranchId !== currentStudent.branch_id || requestedAssignedUserId !== currentStudent.counselor_id || requestedRepresentativeId !== currentStudent.representative_id) {
                throw new Error('Şube ve sorumlu değişikliklerini Öğrenci Atamaları sayfasından yapın.');
            }
        }

        const dbUpdates = mapStudentToDb(updates);
        delete dbUpdates.branch_id;
        delete dbUpdates.counselor_id;
        delete dbUpdates.representative_id;

        try {
            const { data, error } = await supabase
                .from('student_profiles')
                .update(dbUpdates)
                .eq('id', id)
                .select('id')
                .maybeSingle();

            if (error) {
                console.error('Supabase update failed:', error.message);
                throw new Error(error.message);
            }
            if (!data || data.id !== id) {
                throw new Error('Öğrenci kaydı bulunamadı veya bu kayıt için güncelleme yetkiniz yok.');
            }
            invalidateStudentListCache();
        } catch (err: any) {
            console.error('Unexpected error updating student:', err);
            throw err;
        }
    },

    async delete(id: string): Promise<void> {
        if (!supabase) throw new Error('Supabase yapılandırması bulunamadı.');
        try {
            const { data, error } = await supabase.from('student_profiles').delete().eq('id', id).select();

            if (error) {
                console.error('Supabase delete failed:', error.message);
                throw new Error(error.message);
            }

            // Supabase RLS (Row Level Security) kurallarında DELETE izni (Policy) yoksa, hata (error) döndürmek 
            // yerine 0 satır silip boş bir array döndürür. Bu durumu yakalayalım:
            if (!data || data.length === 0) {
                throw new Error("VERİTABANI YETKİ HATASI: Kayıt silinemedi. Lütfen Supabase'de 'student_profiles' tablosu için DELETE RLS Policy (Silme izni) eklediğinizden emin olun.");
            }
            invalidateStudentListCache();
        } catch (err: any) {
            console.error('Unexpected error deleting student:', err);
            throw err;
        }
    }
};
