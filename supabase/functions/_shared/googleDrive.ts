const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

type ServiceAccountConfig = {
  mode: 'service_account';
  clientEmail: string;
  privateKey: string;
  rootFolderId: string;
  impersonatedUser?: string;
};

type OAuthConfig = {
  mode: 'oauth';
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  rootFolderId: string;
};

type DriveConfig = ServiceAccountConfig | OAuthConfig;

export type DriveStudent = {
  id: string;
  first_name: string | null;
  last_name: string | null;
};

export type DriveUploadResult = {
  fileId: string;
  folderId: string;
};

export async function uploadStudentDocumentToDrive(
  student: DriveStudent,
  documentId: string,
  originalName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<DriveUploadResult> {
  const config = readConfig();
  const accessToken = await createAccessToken(config);
  const folderId = await findOrCreateStudentFolder(config, accessToken, student);
  const boundary = `unic_${crypto.randomUUID().replaceAll('-', '')}`;
  const metadata = {
    name: originalName,
    parents: [folderId],
    appProperties: {
      unicStudentId: student.id,
      unicDocumentId: documentId,
    },
  };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    bytes,
    `\r\n--${boundary}--`,
  ]);
  const response = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  const result = await driveJson(response, 'Google Drive evrak yüklemesi başarısız oldu.');
  if (typeof result.id !== 'string') throw new Error('Google Drive dosya kimliği alınamadı.');
  return { fileId: result.id, folderId };
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const config = readConfig();
  const accessToken = await createAccessToken(config);
  const response = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?supportsAllDrives=true`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    await driveJson(response, 'Google Drive dosyası silinemedi.');
  }
}

async function findOrCreateStudentFolder(config: DriveConfig, accessToken: string, student: DriveStudent) {
  const query = [
    `'${escapeQueryValue(config.rootFolderId)}' in parents`,
    `mimeType = '${FOLDER_MIME_TYPE}'`,
    'trashed = false',
    `appProperties has { key='unicStudentId' and value='${escapeQueryValue(student.id)}' }`,
  ].join(' and ');
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id)',
    pageSize: '1',
    spaces: 'drive',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  const listResponse = await fetch(`${DRIVE_FILES_URL}?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const listed = await driveJson(listResponse, 'Google Drive öğrenci klasörü aranamadı.');
  if (Array.isArray(listed.files) && typeof listed.files[0]?.id === 'string') return listed.files[0].id;

  const fullName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || 'Öğrenci';
  const createResponse = await fetch(`${DRIVE_FILES_URL}?supportsAllDrives=true&fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: `${sanitizeFolderName(fullName)} - ${student.id}`,
      mimeType: FOLDER_MIME_TYPE,
      parents: [config.rootFolderId],
      appProperties: { unicStudentId: student.id },
    }),
  });
  const created = await driveJson(createResponse, 'Google Drive öğrenci klasörü oluşturulamadı.');
  if (typeof created.id !== 'string') throw new Error('Google Drive klasör kimliği alınamadı.');
  return created.id;
}

function readConfig(): DriveConfig {
  const rootFolderId = Deno.env.get('GOOGLE_DRIVE_ROOT_FOLDER_ID')?.trim();
  const clientId = Deno.env.get('GOOGLE_DRIVE_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('GOOGLE_DRIVE_CLIENT_SECRET')?.trim();
  const refreshToken = Deno.env.get('GOOGLE_DRIVE_REFRESH_TOKEN')?.trim();
  // A partial OAuth setup must fail closed, never switch to a different account.
  if (clientId || clientSecret || refreshToken) {
    if (!clientId || !clientSecret || !refreshToken || !rootFolderId) {
      throw new Error('Google Drive OAuth sunucu yapılandırması eksik.');
    }
    return { mode: 'oauth', clientId, clientSecret, refreshToken, rootFolderId };
  }
  const clientEmail = Deno.env.get('GOOGLE_DRIVE_CLIENT_EMAIL')?.trim();
  const privateKey = Deno.env.get('GOOGLE_DRIVE_PRIVATE_KEY')?.replace(/\\n/g, '\n').trim();
  const impersonatedUser = Deno.env.get('GOOGLE_DRIVE_IMPERSONATED_USER')?.trim();
  if (!clientEmail || !privateKey || !rootFolderId) {
    throw new Error('Google Drive sunucu yapılandırması eksik.');
  }
  return { mode: 'service_account', clientEmail, privateKey, rootFolderId, impersonatedUser: impersonatedUser || undefined };
}

async function createAccessToken(config: DriveConfig): Promise<string> {
  if (config.mode === 'oauth') {
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
      }),
    });
    const result = await driveJson(response, 'Google Drive OAuth yetkisi yenilenemedi; bağlantıyı kontrol edin.');
    if (typeof result.access_token !== 'string' || !result.access_token) {
      throw new Error('Google Drive erişim anahtarı yanıtı geçersiz.');
    }
    return result.access_token;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims: Record<string, string | number> = {
    iss: config.clientEmail,
    scope: DRIVE_SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  };
  if (config.impersonatedUser) claims.sub = config.impersonatedUser;
  const payload = base64Url(new TextEncoder().encode(JSON.stringify(claims)));
  const unsigned = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToBytes(config.privateKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${base64Url(new Uint8Array(signature))}`;
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const result = await driveJson(response, 'Google Drive erişim anahtarı alınamadı.');
  if (typeof result.access_token !== 'string') throw new Error('Google Drive erişim anahtarı yanıtı geçersiz.');
  return result.access_token;
}

async function driveJson(response: Response, message: string): Promise<Record<string, any>> {
  let result: Record<string, any> = {};
  try {
    result = await response.json();
  } catch {
    if (response.ok) return result;
  }
  if (!response.ok) {
    // Provider responses may contain credentials or personal data; log status only.
    console.error(message, { status: response.status });
    throw new Error(message);
  }
  return result;
}

function pemToBytes(pem: string) {
  const encoded = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const binary = atob(encoded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function base64Url(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function escapeQueryValue(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function sanitizeFolderName(value: string) {
  return value.replace(/[\\/\u0000-\u001f\u007f]/g, '_').trim().slice(0, 120) || 'Öğrenci';
}
