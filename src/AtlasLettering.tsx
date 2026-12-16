export function AtlasLettering({ name }: { name: string }) {
  // Scale the inscription to the photo, leaving room for script flourishes.
  const width = Math.min(86, name.length * 14);
  return (
    <svg className="atlas-lettering" viewBox="0 0 100 42" aria-hidden="true">
      <text x="50" y="28" textAnchor="middle" transform="rotate(-8 50 21)"
        textLength={width} lengthAdjust="spacingAndGlyphs" fontSize={name.length > 9 ? 17 : 22}>
        {name}
      </text>
    </svg>
  );
}
