interface UniversityRoadmapProps {
  studentFirstName?: string;
  selectedCountries?: string[];
  selectedPrograms?: string[];
  printLayout?: boolean;
}

export default function UniversityRoadmap({
  printLayout = false,
}: UniversityRoadmapProps) {
  return (
    <figure
      className={`analysis-print-roadmap relative mx-auto w-full overflow-hidden rounded-2xl shadow-sm ${
        printLayout ? 'max-w-[173mm]' : 'max-w-[850px]'
      }`}
    >
      <img
        src="https://qwualszqafxjorumgttv.supabase.co/storage/v1/object/public/system-images/logos/universite-dan-smanl-k-kapak--bbcef4a8-2874-4eec-bc4a-91cdf2265fb7.png"
        alt="Yurtdışında üniversite eğitimi başvuru süreci"
        crossOrigin="anonymous"
        className="block h-auto w-full"
      />
    </figure>
  );
}
