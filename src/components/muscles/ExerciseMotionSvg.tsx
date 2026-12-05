import {
  MUSCLE_REGION_MAP,
  type MovementPattern,
  type MuscleRegionId,
} from '../../data/muscleExercises';

interface ExerciseMotionSvgProps {
  pattern: MovementPattern;
  targetMuscle: MuscleRegionId;
  secondaryMuscles?: readonly MuscleRegionId[];
  compact?: boolean;
  className?: string;
}

/**
 * Lightweight, animated SVG movement diagram illustrating exercise trajectory
 * with active primary (#82CB15) and secondary (#20D477) muscle highlights.
 * Automatically honors prefers-reduced-motion via global CSS rules.
 */
export function ExerciseMotionSvg({
  pattern,
  targetMuscle,
  secondaryMuscles = [],
  compact = false,
  className = '',
}: ExerciseMotionSvgProps) {
  const targetMeta = MUSCLE_REGION_MAP[targetMuscle];

  const renderScene = () => {
    switch (pattern) {
      case 'incline_press':
      case 'flat_press':
      case 'decline_dip': {
        const isIncline = pattern === 'incline_press';
        const isDip = pattern === 'decline_dip';
        return (
          <g>
            {/* Bench or Dip Bars */}
            {isDip ? (
              <path
                d="M52 108 L188 108 M64 108 L64 146 M176 108 L176 146"
                stroke="rgba(245,247,245,0.28)"
                strokeWidth="4"
                strokeLinecap="round"
              />
            ) : (
              <path
                d={
                  isIncline
                    ? 'M56 124 L112 96 L178 124 M78 124 L78 146 M162 124 L162 146'
                    : 'M52 122 L188 122 M72 122 L72 146 M168 122 L168 146'
                }
                stroke="rgba(245,247,245,0.28)"
                strokeWidth="4"
                strokeLinecap="round"
                fill="none"
              />
            )}

            {/* Athlete Torso */}
            <path
              d={
                isDip
                  ? 'M118 72 L128 112 M128 112 L120 138'
                  : isIncline
                    ? 'M82 96 L124 114 L158 114 L168 140'
                    : 'M78 112 L134 112 L164 114 L172 140'
              }
              stroke="#E5EBE7"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <circle
              cx={isDip ? 114 : isIncline ? 74 : 68}
              cy={isDip ? 58 : isIncline ? 88 : 106}
              r="9"
              fill="#242B27"
              stroke="#E5EBE7"
              strokeWidth="2.5"
            />

            {/* Animated Press / Dip Arms & Load */}
            <g className={isDip ? 'motion-vertical-dip' : 'motion-vertical-press'}>
              <line
                x1={isDip ? 118 : isIncline ? 96 : 100}
                y1={isDip ? 78 : isIncline ? 102 : 112}
                x2={isDip ? 118 : isIncline ? 98 : 100}
                y2={isDip ? 104 : 62}
                stroke="#82CB15"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {!isDip && (
                <>
                  <line
                    x1="82"
                    y1="60"
                    x2="114"
                    y2="60"
                    stroke="#F5F7F5"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <rect x="76" y="51" width="7" height="18" rx="3" fill="#82CB15" />
                  <rect x="113" y="51" width="7" height="18" rx="3" fill="#82CB15" />
                </>
              )}
              {/* Motion path arrow */}
              <path
                d={isDip ? 'M144 74 L144 102' : 'M134 94 L134 56'}
                stroke="#82CB15"
                strokeWidth="1.8"
                strokeDasharray="3 3"
                opacity="0.7"
              />
            </g>

            {/* Primary & Secondary Active Muscle Nodes */}
            <circle
              cx={isDip ? 120 : isIncline ? 96 : 102}
              cy={isDip ? 84 : isIncline ? 102 : 112}
              r="7.5"
              fill="#82CB15"
              opacity="0.9"
            />
            {secondaryMuscles.length > 0 && (
              <circle
                cx={isDip ? 112 : 90}
                cy={isDip ? 94 : 84}
                r="4.5"
                fill="#20D477"
                opacity="0.85"
              />
            )}
          </g>
        );
      }

      case 'row':
      case 'pulldown':
      case 'rear_fly': {
        const isPulldown = pattern === 'pulldown';
        return (
          <g>
            {/* Machine Frame / Cable Line */}
            {isPulldown ? (
              <path
                d="M120 22 L120 56 M76 124 L164 124"
                stroke="rgba(245,247,245,0.28)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M42 92 L98 92 M42 32 L42 144"
                stroke="rgba(245,247,245,0.28)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            )}

            {/* Seated/Hinged Torso */}
            <path
              d={
                isPulldown
                  ? 'M120 68 L120 116 L148 122 L150 146'
                  : 'M142 66 L132 116 L160 120 L166 146'
              }
              stroke="#E5EBE7"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <circle
              cx={isPulldown ? 120 : 144}
              cy={isPulldown ? 52 : 52}
              r="9"
              fill="#242B27"
              stroke="#E5EBE7"
              strokeWidth="2.5"
            />

            {/* Animated Pull Path */}
            <g className={isPulldown ? 'motion-pulldown' : 'motion-row-pull'}>
              {isPulldown ? (
                <>
                  <line
                    x1="88"
                    y1="56"
                    x2="152"
                    y2="56"
                    stroke="#82CB15"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M92 56 L104 78 L120 74 M148 56 L136 78 L120 74"
                    stroke="#82CB15"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </>
              ) : (
                <>
                  <line
                    x1="86"
                    y1="92"
                    x2="132"
                    y2="82"
                    stroke="#82CB15"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <rect x="78" y="84" width="9" height="16" rx="4" fill="#82CB15" />
                </>
              )}
            </g>

            {/* Active Back / Rear Delt Highlights */}
            <circle
              cx={isPulldown ? 120 : 138}
              cy={isPulldown ? 84 : 78}
              r="8"
              fill="#82CB15"
              opacity="0.92"
            />
            {secondaryMuscles.length > 0 && (
              <circle
                cx={isPulldown ? 105 : 114}
                cy={isPulldown ? 72 : 86}
                r="4.5"
                fill="#20D477"
                opacity="0.85"
              />
            )}
          </g>
        );
      }

      case 'squat':
      case 'hinge':
      case 'hip_thrust':
      case 'leg_curl':
      case 'calf_raise':
      case 'adduction': {
        const isThrust = pattern === 'hip_thrust';
        const isHinge = pattern === 'hinge';
        const isCalf = pattern === 'calf_raise';
        return (
          <g>
            {/* Floor Line */}
            <line
              x1="44"
              y1="142"
              x2="196"
              y2="142"
              stroke="rgba(245,247,245,0.22)"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {isThrust ? (
              <>
                <rect
                  x="48"
                  y="102"
                  width="36"
                  height="40"
                  rx="6"
                  fill="rgba(245,247,245,0.12)"
                  stroke="rgba(245,247,245,0.25)"
                  strokeWidth="2"
                />
                <g className="motion-vertical-press">
                  <path
                    d="M84 104 L132 104 L162 106 L164 140"
                    stroke="#E5EBE7"
                    strokeWidth="6"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="72" cy="96" r="8.5" fill="#242B27" stroke="#E5EBE7" strokeWidth="2.5" />
                  <circle cx="132" cy="104" r="8.5" fill="#82CB15" />
                  <circle cx="152" cy="116" r="4.5" fill="#20D477" />
                </g>
              </>
            ) : (
              <g className={isCalf ? 'motion-calf-lift' : 'motion-squat-cycle'}>
                {/* Torso & Legs */}
                <path
                  d={
                    isHinge
                      ? 'M142 66 L108 98 L114 140'
                      : isCalf
                        ? 'M120 56 L120 100 L120 138'
                        : 'M116 60 L110 98 L138 112 L124 140'
                  }
                  stroke="#E5EBE7"
                  strokeWidth="6"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle
                  cx={isHinge ? 152 : 118}
                  cy={isHinge ? 58 : 44}
                  r="9"
                  fill="#242B27"
                  stroke="#E5EBE7"
                  strokeWidth="2.5"
                />
                {/* Barbell / Load Cue */}
                {!isCalf && (
                  <rect
                    x={isHinge ? 128 : 100}
                    y={isHinge ? 96 : 56}
                    width="34"
                    height="6"
                    rx="3"
                    fill="#82CB15"
                  />
                )}
                {/* Primary Target Muscle Highlight */}
                <circle
                  cx={isHinge ? 112 : isCalf ? 120 : 124}
                  cy={isHinge ? 116 : isCalf ? 124 : 106}
                  r="8"
                  fill="#82CB15"
                  opacity="0.92"
                />
                {secondaryMuscles.length > 0 && (
                  <circle
                    cx={isHinge ? 108 : 112}
                    cy={isHinge ? 98 : 96}
                    r="4.5"
                    fill="#20D477"
                    opacity="0.85"
                  />
                )}
              </g>
            )}
          </g>
        );
      }

      default: {
        // Overhead press, lateral raise, curl, tricep extension, wrist curl, shrug, crunch, rotation
        const isRaise = pattern === 'lateral_raise';
        const isCore = pattern === 'crunch' || pattern === 'rotation';
        return (
          <g>
            <line
              x1="56"
              y1="142"
              x2="184"
              y2="142"
              stroke="rgba(245,247,245,0.22)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Upright Athlete */}
            <path
              d="M120 62 L120 108 L108 140 M120 108 L132 140"
              stroke="#E5EBE7"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="120" cy="46" r="9" fill="#242B27" stroke="#E5EBE7" strokeWidth="2.5" />

            {/* Moving Limbs */}
            <g className={isRaise ? 'motion-lateral-sweep' : 'motion-arm-curl'}>
              {isRaise ? (
                <>
                  <path
                    d="M120 68 L74 68 M120 68 L166 68"
                    stroke="#82CB15"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                  />
                  <circle cx="70" cy="68" r="5" fill="#82CB15" />
                  <circle cx="170" cy="68" r="5" fill="#82CB15" />
                </>
              ) : (
                <>
                  <path
                    d="M120 68 L98 86 L92 66 M120 68 L142 86 L148 66"
                    stroke="#82CB15"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="92" cy="64" r="4.5" fill="#F5F7F5" />
                  <circle cx="148" cy="64" r="4.5" fill="#F5F7F5" />
                </>
              )}
            </g>

            <circle
              cx={isCore ? 120 : isRaise ? 104 : 98}
              cy={isCore ? 90 : isRaise ? 68 : 78}
              r="7.5"
              fill="#82CB15"
              opacity="0.92"
            />
            {secondaryMuscles.length > 0 && (
              <circle
                cx={isCore ? 132 : 142}
                cy={isCore ? 92 : 78}
                r="4.5"
                fill="#20D477"
                opacity="0.85"
              />
            )}
          </g>
        );
      }
    }
  };

  return (
    <div
      className={[
        'relative rounded-2xl bg-[#0A0E0C] border border-white/10 overflow-hidden flex items-center justify-center',
        compact ? 'h-28' : 'h-48 sm:h-56',
        className,
      ].join(' ')}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(130,203,21,0.16),transparent_68%)]"
      />
      <svg
        viewBox="0 0 240 165"
        role="img"
        aria-label={`Animated exercise movement diagram targeting ${targetMeta.name}`}
        className="relative w-full h-full max-w-[260px]"
      >
        {renderScene()}
      </svg>

      {!compact && (
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[10px] font-medium text-[#9AA39C]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#82CB15]" />
            Primary: <strong className="text-[#F5F7F5]">{targetMeta.name}</strong>
          </span>
          {secondaryMuscles.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#20D477]" />
              Secondary ({secondaryMuscles.length})
            </span>
          )}
        </div>
      )}
    </div>
  );
}
