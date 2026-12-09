import React from "react";

interface BxplorLogoProps {
  className?: string;
}

/**
 * Vector wordmark faithful to the uploaded Bxplor brand mark:
 * crisp white "B", forward chevron ">", electric-blue tapered "X", and white "plor".
 */
export function BxplorLogo({ className = "h-8 w-auto" }: BxplorLogoProps) {
  return (
    <svg
      viewBox="0 0 218 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Bxplor"
      role="img"
    >
      {/* B */}
      <text
        x="2"
        y="38"
        fill="#FFFFFF"
        fontFamily="var(--font-display), system-ui, sans-serif"
        fontWeight="700"
        fontSize="38"
        letterSpacing="-0.03em"
      >
        B
      </text>

      {/* Forward chevron > */}
      <path
        d="M34 15.5L44.5 26L34 36.5H41.2L51.7 26L41.2 15.5H34Z"
        fill="#FFFFFF"
      />

      {/* Electric sky-blue tapered X */}
      <path
        d="M47 7.5C54 14.5 58.2 20 62 24.4C65.8 20 70 14.5 77 7.5C72.4 16.2 68.7 21.8 65.7 26C68.7 30.2 72.4 35.8 77 44.5C70 37.5 65.8 32 62 27.6C58.2 32 54 37.5 47 44.5C51.6 35.8 55.3 30.2 58.3 26C55.3 21.8 51.6 16.2 47 7.5Z"
        fill="#12A8F6"
      />

      {/* plor */}
      <text
        x="79"
        y="38"
        fill="#FFFFFF"
        fontFamily="var(--font-display), system-ui, sans-serif"
        fontWeight="700"
        fontSize="37"
        letterSpacing="-0.03em"
      >
        plor
      </text>
    </svg>
  );
}
