alter table if exists public.university_programs
  add column if not exists country text,
  add column if not exists campus text;

update public.university_programs as program
set
  country = coalesce(program.country, nullif(university.countries[1], '')),
  campus = coalesce(program.campus, nullif(university.campuses[1], ''))
from public.universities as university
where program.university_id = university.id
  and (program.country is null or program.campus is null);
