export default function BrandMark({ light = true, size = 24 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          x="1.5"
          y="1.5"
          width="25"
          height="25"
          rx="6"
          fill={light ? '#1D4ED8' : '#101620'}
          stroke={light ? '#3B82F6' : '#1D4ED8'}
          strokeWidth="1.5"
        />
        <path
          d="M8.5 14.5L12.2 18.2L19.5 10.2"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        style={{
          fontSize: 15.5,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          color: light ? '#F8FAFC' : '#0F172A',
        }}
      >
        Review<span style={{ color: light ? '#60A5FA' : '#1D4ED8' }}>Flow</span>
      </span>
    </span>
  );
}
