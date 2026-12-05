export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="JarDecompiler logo"
      className="shrink-0"
    >
      <rect width="64" height="64" rx="14" fill="#0b0f14" />
      <path
        d="M20 14h14l10 10v26a4 4 0 0 1-4 4H20a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z"
        fill="#12202b"
        stroke="#2dd4bf"
        strokeWidth="2"
      />
      <path d="M34 14v10h10" fill="none" stroke="#2dd4bf" strokeWidth="2" />
      <path
        d="M26 34l-4 4 4 4M38 34l4 4-4 4"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
