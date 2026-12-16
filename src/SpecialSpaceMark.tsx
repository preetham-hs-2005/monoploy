import type { SpecialSpaceKind } from "./boardSymbols";
import { AtlasArt } from "./AtlasArt";
import { useId } from "react";
import type { ThemeId } from "./types";

type ArtProps = { kind: SpecialSpaceKind; theme: ThemeId };
const night = "#101625";
const ivory = "#fff4cf";
const gold = "#ffc34e";
const paint = "var(--paint)";
const shade = "var(--shade)";

// The center 80 units carry the subject. The scenery bleeds into the wider side tiles.
function City() {
  return <>
    <circle cx="52" cy="40" r="35" fill={paint} opacity=".38" />
    <path fill={shade} d="M-60 71V17h39V6h16v26H6V13h12v15h7v10h45V24h8V10h5V1h2v9h6v23h12V18h19V5h38v66Z" />
    <path fill={night} d="M-60 72V29h47v12H3V28h9v17h9V34h12v22h38V38h9v10h10V25h8v11h15V22h20v12h27v38Z"/>
    <path stroke={paint} strokeDasharray="3 4" strokeWidth="2" d="M-35 39H5m-24 7H9m13-6h10m61-8v19m9-7h38m-36 7h33M8 18h8m65-2h8"/>
  </>;
}

function Circuit() {
  return <>
    <path fill={shade} d="M-60 7 136 23 160 0v70H-60Z"/>
    <path fill={paint} d="M-60 1 54 30-60 15ZM98 25 160-8v16Z"/>
    <path fill={night} d="M-60 24 50 38 160 21v51H-60Z"/>
    <path fill={ivory} d="M-60 38 38 42-60 53ZM65 41l95-8v12Z"/>
    <path fill={paint} d="M-60 57 50 38-12 72h-48ZM70 41l90 14v17h-22Z"/>
    <path stroke={ivory} strokeWidth="3" d="m-18 64 17-3m7-6 12-2m72 0 14 3m6 4 19 4" />
  </>;
}

function Coast() {
  return <>
    <circle cx="57" cy="34" r="29" fill="#fbddba"/>
    <path fill={paint} d="M-60 44V17l38 16 32-16 26 22 39-8 16-11 42 11 27-18v31Z"/>
    <path fill={shade} d="M-60 33 0 24l32 20 40-3 33-12 55 8v35H-60Z"/>
    <path fill={night} d="M-60 42h220v30H-60Z" opacity=".48"/>
    <path stroke={ivory} strokeWidth="1.5" d="M-25 47H9m27 1h39m-39 6h27m7 0h16m10-5h26M8 59h23m13 3h13"/>
    <path fill="none" stroke={night} strokeWidth="2" d="M72 10q5 0 6 4 2-4 7-4M84 17q3 0 4 3 1-3 5-3"/>
  </>;
}

function Chance({ theme }: Pick<ArtProps, "theme">) {
  return <>
    {theme === "places" ? <>
      <circle cx="50" cy="35" r="30" fill={night} stroke={gold} strokeWidth="3" />
      <circle cx="50" cy="35" r="25" fill="none" stroke={gold} strokeDasharray="1 4" strokeWidth="4"/>
      <path fill={gold} d="m12 35 15-4v8Zm76 0-15-4v8Z"/>
    </> : theme === "f1" ? <>
      <path d="M22 54a32 32 0 1 1 56 0" fill={night} stroke={night} strokeWidth="12"/>
      <path d="M22 54a32 32 0 1 1 56 0" fill="none" stroke={paint} strokeWidth="6" strokeDasharray="9 3"/>
      <path d="m65 42 28-21-22 28Z" fill="#ff4420"/>
    </> : <path d="m-17 47 31-22 20 14 29-16 9 10 27-22h-12m12 0v12" stroke={paint} strokeWidth="4" fill="none"/>}
    <g transform="rotate(10 50 35)">
      <path d="M38 27c0-15 26-16 26-1 0 10-14 10-14 19" stroke={night} fill="none" strokeWidth="16"/>
      <path d="M38 27c0-15 26-16 26-1 0 10-14 10-14 19" stroke={gold} fill="none" strokeWidth="11"/>
      <path d="M36 25c0-15 26-16 26-1 0 10-14 10-14 19" stroke={ivory} fill="none" strokeWidth="9"/>
      <circle cx="49" cy="54" r="6" fill={ivory} stroke={night} strokeWidth="2"/>
    </g>
  </>;
}

function Chest({ theme }: Pick<ArtProps, "theme">) {
  const id = useId();
  if (theme === "f1") return <>
    <path fill={night} stroke={night} strokeWidth="6" d="M29 9h42q0 31-18 36v8l13 3v8H34v-8l13-3v-8Q29 40 29 9Z"/>
    <path fill="none" stroke={gold} strokeWidth="5" d="M35 16H19q2 18 21 19m25-19h16q-2 18-21 19"/>
    <path fill={gold} d="M29 9h42q0 31-18 36v8l13 3H34l13-3v-8Q29 40 29 9Z"/>
    <path fill="#d27b16" d="M55 10h15q0 29-20 35 8-10 5-35Z"/>
    <path fill={ivory} d="M35 12h9l3 24q-10-5-12-24Zm-8-5h46v5H27Zm12 52h22v4H39Z"/>
  </>;
  if (theme === "places") return <>
    <path fill="#8d4120" stroke={night} strokeWidth="4" d="M20 36 15 18Q20 5 31 5h38q11 0 16 13l-5 18v27H20Z"/>
    <path fill={night} d="M22 18h56v19H22Z"/>
    <path fill={gold} d="M17 34h66v8H17Zm6-19 2-7h8l-2 7Zm44-7h8l2 7h-8ZM25 41h6v21h-6Zm44 0h6v21h-6Z"/>
    <path fill="#45afad" stroke={ivory} strokeWidth="1.5" d="M33 49l9-4 4 10-9 4Z"/>
    <circle cx="62" cy="54" r="5" fill="#d74836" stroke={ivory} strokeWidth="1.5"/>
    {[30,42,54,66].map((x,i) => <circle key={x} cx={x} cy={i%2 ? 28:31} r="7" fill={gold} stroke={ivory} strokeWidth="2"/>)}
    <path fill={ivory} d="M42 35h16v16H42Zm8-34 2 9 8 2-8 2-2 9-2-9-8-2 8-2Z"/>
    <path d="M50 40v7" stroke={night} strokeWidth="4"/>
  </>;
  return <>
    <defs>
      <linearGradient id={id} x2="1" y2="1">
        <stop stopColor="#f8fafc"/><stop offset=".38" stopColor="#798594"/>
        <stop offset=".65" stopColor="#303a4b"/><stop offset="1" stopColor="#a2b4c8"/>
      </linearGradient>
      <radialGradient id={id+"-light"}>
        <stop stopColor="#fff"/><stop offset=".43" stopColor="#ffda54"/>
        <stop offset="1" stopColor="#ffb023" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <g stroke={night} strokeWidth="3" strokeLinejoin="round">
      <path d="M38 14V8q0-4 5-4h14q5 0 5 4v6" fill="none" strokeWidth="5"/>
      <path fill={"url(#"+id+")"} d="M9 37V17l5-5h72l5 5v20Z"/>
      <path fill="#303949" d="M9 41h82v19l-4 5H13l-4-5Z"/>
    </g>
    <path fill={night} d="M12 28h76v15H12Z"/>
    <path fill="#ffbe39" d="M11 32h78v9H11Z"/>
    <ellipse cx="50" cy="33" rx="49" ry="25" fill={"url(#"+id+"-light)"}/>
    <path fill={ivory} d="M15 35h70v3H15Zm16-24 2 8 7 2-7 2-2 7-2-7-7-2 7-2Z"/>
    <path fill={"url(#"+id+")"} d="M11 43h78v3H11Zm0 11 9 9h-9Zm78 0v9h-9Z"/>
    <path fill={gold} d="M19 39h9v12h-9Zm53 0h9v12h-9Z"/>
  </>;
}

function Jail({ theme }: Pick<ArtProps, "theme">) {
  return <>
    <path fill={night} d="M13 68V21h74v47Z"/>
    {theme === "companies" ? <path fill={paint} stroke={night} strokeWidth="3" d="M6 23 50 3l44 20Z"/> :
      theme === "places" ? <path fill={night} d="M9 67V9h8v7h6V9h8v10h38V9h8v7h6V9h8v58Z"/> :
      <path fill={night} d="M5 27V6h90v21Z"/>}
    <path fill={shade} d="M22 26h56v35H22Z"/>
    <path fill={paint} d="M22 26h56L22 61Z"/>
    <path stroke={night} strokeWidth="6" d="M35 25v38m15-38v38m15-38v38"/>
    <path fill={ivory} d="M12 22h76v4H12Zm0 39h76v4H12Z"/>
    {theme === "f1" && [26,38,50,62,74].map(x=><circle key={x} cx={x} cy="14" r="4" fill="#ff4432"/>)}
  </>;
}

function Stop({ theme }: Pick<ArtProps, "theme">) {
  if (theme === "f1") return <>
    <path stroke={ivory} strokeWidth="5" d="M21 66 33 5"/>
    <path fill="#ef3020" stroke={night} strokeWidth="3" d="M32 9C51-2 70 28 91 9L80 48C58 63 47 32 25 48Z"/>
    <path fill="#970e13" d="M50 8q10 3 18 6L57 45l-17-4Z"/>
    <path fill={ivory} d="m55 15 10 3-10 17-5-1Zm-7 22 7 2-2 6-7-2Z"/>
  </>;
  if (theme === "places") return <g transform="rotate(-18 50 35)">
    <rect x="27" y="5" width="46" height="61" rx="5" stroke={gold} strokeWidth="3" fill={night}/>
    <circle cx="51" cy="31" r="14" fill="none" stroke={gold} strokeWidth="2"/>
    <path d="M37 31h28M51 17q-13 14 0 28 13-14 0-28M39 54h24" fill="none" stroke={gold} strokeWidth="2"/>
    <path d="m18 45 64-21" stroke={night} strokeWidth="14"/>
    <path d="m18 45 64-21" stroke="#ff5341" strokeWidth="9"/>
  </g>;
  return <>
    <path fill="#ff553a" d="M0 8 40 28v14L0 48Zm100 0L60 28v14l40 6Z"/>
    <path fill={night} d="M19 64V51h8l4-27q3-12 19-12t19 12l4 27h8v13Z"/>
    <path fill="#ff453a" d="m33 50 3-25q2-8 14-8t14 8l3 25Z"/>
    <path fill={ivory} d="M39 42l2-14q1-6 9-6v5q-4 0-4 4l-1 11Zm-14 13h50v4H25ZM48 0h4v9h-4ZM25 7l8 8-3 3-8-8Zm50 0 3 3-8 8-3-3Z"/>
  </>;
}

function Parking({ theme }: Pick<ArtProps, "theme">) {
  if (theme === "places") return <>
    <path fill={night} d="M-5 70q17-23 48-18l23 9h39v10Z"/>
    <path stroke={night} strokeWidth="5" fill="none" d="M44 56Q43 29 26 18"/>
    <path fill={night} d="M26 18Q9 5 1 27q12-8 25-9Q9 20 15 41q4-15 11-23Q38-2 56 16q-15-5-30 2Q20 1 8 4Zm0 0q23-5 25 14Z"/>
    <path fill={ivory} d="M75 31v19H62Zm3 6 8 13h-8Zm-18 16h29l-6 4H65Z"/>
  </>;
  if (theme === "f1") return <>
    <path fill={night} stroke={night} strokeWidth="5" d="M11 35h13v24H11Zm65 0h13v24H76ZM20 16h60v7H20Zm2 26 20-12h16l20 12-26 11Z"/>
    <path fill="#ff3f27" d="M19 16h62v5H19ZM6 57h88v6H6Zm21-16 11-14 8-16h8l8 16 11 14-16 3-3 14h-8l-3-14Z"/>
    <path fill={night} d="M41 33q9-25 18 0Z"/>
    <path fill={ivory} d="M47 36h6l-2 16h-2Zm-38 19h31v3H9Zm51 0h31v3H60Z"/>
  </>;
  return <>
    <path fill={night} d="M8 63V37l8-5 9-17h50l9 17 8 5v26H75v-6H25v6Z"/>
    <path fill={gold} d="M10 52V39l9-5 8-17h46l8 17 9 5v13Z"/>
    <path fill={night} d="M25 33l6-13h38l6 13ZM32 42h36l-5 8H37Z"/>
    <path fill={ivory} d="M14 39l14 2v6H14Zm72 0-14 2v6h14ZM39 20h12L38 33H27Zm17 0h4L47 33h-4Z"/>
  </>;
}

export function SpecialSpaceMark({ kind, theme }: ArtProps) {
  if (theme === "places" && (kind === "income-tax" || kind === "luxury-tax")) return <AtlasArt kind={kind} />;
  const scene = { chance: Chance, chest: Chest, parking: Parking, jail: Jail, "go-to-jail": Stop };
  if (kind === "go" || kind === "income-tax" || kind === "luxury-tax") {
    return <svg className="space-mark" aria-hidden="true" viewBox="0 0 64 54"
      fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
      {kind === "go" ? <path d="M6 27h50M36 7l20 20-20 20" />
        : kind === "income-tax" ? <path d="M15 4h34v46l-9-6-8 6-8-6-9 6ZM23 15h18M23 24h18M23 33h9" />
        : <path d="M4 19 16 5h32l12 14-28 31ZM4 19h56M21 19 32 5l11 14-11 31Z" />}
    </svg>;
  }
  const Subject = scene[kind];
  const Landscape = { companies: City, places: Coast, f1: Circuit }[theme];
  return <svg className="space-scene" aria-hidden="true" viewBox="0 0 100 70">
    <g className="scene-landscape"><Landscape /></g>
    <Subject theme={theme}/>
  </svg>;
}
