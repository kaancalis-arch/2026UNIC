import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { authorizeAuthenticatedActor } from '../_shared/authorization.ts';
import { corsHeaders, handleCors } from '../_shared/cors.ts';
import { errorResponse, jsonResponse, SafeError } from '../_shared/safeErrors.ts';
import { canManageTarget } from '../_shared/systemUserManagement.ts';
import { isUuid } from '../_shared/userHierarchy.ts';

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;
  const headers = corsHeaders(req);

  if (req.method !== 'POST') {
    return errorResponse(new SafeError('METHOD_NOT_ALLOWED', 'Yalnız POST metodu desteklenir.', 405), headers);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      throw new SafeError('CONFIGURATION_ERROR', 'Sunucu yapılandırması eksik.', 500);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const actor = await authorizeAuthenticatedActor(admin, req);
    const payload = await parsePayload(req);

    const { data: target, error: targetError } = await admin
      .from('system_users')
      .select('id, role, branch_id, parent_user_id, status')
      .eq('id', payload.id)
      .maybeSingle();
    if (targetError) {
      console.error('Şifresi yenilenecek kullanıcı okunamadı:', targetError);
      throw new SafeError('INTERNAL_ERROR', 'Kullanıcı bilgileri okunamadı.', 500);
    }
    if (!target) throw new SafeError('TARGET_NOT_FOUND', 'Kullanıcı bulunamadı.', 404);
    if (!(await canManageTarget(admin, actor, target))) {
      throw new SafeError('FORBIDDEN', 'Bu kullanıcının şifresini değiştirme yetkiniz bulunmuyor.', 403);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(payload.id, {
      password: payload.password,
    });
    if (updateError) {
      console.error('Kullanıcı şifresi yenilenemedi:', updateError);
      throw new SafeError('AUTH_UPDATE_FAILED', 'Kullanıcı şifresi yenilenemedi.', 400);
    }

    return jsonResponse({ success: true }, 200, headers);
  } catch (error) {
    return errorResponse(error, headers);
  }
});

async function parsePayload(req: Request): Promise<{ id: string; password: string }> {
  let value: unknown;
  try {
    value = await req.json();
  } catch (error) {
    console.error('Şifre yenileme isteği ayrıştırılamadı:', error);
    throw new SafeError('INVALID_JSON', 'Geçerli bir JSON istek gövdesi gönderilmelidir.', 400);
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new SafeError('VALIDATION_ERROR', 'Geçersiz istek gövdesi.', 400);
  }
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(field => !['id', 'password'].includes(field)) || !isUuid(input.id)) {
    throw new SafeError('VALIDATION_ERROR', 'Geçerli bir kullanıcı id alanı gönderilmelidir.', 400);
  }
  if (typeof input.password !== 'string' || input.password.length < 6 || input.password.length > 128) {
    throw new SafeError('VALIDATION_ERROR', 'Şifre 6 ile 128 karakter arasında olmalıdır.', 400);
  }
  return { id: input.id, password: input.password };
}
