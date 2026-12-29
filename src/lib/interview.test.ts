import { describe, expect, it } from 'vitest';
import { convertAdviceToStudentVoice, getReportableInterviewAdvice, parseInterviewValue, parseTurkishDate } from './interview';

describe('görüşme dikte dönüşümleri', () => {
  it('Türkçe sayıyı not ortalamasına dönüştürür', () => {
    expect(parseInterviewValue('seksen beş', 'gpa', [], '100')).toEqual({ ok: true, value: '85' });
  });

  it('buçuk IELTS puanını dönüştürür', () => {
    expect(parseInterviewValue('altı buçuk', 'ielts')).toEqual({ ok: true, value: '6,5' });
  });

  it('Türkçe tarihi doğrular', () => {
    expect(parseTurkishDate('12 Mayıs 2027')).toBe('2027-05-12');
    expect(parseTurkishDate('31 Şubat 2027')).toBeNull();
  });

  it('birden fazla ülkeyi tek seçeneğe indirmez', () => {
    expect(parseInterviewValue('Hollanda veya İtalya', 'single-option', ['Hollanda', 'İtalya']).ok).toBe(false);
  });
});

describe('öğrenciye hitap eden danışman notu', () => {
  it('ayrıntılı IELTS örneğini dönüştürür', () => {
    expect(convertAdviceToStudentVoice('Öğrenci konuşma konusunda kendisini yetersiz hissediyor. IELTS için özel ders önerildi.')).toEqual({
      text: 'Konuşma konusunda kendini yeterince rahat hissetmediğini söyledin. Bu nedenle IELTS’in konuşma bölümüne hazırlanırken özel ders almanı tavsiye ederim.',
      reliable: true,
    });
  });

  it('yalnız söylenen IELTS tavsiyesini kullanır', () => {
    expect(convertAdviceToStudentVoice('IELTS hazırlığı önerildi').text).toBe('IELTS’e hazırlanmanı öneririm.');
  });

  it('doğrudan hitabı değiştirmez', () => {
    const text = 'IELTS’e hazırlanmanı öneririm.';
    expect(convertAdviceToStudentVoice(text)).toEqual({ text, reliable: true });
  });

  it('olumsuz özel ders tavsiyesini korur', () => {
    expect(convertAdviceToStudentVoice('Özel ders önerilmedi').text).toBe('Özel ders almanı önermiyorum.');
  });
});

describe('rapor gizliliği', () => {
  it('ham, özel ve onaysız çalışma notlarını rapora taşımaz', () => {
    const analysis = {
      interviewNotes: { q1: { rawNote: 'Özel ham not', isPrivate: true } },
      interviewAdvice: {},
    };
    expect(getReportableInterviewAdvice({ interviewAdvice: analysis.interviewAdvice })).toEqual([]);
  });

  it('yalnız onaylı tavsiyeyi döndürür ve onay geri çekilince göstermez', () => {
    expect(getReportableInterviewAdvice({ interviewAdvice: { q1: { text: 'IELTS’e hazırlanmanı öneririm.' } } })).toHaveLength(1);
    expect(getReportableInterviewAdvice({ interviewAdvice: {} })).toEqual([]);
  });
});
