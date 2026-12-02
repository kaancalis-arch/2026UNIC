interface UniversityRoadmapProps {
  studentFirstName?: string;
  selectedCountries?: string[];
  selectedPrograms?: string[];
  printLayout?: boolean;
}

const addTurkishLocativeSuffix = (country: string) => {
  const normalizedCountry = country.trim();
  const lastVowel = Array.from(normalizedCountry.toLocaleLowerCase('tr-TR'))
    .reverse()
    .find(character => 'aeıioöuü'.includes(character));
  const suffix = lastVowel && 'eiöü'.includes(lastVowel) ? 'de' : 'da';

  return `${normalizedCountry}'${suffix}`;
};

const joinPrograms = (programs: string[]) => {
  if (programs.length <= 1) return programs[0] || '';
  if (programs.length === 2) return `${programs[0]} ve ${programs[1]}`;

  return `${programs.slice(0, -1).join(', ')} ve ${programs.at(-1)}`;
};

export default function UniversityRoadmap({
  studentFirstName,
  selectedCountries = [],
  selectedPrograms = [],
  printLayout = false,
}: UniversityRoadmapProps) {
  const firstName = studentFirstName?.trim() || '';
  const countries = Array.from(new Set(selectedCountries.map(country => country.trim()).filter(Boolean)));
  const programs = Array.from(new Set(selectedPrograms.map(program => program.trim()).filter(Boolean)));
  const countryText = countries.map(addTurkishLocativeSuffix).join(', ');
  const programText = joinPrograms(programs);
  const personalizedApplicationText = countryText && programText
    ? `${countryText} ${programText} için başvuru sürecini beraber planlıyoruz.`
    : 'Üniversite Yolculuğunu beraber planlıyoruz.';
  const title = firstName ? `${firstName}, ${personalizedApplicationText}` : personalizedApplicationText;
  const subtitle = firstName
    ? `${firstName}, senin için hazırladığımız Analiz Raporunu aşağıda inceleyebilirsin.`
    : 'Senin için hazırladığımız Analiz Raporunu aşağıda inceleyebilirsin.';
  return (
    <figure
      className={`analysis-print-roadmap relative mx-auto w-full overflow-hidden rounded-2xl shadow-sm [container-type:inline-size] ${
        printLayout ? 'max-w-[173mm]' : 'max-w-[850px]'
      }`}
    >
      <img
        src="/images/universite-yol-haritasi.png"
        alt="Hedef belirlemeden üniversiteye başlamaya kadar kişiselleştirilmiş üniversite yol haritası"
        className="block h-auto w-full"
      />

      <div
        className="absolute flex items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(100deg,#073bac_0%,#0a218d_55%,#0a328f_100%)] px-[4%] text-center"
        style={{ left: '10.5%', top: '2.6%', width: '79%', height: '8.2%' }}
      >
        <h2
          className="w-full break-words font-bold leading-snug text-white"
          style={{
            fontFamily: '"Segoe Print", "Comic Sans MS", "Trebuchet MS", cursive',
            fontSize: 'clamp(0.46rem, 2.05cqw, 1.08rem)',
          }}
          title={title}
        >
          {title}
        </h2>
      </div>

      <div
        className="absolute flex items-center justify-center overflow-hidden px-[2%] text-center"
        style={{ left: '12%', top: '82.2%', width: '76%', height: '6.2%' }}
      >
        <p
          className="w-full break-words font-bold leading-snug text-white"
          style={{
            fontFamily: '"Segoe Print", "Comic Sans MS", "Trebuchet MS", cursive',
            fontSize: 'clamp(0.48rem, 1.9cqw, 1rem)',
          }}
          title={subtitle}
        >
          {subtitle}
        </p>
      </div>
    </figure>
  );
}
