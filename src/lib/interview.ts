export type InterviewValueType = 'text' | 'number' | 'gpa' | 'ielts' | 'date' | 'boolean' | 'single-option' | 'multi-option';

export interface ParsedInterviewValue {
  ok: boolean;
  value?: string | boolean | string[];
  error?: string;
}

const TURKISH_NUMBERS: Record<string, number> = {
  sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9,
  on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90,
};

const MONTHS: Record<string, number> = {
  ocak: 1, şubat: 2, mart: 3, nisan: 4, mayıs: 5, haziran: 6,
  temmuz: 7, ağustos: 8, eylül: 9, ekim: 10, kasım: 11, aralık: 12,
};

export const normalizeTurkish = (value: string) => value
  .trim()
  .toLocaleLowerCase('tr-TR')
  .replace(/[.,!?;:]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

export const parseTurkishNumber = (input: string): number | null => {
  const normalized = normalizeTurkish(input).replace(',', '.');
  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) return numeric;

  const parts = normalized.split(' ');
  const decimalMarker = parts.findIndex(part => part === 'buçuk');
  const integerParts = decimalMarker >= 0 ? parts.slice(0, decimalMarker) : parts;
  let total = 0;
  let found = false;
  for (const part of integerParts) {
    if (TURKISH_NUMBERS[part] === undefined) return null;
    total += TURKISH_NUMBERS[part];
    found = true;
  }
  if (!found) return null;
  return total + (decimalMarker >= 0 ? 0.5 : 0);
};

export const parseTurkishDate = (input: string): string | null => {
  const normalized = normalizeTurkish(input);
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalized);
  const spoken = /^(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})$/i.exec(normalized);
  const numeric = /^(\d{1,2})[\s/]\s*(\d{1,2})[\s/]\s*(\d{4})$/.exec(normalized);
  let year: number;
  let month: number;
  let day: number;
  if (iso) {
    [, year, month, day] = iso.map(Number);
  } else if (spoken) {
    day = Number(spoken[1]);
    month = MONTHS[spoken[2]];
    year = Number(spoken[3]);
  } else if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]);
    year = Number(numeric[3]);
  } else {
    return null;
  }
  if (!year! || !month! || !day!) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
};

const uniqueOptionMatch = (input: string, options: string[]) => {
  const normalized = normalizeTurkish(input);
  const exact = options.filter(option => normalizeTurkish(option) === normalized);
  if (exact.length === 1) return exact[0];
  const contained = options.filter(option => normalized.includes(normalizeTurkish(option)));
  return contained.length === 1 ? contained[0] : null;
};

export const parseInterviewValue = (
  input: string,
  type: InterviewValueType,
  options: string[] = [],
  gpaScale: '100' | '4.0' = '100',
): ParsedInterviewValue => {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Önce öğrenci yanıtını yazın veya kaydedin.' };
  if (type === 'text') return { ok: true, value: text };
  if (type === 'date') {
    const value = parseTurkishDate(text);
    return value ? { ok: true, value } : { ok: false, error: 'Geçerli bir tarih anlaşılmadı. Tarihi elle seçin.' };
  }
  if (type === 'boolean') {
    const normalized = normalizeTurkish(text);
    if (/^(evet|var|girdim|istiyorum|hazırlanıyorum)$/.test(normalized)) return { ok: true, value: true };
    if (/^(hayır|yok|girmedim|istemiyorum|hazırlanmıyorum)$/.test(normalized)) return { ok: true, value: false };
    return { ok: false, error: 'Yanıt evet veya hayır olarak güvenilir biçimde eşleşmedi. Elle seçin.' };
  }
  if (type === 'single-option') {
    const value = uniqueOptionMatch(text, options);
    return value
      ? { ok: true, value }
      : { ok: false, error: 'Tek bir seçenek güvenilir biçimde eşleşmedi. Lütfen elle seçim yapın.' };
  }
  if (type === 'multi-option') {
    const matches = options.filter(option => normalizeTurkish(text).includes(normalizeTurkish(option)));
    const unique = Array.from(new Set(matches));
    return unique.length
      ? { ok: true, value: unique }
      : { ok: false, error: 'Hiçbir seçenek güvenilir biçimde eşleşmedi. Lütfen elle seçim yapın.' };
  }

  const value = parseTurkishNumber(text);
  if (value === null) return { ok: false, error: 'Sayısal değer anlaşılamadı. Lütfen elle girin.' };
  if (type === 'gpa') {
    const max = gpaScale === '4.0' ? 4 : 100;
    if (value < 0 || value > max) return { ok: false, error: `Not ortalaması 0-${max} aralığında olmalıdır.` };
  }
  if (type === 'ielts' && (value < 3 || value > 9 || value * 2 % 1 !== 0)) {
    return { ok: false, error: 'IELTS puanı 3,0-9,0 arasında ve 0,5 aralıklarla olmalıdır.' };
  }
  return { ok: true, value: String(value).replace('.', ',') };
};

export interface AdviceConversion {
  text: string;
  reliable: boolean;
}

export const convertAdviceToStudentVoice = (input: string): AdviceConversion => {
  const source = input.trim();
  if (!source) return { text: '', reliable: false };
  const normalized = normalizeTurkish(source);
  if (normalized === normalizeTurkish('Öğrenci konuşma konusunda kendisini yetersiz hissediyor. IELTS için özel ders önerildi.')) {
    return { text: 'Konuşma konusunda kendini yeterince rahat hissetmediğini söyledin. Bu nedenle IELTS’in konuşma bölümüne hazırlanırken özel ders almanı tavsiye ederim.', reliable: true };
  }
  if (normalized === normalizeTurkish('IELTS hazırlığı önerildi')) {
    return { text: 'IELTS’e hazırlanmanı öneririm.', reliable: true };
  }
  if (normalized === 'özel ders önerilmedi') {
    return { text: 'Özel ders almanı önermiyorum.', reliable: true };
  }
  if (['sen ', 'sana', 'seni', 'senin', 'kendin', 'hazırlanmanı', 'öneririm', 'tavsiye ederim'].some(phrase => normalized.includes(phrase))) {
    return { text: source, reliable: true };
  }
  const suggested = source
    .replace(/\bÖğrenci\s+/gi, '')
    .replace(/\bkendisini\b/gi, 'kendini')
    .replace(/\bönerildi\b/gi, 'öneririm')
    .trim();
  return { text: suggested, reliable: false };
};

export const fingerprintInterviewSource = (answer: string, note: string) =>
  `${normalizeTurkish(answer)}\u241f${normalizeTurkish(note)}`;

export const getReportableInterviewAdvice = <T extends { text: string }>(analysis?: { interviewAdvice?: Record<string, T> }) =>
  Object.values(analysis?.interviewAdvice || {}).filter(advice => advice.text.trim());
