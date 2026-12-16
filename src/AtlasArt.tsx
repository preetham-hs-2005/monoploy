import type { BoardSymbolKind, SpecialSpaceKind } from "./boardSymbols";

const trains = {
  "Atlantic Rail": { color: "#e45c48", style: "liner" },
  "Pacific Rail": { color: "#27b4b9", style: "bullet" },
  "Euro Express": { color: "#507ee1", style: "bullet" },
  "Orient Express": { color: "#278573", style: "steam" },
} as const;

function Train({ name }: { name: string }) {
  const { color, style } = trains[name as keyof typeof trains] ?? trains["Atlantic Rail"];
  return <g>
    <path fill="#859eac" d="M0 31 19 12l17 17L54 6l25 22 12-11 9 7v26H0Z"/>
    <path fill="#f5fbff" d="m40 21 14-15 12 14-11-6-4 6-3-4ZM9 22l10-10 9 10-10-5Z"/>
    <path fill="#345162" d="m0 27 27 10 43-17 30 16v17H0Z"/>
    <path fill="#101e31" d="M0 48h100v6H0z"/>
    <path stroke="#8eaaba" strokeWidth="2" d="M4 58h92M10 63h80"/>
    {style === "steam" ? <>
      <path fill="#fff" d="M64 20Q59 10 45 12C33 13 28 3 19 6c18-9 32 4 44 6q6 1 5 8Z"/>
      <path fill={color} d="M7 34h27V22h18v9h26v18H7Z"/>
      <path fill="#152338" d="M31 20h24v5H31Zm30-1h12l-2 13h-8ZM9 37h21v6H9Zm29-9h9v9h-9Z"/>
      <circle cx="77" cy="39" r="11" fill="#1c2d42" stroke="#e7d9ad" strokeWidth="2"/>
      <circle cx="78" cy="38" r="4" fill="#fff3b2"/>
      <path fill="#dc624b" d="M65 48h20l6 6H61Z"/>
    </> : <>
      <path fill="#f2f6f8" d={style === "liner" ? "M6 22h57q20 0 24 17v11H6Z" : "M6 24h43q13 0 23 8l20 13q5 6-10 6H6Z"}/>
      <path fill={color} d={style === "liner" ? "M6 22h57q15 0 20 9H6Zm0 18h81v10H6Z" : "M6 40h49l36 6q6 5-9 5H6Z"}/>
      <path fill="#13263f" d={style === "liner" ? "M7 30h44v8H7Zm50 0h22l6 8H57Z" : "M7 29h38v8H7Zm44 0h11l17 11-21-4Z"}/>
      <path stroke="#eef3f6" strokeWidth="3" d="M17 28v10m11-10v10m11-10v10"/>
      <path stroke="#fff4ca" strokeWidth="3" d="M75 44h8"/>
    </>}
    {[20,40,58].map(x=><circle key={x} cx={x} cy="51" r="4" fill="#17253b" stroke="#cbd9de" strokeWidth="1.5"/>)}
  </g>;
}

export function AtlasArt({ kind, name = "" }: { kind: BoardSymbolKind | SpecialSpaceKind; name?: string }) {
  return <svg viewBox="0 0 100 68" aria-hidden="true" className="atlas-art" strokeLinejoin="round">
    {kind === "train" && <Train name={name}/>}
    {kind === "power" && <>
      <path d="M0 17Q21 31 42 17M58 17q21 14 42 0M0 30q17 17 40 0m20 0q23 17 40 0" stroke="currentColor" strokeWidth="2" fill="none" opacity=".6"/>
      <path d="M31 63 50 5l19 58M28 18h44M23 32h54M38 33l24 21H38l24-21" fill="none" stroke="currentColor" strokeWidth="4"/>
      <path d="M56 5 35 36h14l-5 26 23-34H53Z" fill="#ff984b" stroke="var(--tile-base)" strokeWidth="2"/>
    </>}
    {kind === "water" && <>
      <path fill="#38aad6" d="M50 2Q27 29 27 40a23 23 0 1 0 46 0Q73 29 50 2"/>
      <path fill="#1563aa" d="M27 40q10-7 23 0t23 0a23 23 0 1 1-46 0"/>
      <path stroke="#d6fbff" strokeWidth="4" strokeLinecap="round" fill="none" d="M36 39q0 12 11 15"/>
      <path stroke="#38aad6" strokeWidth="3" fill="none" d="M8 56q9-5 15 0m54 0q8-5 15 0M15 63h15m40 0h15"/>
    </>}
    {kind === "income-tax" && <g transform="rotate(-9 50 34)">
      <rect x="22" y="8" width="44" height="56" rx="5" fill="#518897"/>
      <rect x="29" y="3" width="44" height="54" rx="4" fill="#eef6f6" stroke="#387481" strokeWidth="2"/>
      <path d="M36 13h29M36 21h18M36 29h23M36 45h12" stroke="#33506b" strokeWidth="4"/>
      <circle cx="67" cy="45" r="18" fill="#df594e" stroke="#fff" strokeWidth="2"/>
      <path d="m60 53 14-16m-13 2v1m12 10v1" stroke="#fff" strokeWidth="5" strokeLinecap="round"/>
    </g>}
    {kind === "luxury-tax" && <>
      <path fill="#7171da" d="M10 26 27 8h46l17 18-40 38Z"/>
      <path fill="#accbff" d="M10 26 27 8h46l17 18Z"/>
      <path fill="#dedbff" d="M27 8h46L65 26 50 8 35 26Z"/>
      <path fill="#424ba1" d="M10 26h25l15 38Zm55 0h25L50 64Z"/>
      <path fill="#fff" d="M50 8 65 26H35Z"/>
      <path stroke="currentColor" strokeWidth="3" d="M87 2v14m-7-7h14M14 42v12m-6-6h12"/>
    </>}
  </svg>;
}

export function AtlasMap() {
  return <div className="atlas-map" aria-hidden="true">
    <svg viewBox="0 0 720 290" fill="none">
      <g stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 6">
        <path d="M212 91Q285 2 360 70T514 131Q573 58 640 101"/>
        <path d="M212 91Q169 168 247 239M514 131Q621 149 662 250"/>
      </g>
      {[[212,91],[360,70],[514,131],[640,101],[247,239],[662,250]].map(([x,y])=>
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="10" fill="currentColor" opacity=".18"/>
          <circle r="4.5" fill="currentColor" stroke="var(--material-base)" strokeWidth="2"/>
        </g>)}
      <g transform="translate(61 220)">
        <circle r="29" stroke="currentColor" opacity=".5"/>
        <circle r="24" stroke="currentColor" strokeDasharray="1 5.28" strokeWidth="4"/>
        <path fill="currentColor" d="M0-34 6-6 30 0 6 6 0 34-6 6-30 0-6-6Z"/>
        <path fill="var(--material-base)" d="M0-23 3 0 0 23-3 0Z"/>
      </g>
    </svg>
  </div>;
}
