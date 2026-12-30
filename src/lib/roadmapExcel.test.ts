import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { createRoadmapWorkbook, parseRoadmapExcel } from './roadmapExcel';
import type { RoadmapGuide } from '../types';
const catalog={countries:['İtalya','Almanya'],programTypes:['Üniversite','Yüksek Lisans'],departments:['Tıp','Ekonomi / Finans']};
const previous:RoadmapGuide={id:'5be7f6e9-467c-4c68-b27d-b51698cf7df0',country:'İtalya',programType:'Lisans',department:'Tıp',overview:'eski',requirements:['şart'],deadlines:[{label:'başvuru',date:'2027'}],steps:[{title:'adım',description:'açıklama'}],tuitionInfo:'harç',isActive:true,updatedAt:'2026-12-30T08:00:00Z'};
const id=()=> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const append=(w:XLSX.WorkBook,name:string,data:unknown[][])=>XLSX.utils.book_append_sheet(w,XLSX.utils.aoa_to_sheet(data),name);
function pilot(department='Tıp', status='İnceleme bekliyor'){
 const w=XLSX.utils.book_new();
 append(w,'Yol Haritaları',[['Bölüm Seçimi','Eğitim seviyesi','Öğretim dili','İngilizce program durumu','Derece / süre','Genel bakış','Başvuru kriterleri / belgeler','Kabul modelleri / sınavlar','Hazırlık önerisi','Özel kontrol noktası','Ücret ve burs','Kaynak kodları','Kontrol tarihi','İçerik durumu','Katalog eşleşme sayısı','Ülke','Ülke ID','Bölüm ID'],[department,'Lisans','İngilizce','Teyit edilecek','6 yıl','Tıp genel bakış','Diploma\nYKS','Sınav','Biyoloji','Dil','Harç','K01','30.12.2026',status,1,'İtalya','italy','abc']]);
 append(w,'Kabul Modelleri',[['Bölüm','Sıra','Kabul yolu','Nasıl ilerlenir?','Modelin sınırı / not','Kaynaklar'],[department,2,'Özel','İlan','Ayrı','K02'],[department,1,'Ulusal','MUR','Kontenjanlı','K01']]);
 append(w,'Başvuru Adımları',[['Bölüm','Sıra','Başvuru adımı','Öğrencinin yapacağı','Danışman kontrolü'],[department,1,'Test','Kayıt ol','Sonucu kontrol et']]);
 append(w,'Takvim',[['Bölüm','Sıra','Takvim aşaması','Önerilen zamanlama (kesin tarih değil)','Açıklama','Kesin son tarih (sonradan doldur)'],[department,1,'Sınav','İlana göre','İlanı izle',46400]]);
 return w;
}
describe('roadmap workbook import/export',()=>{
 it('round trips standard workbook and preserves matching IDs and content',()=>{
  const w=createRoadmapWorkbook([previous]);
  const [entry]=parseRoadmapExcel(w,[previous],catalog,id);
  expect(entry.existing).toBe(true);expect(entry.expectedUpdatedAt).toBe(previous.updatedAt);
  expect(entry.guide).toEqual({...previous,updatedAt:undefined});
 });
 it('accepts an empty export template with all headers',()=>{
  const w=createRoadmapWorkbook([]);expect(w.SheetNames).toContain('Kılavuzlar');expect(XLSX.utils.sheet_to_json(w.Sheets['Kılavuzlar'],{header:1})).toHaveLength(1);
 });
 it('reads pilot sheet structure, sorts acceptance rows, and saves review as inactive',()=>{
  const [entry]=parseRoadmapExcel(pilot(),[previous],catalog,id);
  expect(entry.existing).toBe(true);expect(entry.guide.id).toBe(previous.id);expect(entry.guide.isActive).toBe(false);
  expect(entry.guide.requirements.slice(0,4)).toEqual(['Diploma','YKS','Ulusal — MUR — Kontenjanlı','Özel — İlan — Ayrı']);
  expect(entry.guide.steps[0].description).toContain('Danışman kontrolü: Sonucu kontrol et');
  expect(entry.guide.deadlines[0].date).toMatch(/^\d\d\.\d\d\.2027$/);
 });
 it('allows reviewed rows and generates a new ID without modifying the database',()=>{
  const [entry]=parseRoadmapExcel(pilot('Ekonomi / Finans','Onaylandı'),[previous],catalog,id);
  expect(entry.guide.isActive).toBe(true);expect(entry.guide.id).toBe(id());expect(entry.existing).toBe(false);
 });
 it('rejects unknown system department',()=>expect(()=>parseRoadmapExcel(pilot('Bilinmeyen'),[],catalog,id)).toThrow(/sistemde tanımlı/));
 it('rejects duplicate guide rows',()=>{
  const w=pilot();const table=XLSX.utils.sheet_to_json<unknown[]>(w.Sheets['Yol Haritaları'],{header:1});
  w.Sheets['Yol Haritaları']=XLSX.utils.aoa_to_sheet([...table,table[1]]);
  expect(()=>parseRoadmapExcel(w,[],catalog,id)).toThrow(/yinelenen/);
 });
 it('rejects orphan child rows',()=>{
  const w=pilot();XLSX.utils.sheet_add_aoa(w.Sheets['Kabul Modelleri'],[['Yok',1,'Test']],{origin:-1});
  expect(()=>parseRoadmapExcel(w,[],catalog,id)).toThrow(/ana kaydı olmayan/);
 });
 it('rejects an ID mapped to a different guide',()=>{
  const w=createRoadmapWorkbook([previous]);w.Sheets['Kılavuzlar']['E2']={t:'s',v:'Ekonomi / Finans'};
  expect(()=>parseRoadmapExcel(w,[previous],catalog,id)).toThrow(/Kayıt ID/);
 });
 it('requires matching existing revision for safe updates',()=>{
  expect(()=>parseRoadmapExcel(pilot(),[{...previous,updatedAt:undefined}],catalog,id)).toThrow(/sürümü/);
 });
 it('supports a general non-Italy guide in the normal workbook',()=>{
  const g={...previous,id:'',country:'Almanya',department:''};
  const w=createRoadmapWorkbook([{...g,id:'temporary'}]);
  // A new worksheet entry must have a unique file code, not a database ID.
  w.Sheets['Kılavuzlar']['B2']={t:'s',v:''};
  expect(parseRoadmapExcel(w,[],catalog,id)[0].guide.department).toBe('');
 });
});
