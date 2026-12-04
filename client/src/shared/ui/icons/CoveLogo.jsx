export default function CoveLogo({ className = "h-5 w-5" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M22.2 9.8a8.8 8.8 0 1 0 0 12.4"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M18.8 13.2a4 4 0 1 0 0 5.6"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="22" cy="16" r="2.1" fill="currentColor" />
    </svg>
  );
}
