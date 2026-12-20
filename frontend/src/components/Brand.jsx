export default function Brand({ subtitle }) {
  return (
    <header className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="5.5" cy="17" r="3.5" /><circle cx="18.5" cy="17" r="3.5" />
          <path d="M5.5 17 9 8h5l4.5 9M9 8 7.5 5.5H6M14 8l-3 9" />
        </svg>
      </span>
      <span>
        <b className="brand-name">G-Bikes</b>
        {subtitle && <span className="brand-sub">{subtitle}</span>}
      </span>
    </header>
  );
}
