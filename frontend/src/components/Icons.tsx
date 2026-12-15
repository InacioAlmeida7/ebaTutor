interface IconProps {
  size?: number
  className?: string
}

function svgBase(size: number, className?: string) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
    className,
  }
}

export function KnightMark({ size = 20, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M19 20H5l1.5-3.5L9 15l.5-3.5L6.5 11 5 9l4-4 2-2 1.5 2 3.5 1 2 3.5-2.5 2.5 2.5 4.5L19 20Z" />
      <circle cx="9.5" cy="7.5" r="0.6" fill="currentColor" />
    </svg>
  )
}

export function BookOpenIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v17H4.5A2.5 2.5 0 0 0 2 22V5.5Z" />
      <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v17h7.5a2.5 2.5 0 0 1 2.5 2V5.5Z" />
    </svg>
  )
}

export function CpuIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </svg>
  )
}

export function PlayIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
  )
}

export function RotateCcwIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  )
}

export function FlagIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M4 22V4" />
      <path d="M4 4h13l-2 4 2 4H4" />
    </svg>
  )
}

export function DownloadIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M4 19h16" />
    </svg>
  )
}

export function CopyIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

export function CheckIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  )
}

export function AlertCircleIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </svg>
  )
}

export function LightbulbIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M15 14c.7-.8 1.5-2 1.5-4a4.5 4.5 0 1 0-9 0c0 2 .8 3.2 1.5 4 .5.6.9 1.3 1 2h4c.1-.7.5-1.4 1-2Z" />
    </svg>
  )
}

export function ChevronLeftIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}

export function ChevronRightIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

export function RefreshCwIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M21 12a9 9 0 0 0-15.5-6.3L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 15.5 6.3L21 16" />
      <path d="M21 21v-5h-5" />
    </svg>
  )
}

export function InfoIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  )
}

export function CloseIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  )
}

export function FlameIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M12 3c.5 3-2 4.5-2 7 0 1.4 1 2.5 2.3 2.5 1.1 0 1.9-.9 2-2 1.8 1.2 3.2 3.3 3.2 5.5a5.5 5.5 0 1 1-11 0c0-3.2 2.2-5.7 5.5-13Z" />
    </svg>
  )
}

export function LockIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  )
}

export function Volume2Icon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  )
}

export function VolumeXIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="m22 9-6 6" />
      <path d="m16 9 6 6" />
    </svg>
  )
}

export function ActivityIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <polyline points="22 12 18 12 15 20 9 4 6 12 2 12" />
    </svg>
  )
}

export function PauseIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  )
}

export function FlipVerticalIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m17 3 3 3-3 3" />
      <path d="M20 6H9a4 4 0 0 0-4 4v1" />
      <path d="m7 21-3-3 3-3" />
      <path d="M4 18h11a4 4 0 0 0 4-4v-1" />
    </svg>
  )
}

export function ChevronsLeftIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m11 17-5-5 5-5" />
      <path d="m18 17-5-5 5-5" />
    </svg>
  )
}

export function ChevronsRightIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="m6 17 5-5-5-5" />
      <path d="m13 17 5-5-5-5" />
    </svg>
  )
}

export function GitBranchIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <line x1="6" x2="6" y1="3" y2="15" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M18 9a9 9 0 0 1-9 9" />
    </svg>
  )
}

export function UploadIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...svgBase(size, className)}>
      <path d="M12 15V3" />
      <path d="m7 8 5-5 5 5" />
      <path d="M4 19h16" />
    </svg>
  )
}
