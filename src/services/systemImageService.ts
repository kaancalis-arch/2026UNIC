import { supabase } from './supabaseClient';

export type SystemImageCategory = 'logos' | 'flags';

export interface SystemImageAsset {
  name: string;
  displayName: string;
  path: string;
  url: string;
  category: SystemImageCategory;
  createdAt?: string;
}

const BUCKET = 'system-images';
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const getFolder = (category: SystemImageCategory) => category;

const getDisplayName = (fileName: string) => {
  const nameWithoutExtension = fileName.replace(/\.[^.]+$/, '');
  return nameWithoutExtension.split('--')[0].replace(/-/g, ' ');
};

const toAsset = (
  category: SystemImageCategory,
  file: { name: string; created_at?: string }
): SystemImageAsset => {
  const path = `${getFolder(category)}/${file.name}`;
  return {
    name: file.name,
    displayName: getDisplayName(file.name),
    path,
    category,
    createdAt: file.created_at,
    url: supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl,
  };
};

export const systemImageService = {
  async list(category: SystemImageCategory): Promise<SystemImageAsset[]> {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(getFolder(category), {
        limit: 200,
        sortBy: { column: 'created_at', order: 'desc' },
      });

    if (error) throw new Error(`Görseller yüklenemedi: ${error.message}`);
    return (data || [])
      .filter(file => file.name && file.name !== '.emptyFolderPlaceholder')
      .map(file => toAsset(category, file));
  },

  async upload(category: SystemImageCategory, file: File, displayName: string): Promise<SystemImageAsset> {
    const extension = ALLOWED_TYPES[file.type];
    if (!extension) throw new Error('Yalnızca JPG, PNG veya WebP görselleri yükleyebilirsiniz.');
    if (file.size > MAX_FILE_SIZE) throw new Error('Görsel boyutu en fazla 5 MB olabilir.');

    const baseName = displayName
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();
    if (!baseName) throw new Error('Görsel için geçerli bir ad girin.');
    const name = `${baseName}--${crypto.randomUUID()}.${extension}`;
    const path = `${getFolder(category)}/${name}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { cacheControl: '3600', contentType: file.type, upsert: false });

    if (error) throw new Error(`Görsel yüklenemedi: ${error.message}`);
    return toAsset(category, { name, created_at: new Date().toISOString() });
  },

  async remove(asset: SystemImageAsset): Promise<void> {
    const { error } = await supabase.storage.from(BUCKET).remove([asset.path]);
    if (error) throw new Error(`Görsel silinemedi: ${error.message}`);
  },
};
