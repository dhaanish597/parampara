/** Parampara monogram: a jaali diamond (craft) holding an ascending step (lineage). */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill="#3730a3" />
      <path d="M20 5.500 34.500 20 20 34.500 5.500 20Z" fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth="1.200" />
      <path d="M12.500 25.500h5v-5h5v-5h5" fill="none" stroke="#ffffff" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="29" cy="11" r="2.600" fill="#f0a30a" />
    </svg>
  );
}
