import { useId, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CircleX, Copy, Eye, FileCheck, Link2, Link2Off, Trash2, Upload } from 'lucide-react';
import type { StudentDocument } from '../types';

const LARGE_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILE_TYPES = 'application/pdf,image/png,image/jpeg,image/webp';

interface DocumentUploadFieldProps {
  documentTypeId: string;
  label: string;
  description?: string;
  required?: boolean;
  documents: StudentDocument[];
  canUpload?: boolean;
  canDelete?: boolean;
  canShare?: boolean;
  headerLeadingAccessory?: ReactNode;
  headerAccessory?: ReactNode;
  onUpload: (file: File, note?: string) => Promise<void>;
  onView: (document: StudentDocument) => Promise<void>;
  onDelete?: (document: StudentDocument) => Promise<void>;
  onCreateShare?: (document: StudentDocument, hours: 24 | 72 | 168) => Promise<string>;
  onRevokeShare?: (document: StudentDocument) => Promise<void>;
}

export default function DocumentUploadField({
  documentTypeId,
  label,
  description,
  required = false,
  documents,
  canUpload = true,
  canDelete = false,
  canShare = true,
  headerLeadingAccessory,
  headerAccessory,
  onUpload,
  onView,
  onDelete,
  onCreateShare,
  onRevokeShare,
}: DocumentUploadFieldProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadNoteRef = useRef('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [createdShareUrl, setCreatedShareUrl] = useState('');
  const [showUploadNote, setShowUploadNote] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const matchingDocuments = documents.filter((item) => item.documentTypeId === documentTypeId && item.status !== 'archived');

  const run = async (action: () => Promise<void>) => {
    setError('');
    setIsBusy(true);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Belge işlemi tamamlanamadı.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileChange = async (files: FileList | null) => {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    if (selectedFiles.some(file => !ACCEPTED_FILE_TYPES.split(',').includes(file.type))) {
      setError('Yalnız PDF, PNG, JPG veya WEBP dosyası yükleyebilirsiniz.');
      return;
    }
    await run(async () => {
      for (const file of selectedFiles) await onUpload(file, pendingUploadNoteRef.current || undefined);
    });
    pendingUploadNoteRef.current = '';
    setUploadNote('');
  };

  const continueToFileSelection = () => {
    pendingUploadNoteRef.current = uploadNote.trim();
    setShowUploadNote(false);
    fileInputRef.current?.click();
  };

  const createShare = (document: StudentDocument) => run(async () => {
    if (!onCreateShare) return;
    const url = await onCreateShare(document, 72);
    setCreatedShareUrl(url);
    await navigator.clipboard.writeText(url);
  });

  return (
    <div className={`rounded-xl border p-4 transition-colors ${matchingDocuments.length > 0 ? 'border-emerald-200 bg-emerald-50/70' : 'border-slate-200 bg-slate-50/70'}`}>
      <div className="flex flex-wrap items-start gap-2">
        {headerLeadingAccessory}
        {matchingDocuments.length > 0 ? <FileCheck className="mt-0.5 h-4 w-4 text-emerald-600" /> : <CircleX className="mt-0.5 h-4 w-4 text-rose-500" />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-700">{label}{required && <span className="ml-1 text-rose-500">*</span>}</p>
          {description && <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>}
        </div>
        {headerAccessory}
        {canUpload && (
          <button type="button" disabled={isBusy} onClick={() => setShowUploadNote(true)} className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
            <Upload className="h-4 w-4" />
            {isBusy ? 'İşleniyor...' : 'Evrak Yükle'}
          </button>
        )}
        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          multiple
          className="hidden"
          disabled={isBusy}
          onChange={(event) => {
            void handleFileChange(event.target.files);
            event.target.value = '';
          }}
        />
      </div>
      {showUploadNote && (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-white p-3">
          <label htmlFor={`${inputId}-note`} className="text-xs font-bold text-slate-700">Not <span className="font-medium text-slate-400">(isteğe bağlı)</span></label>
          <textarea
            id={`${inputId}-note`}
            rows={2}
            maxLength={80}
            autoFocus
            value={uploadNote}
            onChange={event => setUploadNote(event.target.value)}
            placeholder="Dosya adının sonuna eklenecek notu yazın..."
            className="mt-2 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => { setShowUploadNote(false); setUploadNote(''); }} className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Vazgeç</button>
            <button type="button" onClick={continueToFileSelection} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">Tamam</button>
          </div>
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-400">PDF veya görsel yükleyebilirsiniz. Dosya türü sunucuda doğrulanır.</p>

      {matchingDocuments.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          {matchingDocuments.map(document => (
            <div key={document.id} className="rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-700">
                    <span className="truncate">{document.originalName || document.fileName || document.type}</span>
                    {!!document.sizeBytes && document.sizeBytes >= LARGE_FILE_SIZE && (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-label="10 MB veya üzeri dosya" />
                    )}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400">Sürüm {document.version || 1} · {document.sizeBytes ? `${(document.sizeBytes / 1024).toFixed(0)} KB` : 'Legacy kayıt'}</p>
                </div>
                <button type="button" disabled={isBusy} onClick={() => void run(() => onView(document))} className="rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50" title="Görüntüle"><Eye className="h-4 w-4" /></button>
                 {canShare && document.activeShare && onRevokeShare ? (
                   <button type="button" disabled={isBusy} onClick={() => void run(() => onRevokeShare(document))} className="rounded-md p-1.5 text-amber-700 hover:bg-amber-50" title="Paylaşım linkini iptal et"><Link2Off className="h-4 w-4" /></button>
                  ) : canShare && onCreateShare ? (
                    <button type="button" disabled={isBusy} onClick={() => void createShare(document)} className="rounded-md p-1.5 text-indigo-700 hover:bg-indigo-50" title="72 saatlik güvenli paylaşım linki oluştur ve kopyala"><Link2 className="h-4 w-4" /></button>
                 ) : null}
                 {canDelete && onDelete && <button type="button" disabled={isBusy} onClick={() => void run(() => onDelete(document))} className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50" title="Kalıcı olarak sil"><Trash2 className="h-4 w-4" /></button>}
              </div>
              {canShare && document.activeShare && <p className="mt-1 text-[10px] font-medium text-amber-700">Paylaşım {new Date(document.activeShare.expiresAt).toLocaleString('tr-TR')} tarihine kadar açık.</p>}
            </div>
          ))}
        </div>
      )}
      {createdShareUrl && (
        <button type="button" onClick={() => void navigator.clipboard.writeText(createdShareUrl)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600">
          <Copy className="h-3 w-3" /> Son oluşturulan linki tekrar kopyala
        </button>
      )}
      {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}
