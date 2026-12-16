import type { SVGProps } from "react";

/** Original Egg Arcade sunny-side-up mark. */
export function EggLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" role="img" aria-label="Egg Arcade" {...props}>
      <path
        d="M23.1 5.2C13.9 4.6 6.1 15.3 5.3 25.2c-.8 9.8 5.7 17.2 15.8 17.4 10.6.2 21.2-6.2 21.4-16.4C42.7 15.8 32.4 5.8 23.1 5.2Z"
        fill="#F4F8FF"
        stroke="#B7D9FF"
        strokeWidth="1.8"
      />
      <path
        d="M29.5 15.6c-3.5-2.8-9.6-2.1-12.2 1.5-2.6 3.6-.9 8.6 2.9 10.4 3.8 1.9 8.9-.2 10.2-4.1 1-2.8.6-5.8-.9-7.8Z"
        fill="var(--primary)"
      />
      <circle cx="25" cy="19.5" r="3" fill="#CFE7FF" fillOpacity=".88" />
      <path
        d="M9.7 29.7c2.4 5.3 7.7 8 13.1 7.3"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
