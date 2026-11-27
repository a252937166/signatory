/** Signatory's mark: a lattice, one of its points ringed. */
export function Mark({ size = 26 }: { size?: number }) {
  const dots: Array<[number, number]> = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) dots.push([16 + i * 8.4 + j * 2.6, 16 + j * 8.2 - i * 1.3]);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {dots.map(([x, y], n) => (
        <circle key={n} cx={x} cy={y} r={n === 4 ? 2.3 : 1.25} fill="currentColor" opacity={n === 4 ? 1 : 0.72} />
      ))}
      <circle className="mark-ring" cx="16" cy="16" r="6.4" fill="none" stroke="var(--signal)" strokeWidth="1.4" pathLength={1} />
    </svg>
  );
}
