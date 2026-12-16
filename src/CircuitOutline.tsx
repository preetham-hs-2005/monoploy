const CIRCUITS: Record<string, string> = {
  "Miami": "miami-1",
  "Las Vegas": "las-vegas-1",
  "Austin": "austin-1",
  "Montreal": "montreal-6",
  "Mexico City": "mexico-city-3",
  "São Paulo": "interlagos-2",
  "Melbourne": "melbourne-2",
  "Shanghai": "shanghai-1",
  "Singapore": "marina-bay-4",
  "Baku": "baku-1",
  "Jeddah": "jeddah-1",
  "Bahrain": "bahrain-1",
  "Lusail": "lusail-1",
  "Yas Marina": "yas-marina-2",
  "Hungaroring": "hungaroring-3",
  "Zandvoort": "zandvoort-5",
  "Barcelona": "catalunya-6",
  "Silverstone": "silverstone-8",
  "Spa": "spa-francorchamps-4",
  "Suzuka": "suzuka-2",
  "Monza": "monza-7",
  "Monaco": "monaco-6",
};

export function CircuitOutline({ name, detail = false }: { name: string; detail?: boolean }) {
  const layout = CIRCUITS[name];
  if (!layout) return null;
  return (
    <svg
      className={detail ? "circuit-outline deed-circuit-outline" : "circuit-outline"}
      role={detail ? "img" : undefined}
      aria-label={detail ? `${name} circuit layout` : undefined}
      aria-hidden={!detail || undefined}
      focusable="false"
    >
      <use href={`${import.meta.env.BASE_URL}f1-circuits.svg#${layout}${detail ? "" : "-tile"}`} width="100%" height="100%" />
    </svg>
  );
}
