import { useId } from "react";
import { cn } from "@/lib/cn";

interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className }: BrandLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `cd-bg-${uid}`;
  const sheenId = `cd-sheen-${uid}`;
  const topId = `cd-top-${uid}`;
  const midId = `cd-mid-${uid}`;
  const botId = `cd-bot-${uid}`;

  return (
    <svg
      viewBox="0 0 1024 1024"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={bgId} x1="88" y1="64" x2="936" y2="960" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="52%" stopColor="#4F46E5" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <radialGradient
          id={sheenId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(260 180) rotate(42) scale(760 640)"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={botId} x1="260" y1="530" x2="764" y2="790" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#96A8F9" />
          <stop offset="100%" stopColor="#7A9BF5" />
        </linearGradient>
        <linearGradient id={midId} x1="260" y1="396" x2="764" y2="656" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CED9FE" />
          <stop offset="100%" stopColor="#B5CAFD" />
        </linearGradient>
        <linearGradient id={topId} x1="296" y1="244" x2="728" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EEF2FF" />
        </linearGradient>
      </defs>

      <rect x="0" y="0" width="1024" height="1024" rx="236" fill={`url(#${bgId})`} />
      <rect x="0" y="0" width="1024" height="1024" rx="236" fill={`url(#${sheenId})`} />

      {/* Bottom Layer */}
      <path
        d="M549 528.5 L739 623.5 Q776 642 739 660.5 L549 755.5 Q512 774 475 755.5 L285 660.5 Q248 642 285 623.5 L475 528.5 Q512 510 549 528.5 Z"
        fill={`url(#${botId})`}
      />

      {/* Middle Layer */}
      <path
        d="M549 396.5 L739 491.5 Q776 510 739 528.5 L549 623.5 Q512 642 475 623.5 L285 528.5 Q248 510 285 491.5 L475 396.5 Q512 378 549 396.5 Z"
        fill={`url(#${midId})`}
      />

      {/* Top Layer */}
      <path
        d="M549 264.5 L739 359.5 Q776 378 739 396.5 L549 491.5 Q512 510 475 491.5 L285 396.5 Q248 378 285 359.5 L475 264.5 Q512 246 549 264.5 Z"
        fill={`url(#${topId})`}
      />

      {/* Crisp Clean Sparkle */}
      <path
        d="M770 182 C773 222 789 238 829 241 C789 244 773 260 770 300 C767 260 751 244 711 241 C751 238 767 222 770 182 Z"
        fill="#FFFFFF"
      />
      <circle cx="834" cy="306" r="16" fill="#A7F3D0" />
    </svg>
  );
}
