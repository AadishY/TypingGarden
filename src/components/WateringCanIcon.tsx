import type { SVGProps } from 'react';

interface WateringCanIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

/**
 * Custom crafted botanical watering can icon matching Lucide stroke cadence
 * (body vessel, curved top/back handle, tapered spout, perforated rose head, and water drops).
 */
export function WateringCanIcon({ size = 16, className, ...props }: WateringCanIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Can vessel body */}
      <path d="M9.5 10h7.2a1.3 1.3 0 0 1 1.28 1.51l-.82 5.42A2.2 2.2 0 0 1 14.98 18.8h-4.12a2.2 2.2 0 0 1-2.16-1.8l-.92-5.49A1.3 1.3 0 0 1 9.06 10h.44Z" />
      {/* Top arched carry + pour handle */}
      <path d="M11 10V7.6a2.6 2.6 0 0 1 2.6-2.6h2.2a3.2 3.2 0 0 1 3.2 3.2v4.6a2.4 2.4 0 0 1-1.9 2.35" />
      {/* Long tapered spout */}
      <path d="M8.5 14.2 3.9 9.7" />
      {/* Flared sprinkler rose head */}
      <path d="M2.6 10.9 5.2 8.3" />
      {/* Delicate falling water droplets */}
      <path d="M2.4 13.7v.6" />
      <path d="M4.2 15.1v.7" />
    </svg>
  );
}
