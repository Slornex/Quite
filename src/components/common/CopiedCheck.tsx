import React from 'react';

/**
 * Check mark that draws itself on mount — shown briefly after a copy
 * succeeds. `key` it by copy target if several can confirm at once.
 */
export const CopiedCheck: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path className="copied-tick" pathLength={1} d="M20 6 9 17l-5-5" />
  </svg>
);
