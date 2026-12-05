import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { RotateCw } from 'lucide-react';
import {
  MUSCLE_REGION_MAP,
  type AnatomyView,
  type MuscleRegionId,
} from '../../data/muscleExercises';

interface MusclePathSpec {
  id: MuscleRegionId;
  paths: string[];
  labelX: number;
  labelY: number;
}

/**
 * Modular anatomical SVG paths for Front & Back human musculature.
 * True 3D Y-axis turntable rotation (rotateY 0deg <-> 180deg) powered by framer-motion.
 */
const FRONT_MUSCLE_PATHS: readonly MusclePathSpec[] = [
  {
    id: 'traps',
    paths: [
      'M118 76 C126 68 134 65 138 74 L126 87 L106 89 Z',
      'M182 76 C174 68 166 65 162 74 L174 87 L194 89 Z',
    ],
    labelX: 150,
    labelY: 74,
  },
  {
    id: 'front_delts',
    paths: [
      'M95 94 C101 86 113 86 116 96 C117 107 109 117 98 117 C92 111 91 101 95 94 Z',
      'M205 94 C199 86 187 86 184 96 C183 107 191 117 202 117 C208 111 209 101 205 94 Z',
    ],
    labelX: 104,
    labelY: 103,
  },
  {
    id: 'side_delts',
    paths: [
      'M84 102 C86 92 92 89 96 94 C93 104 94 114 97 122 C88 122 82 112 84 102 Z',
      'M216 102 C214 92 208 89 204 94 C207 104 206 114 203 122 C212 122 218 112 216 102 Z',
    ],
    labelX: 210,
    labelY: 106,
  },
  {
    id: 'upper_chest',
    paths: [
      'M117 93 C128 88 140 88 148 94 L148 106 C137 107 124 106 116 103 Z',
      'M183 93 C172 88 160 88 152 94 L152 106 C163 107 176 106 184 103 Z',
    ],
    labelX: 150,
    labelY: 98,
  },
  {
    id: 'middle_chest',
    paths: [
      'M115 106 C126 108 138 108 148 108 L148 124 C136 126 122 124 114 118 Z',
      'M185 106 C174 108 162 108 152 108 L152 124 C164 126 178 124 186 118 Z',
    ],
    labelX: 150,
    labelY: 116,
  },
  {
    id: 'lower_chest',
    paths: [
      'M114 121 C124 127 137 128 148 126 L148 137 C134 139 120 135 113 128 Z',
      'M186 121 C176 127 163 128 152 126 L152 137 C166 139 180 135 187 128 Z',
    ],
    labelX: 150,
    labelY: 132,
  },
  {
    id: 'lats',
    paths: [
      'M107 126 L114 134 L118 166 C111 161 106 146 107 126 Z',
      'M193 126 L186 134 L182 166 C189 161 194 146 193 126 Z',
    ],
    labelX: 111,
    labelY: 147,
  },
  {
    id: 'biceps',
    paths: [
      'M86 124 C95 122 102 125 103 136 C103 151 98 167 90 174 C82 169 81 144 86 124 Z',
      'M214 124 C205 122 198 125 197 136 C197 151 202 167 210 174 C218 169 219 144 214 124 Z',
    ],
    labelX: 93,
    labelY: 150,
  },
  {
    id: 'forearms',
    paths: [
      'M84 178 C91 176 96 180 95 194 C93 211 86 227 77 236 C71 232 73 203 84 178 Z',
      'M216 178 C209 176 204 180 205 194 C207 211 214 227 223 236 C229 232 227 203 216 178 Z',
    ],
    labelX: 83,
    labelY: 208,
  },
  {
    id: 'abs',
    paths: [
      'M135 142 L148 142 L148 158 L135 158 Z',
      'M152 142 L165 142 L165 158 L152 158 Z',
      'M135 162 L148 162 L148 179 L136 179 Z',
      'M152 162 L165 162 L164 179 L152 179 Z',
      'M136 183 L148 183 L148 202 L139 202 Z',
      'M152 183 L164 183 L161 202 L152 202 Z',
      'M139 206 L161 206 L156 226 L144 226 Z',
    ],
    labelX: 150,
    labelY: 178,
  },
  {
    id: 'obliques',
    paths: [
      'M118 146 L132 146 L133 204 L121 212 C116 196 115 168 118 146 Z',
      'M182 146 L168 146 L167 204 L179 212 C184 196 185 168 182 146 Z',
    ],
    labelX: 176,
    labelY: 180,
  },
  {
    id: 'quadriceps',
    paths: [
      'M115 232 C124 228 134 234 139 252 L141 322 C133 330 120 330 113 318 C108 292 108 256 115 232 Z',
      'M185 232 C176 228 166 234 161 252 L159 322 C167 330 180 330 187 318 C192 292 192 256 185 232 Z',
    ],
    labelX: 124,
    labelY: 282,
  },
  {
    id: 'adductors',
    paths: [
      'M137 238 L148 242 L147 306 L141 312 Z',
      'M163 238 L152 242 L153 306 L159 312 Z',
    ],
    labelX: 150,
    labelY: 274,
  },
  {
    id: 'calves',
    paths: [
      'M116 352 C124 348 132 350 135 362 C136 382 132 406 126 420 L118 420 C114 398 112 372 116 352 Z',
      'M184 352 C176 348 168 350 165 362 C164 382 168 406 174 420 L182 420 C186 398 188 372 184 352 Z',
    ],
    labelX: 125,
    labelY: 384,
  },
] as const;

const BACK_MUSCLE_PATHS: readonly MusclePathSpec[] = [
  {
    id: 'traps',
    paths: ['M138 66 L162 66 L186 90 L166 100 L150 96 L134 100 L114 90 Z'],
    labelX: 150,
    labelY: 84,
  },
  {
    id: 'rear_delts',
    paths: [
      'M94 94 C102 88 112 90 116 100 C115 111 106 119 95 118 C90 111 90 100 94 94 Z',
      'M206 94 C198 88 188 90 184 100 C185 111 194 119 205 118 C210 111 210 100 206 94 Z',
    ],
    labelX: 104,
    labelY: 105,
  },
  {
    id: 'side_delts',
    paths: [
      'M84 104 C86 94 91 90 95 95 C92 106 93 115 96 122 C87 122 82 114 84 104 Z',
      'M216 104 C214 94 209 90 205 95 C208 106 207 115 204 122 C213 122 218 114 216 104 Z',
    ],
    labelX: 210,
    labelY: 108,
  },
  {
    id: 'upper_back',
    paths: [
      'M118 102 L148 99 L148 136 L122 134 C117 124 116 112 118 102 Z',
      'M182 102 L152 99 L152 136 L178 134 C183 124 184 112 182 102 Z',
    ],
    labelX: 150,
    labelY: 118,
  },
  {
    id: 'lats',
    paths: [
      'M107 124 L121 137 L135 144 L132 184 L118 180 C108 164 104 143 107 124 Z',
      'M193 124 L179 137 L165 144 L168 184 L182 180 C192 164 196 143 193 124 Z',
    ],
    labelX: 118,
    labelY: 158,
  },
  {
    id: 'lower_back',
    paths: [
      'M135 148 L148 148 L148 206 L132 204 C131 184 133 164 135 148 Z',
      'M165 148 L152 148 L152 206 L168 204 C169 184 167 164 165 148 Z',
    ],
    labelX: 150,
    labelY: 178,
  },
  {
    id: 'triceps',
    paths: [
      'M85 124 C95 122 103 126 104 140 C103 156 97 170 89 175 C81 168 80 144 85 124 Z',
      'M215 124 C205 122 197 126 196 140 C197 156 203 170 211 175 C219 168 220 144 215 124 Z',
    ],
    labelX: 93,
    labelY: 150,
  },
  {
    id: 'forearms',
    paths: [
      'M83 178 C91 177 95 182 94 196 C91 212 85 227 77 236 C71 232 73 203 83 178 Z',
      'M217 178 C209 177 205 182 206 196 C209 212 215 227 223 236 C229 232 227 203 217 178 Z',
    ],
    labelX: 217,
    labelY: 208,
  },
  {
    id: 'glutes',
    paths: [
      'M118 210 C128 206 140 208 148 214 L148 256 C133 259 117 252 113 236 C112 224 114 215 118 210 Z',
      'M182 210 C172 206 160 208 152 214 L152 256 C167 259 183 252 187 236 C188 224 186 215 182 210 Z',
    ],
    labelX: 150,
    labelY: 233,
  },
  {
    id: 'hamstrings',
    paths: [
      'M115 258 C126 261 138 261 146 259 L144 326 C134 332 121 330 115 318 C111 297 112 274 115 258 Z',
      'M185 258 C174 261 162 261 154 259 L156 326 C166 332 179 330 185 318 C189 297 188 274 185 258 Z',
    ],
    labelX: 171,
    labelY: 294,
  },
  {
    id: 'calves',
    paths: [
      'M116 346 C126 340 136 344 140 360 C141 384 134 408 127 424 L118 424 C113 398 111 368 116 346 Z',
      'M184 346 C174 340 164 344 160 360 C159 384 166 408 173 424 L182 424 C187 398 189 368 184 346 Z',
    ],
    labelX: 126,
    labelY: 382,
  },
] as const;

export interface InteractiveAnatomySvgProps {
  view: AnatomyView;
  selectedMuscle: MuscleRegionId | null;
  secondaryMuscles?: readonly MuscleRegionId[];
  onSelectMuscle: (muscleId: MuscleRegionId) => void;
  onToggleView?: () => void;
  compact?: boolean;
  className?: string;
}

const PATH_TRANSITION = {
  duration: 0.18,
  ease: [0.16, 1, 0.3, 1] as const,
};

interface AnatomyFaceProps {
  face: AnatomyView;
  uid: string;
  isVisibleFace: boolean;
  selectedMuscle: MuscleRegionId | null;
  hoveredMuscle: MuscleRegionId | null;
  secondaryMuscles: readonly MuscleRegionId[];
  onHoverMuscle: (id: MuscleRegionId | null) => void;
  onSelectMuscle: (id: MuscleRegionId) => void;
}

function AnatomyFaceSvg({
  face,
  uid,
  isVisibleFace,
  selectedMuscle,
  hoveredMuscle,
  secondaryMuscles,
  onHoverMuscle,
  onSelectMuscle,
}: AnatomyFaceProps) {
  const specs = face === 'front' ? FRONT_MUSCLE_PATHS : BACK_MUSCLE_PATHS;
  const activeFocusSpec = hoveredMuscle
    ? specs.find((s) => s.id === hoveredMuscle) ?? null
    : selectedMuscle
      ? specs.find((s) => s.id === selectedMuscle) ?? null
      : null;

  const auraId = `fixia-aura-${face}-${uid}`;
  const baseBodyId = `fixia-body-${face}-${uid}`;
  const glowId = `fixia-glow-${face}-${uid}`;

  return (
    <svg
      viewBox="0 0 300 470"
      role="img"
      aria-label={`Interactive 3D human muscle anatomy — ${face === 'front' ? 'Front View' : 'Back View'}`}
      className="w-full h-auto block overflow-visible"
    >
      <defs>
        <radialGradient id={auraId} cx="50%" cy="38%" r="54%">
          <stop offset="0%" stopColor="#82CB15" stopOpacity="0.18" />
          <stop offset="65%" stopColor="#20D477" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#080B0A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={baseBodyId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2D3732" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#141917" stopOpacity="0.98" />
        </linearGradient>
        <filter id={glowId} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Studio Aura */}
      <ellipse cx="150" cy="210" rx="116" ry="188" fill={`url(#${auraId})`} />

      {/* Sculpted Silhouette */}
      <g
        fill={`url(#${baseBodyId})`}
        stroke="rgba(245,247,245,0.17)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      >
        <path d="M134 26 C134 15 166 15 166 26 C168 39 164 52 158 59 C155 62 145 62 142 59 C136 52 132 39 134 26 Z" />
        <path d="M140 58 L160 58 L164 74 L136 74 Z" />
        <path d="M114 82 C128 74 172 74 186 82 L206 94 C216 102 218 118 214 134 L224 194 L231 242 C233 250 227 256 221 254 L214 238 L200 184 L194 140 L185 206 C191 226 194 264 190 318 L188 352 C190 382 186 414 183 436 L191 452 C192 456 186 458 178 458 L166 456 L168 434 L161 364 L156 326 L151 258 L149 258 L144 326 L139 364 L132 434 L134 456 L122 458 C114 458 108 456 109 452 L117 436 C114 414 110 382 112 352 L110 318 C106 264 109 226 115 206 L106 140 L100 184 L86 238 L79 254 C73 256 67 250 69 242 L76 194 L86 134 C82 118 84 102 94 94 Z" />
      </g>

      {/* Anatomical Depth Lines */}
      <g stroke="rgba(245,247,245,0.1)" strokeWidth="1" fill="none">
        {face === 'front' ? (
          <>
            <path d="M119 85 Q150 93 181 85" />
            <line x1="150" y1="88" x2="150" y2="232" strokeDasharray="3 4" />
          </>
        ) : (
          <line x1="150" y1="72" x2="150" y2="220" strokeDasharray="2 3" />
        )}
        <ellipse cx="127" cy="336" rx="11" ry="7" />
        <ellipse cx="173" cy="336" rx="11" ry="7" />
      </g>

      {/* Interactive Muscle Paths */}
      {specs.map((spec) => {
        const isSelected = selectedMuscle === spec.id;
        const isSecondary = !isSelected && secondaryMuscles.includes(spec.id);
        const isHovered = hoveredMuscle === spec.id;
        const meta = MUSCLE_REGION_MAP[spec.id];

        const targetFill = isSelected
          ? '#82CB15'
          : isSecondary
            ? '#20D477'
            : isHovered
              ? '#9AE629'
              : '#9AA39C';

        const targetFillOpacity = isSelected
          ? 0.92
          : isSecondary
            ? 0.56
            : isHovered
              ? 0.44
              : 0.16;

        const targetStroke = isSelected
          ? '#E1FF9E'
          : isSecondary
            ? '#20D477'
            : isHovered
              ? '#82CB15'
              : 'rgba(245, 247, 245, 0.24)';

        const targetStrokeWidth = isSelected ? 1.75 : isHovered ? 1.4 : 1;

        return (
          <motion.g
            key={`${face}-${spec.id}`}
            role="button"
            tabIndex={isVisibleFace ? 0 : -1}
            aria-label={`Select ${meta.name}`}
            aria-pressed={isSelected}
            data-muscle-id={spec.id}
            onClick={() => onSelectMuscle(spec.id)}
            onMouseEnter={() => onHoverMuscle(spec.id)}
            onMouseLeave={() => onHoverMuscle(null)}
            onFocus={() => onHoverMuscle(spec.id)}
            onBlur={() => onHoverMuscle(null)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectMuscle(spec.id);
              }
            }}
            whileTap={{ scale: 0.985 }}
            style={{ transformOrigin: `${spec.labelX}px ${spec.labelY}px` }}
            className="cursor-pointer outline-none"
            filter={isSelected ? `url(#${glowId})` : undefined}
          >
            {spec.paths.map((d, idx) => (
              <motion.path
                key={idx}
                d={d}
                initial={false}
                animate={{
                  fill: targetFill,
                  fillOpacity: targetFillOpacity,
                  stroke: targetStroke,
                  strokeWidth: targetStrokeWidth,
                }}
                transition={PATH_TRANSITION}
              />
            ))}
          </motion.g>
        );
      })}

      {/* Animated Focus Beacon */}
      {isVisibleFace && activeFocusSpec && (
        <motion.g
          pointerEvents="none"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{
            opacity: 1,
            scale: 1,
            x: activeFocusSpec.labelX,
            y: activeFocusSpec.labelY,
          }}
          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        >
          <motion.circle
            cx={0}
            cy={0}
            r={9}
            fill="none"
            stroke="#82CB15"
            strokeWidth="1.2"
            animate={{ scale: [0.85, 1.35, 0.85], opacity: [0.65, 0.15, 0.65] }}
            transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          />
          <circle cx={0} cy={0} r={4} fill="#82CB15" stroke="#080B0A" strokeWidth="1.5" />
        </motion.g>
      )}
    </svg>
  );
}

const ANATOMY_FLIP_VARIANTS = {
  anterior: {
    rotateY: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 185,
      damping: 24,
      mass: 0.9,
    },
  },
  flip: {
    rotateY: 180,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 185,
      damping: 24,
      mass: 0.9,
    },
  },
};

const PEDESTAL_FLIP_VARIANTS = {
  anterior: {
    rotateZ: 0,
    transition: { type: 'spring' as const, stiffness: 160, damping: 22 },
  },
  flip: {
    rotateZ: 180,
    transition: { type: 'spring' as const, stiffness: 160, damping: 22 },
  },
};

export function InteractiveAnatomySvg({
  view,
  selectedMuscle,
  secondaryMuscles = [],
  onSelectMuscle,
  onToggleView,
  compact = false,
  className = '',
}: InteractiveAnatomySvgProps) {
  const uid = useId().replace(/:/g, '');
  const [hoveredMuscle, setHoveredMuscle] = useState<MuscleRegionId | null>(null);
  const pointerStartX = useRef<number | null>(null);
  const flipState: 'anterior' | 'flip' = view === 'back' ? 'flip' : 'anterior';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null || !onToggleView) return;
    const deltaX = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(deltaX) >= 40) {
      onToggleView();
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        data-flip-state={flipState}
        className={`relative select-none touch-pan-y ${className}`}
      >
        {/* 3D Perspective Stage */}
        <div
          style={{ perspective: '1150px' }}
          className={`relative mx-auto ${compact ? 'max-w-[215px]' : 'max-w-[280px] sm:max-w-[305px]'}`}
        >
          {/* Rotating Dual-Face 3D Human Model ('anterior' 0deg <-> 'flip' 180deg) */}
          <motion.div
            initial={false}
            variants={ANATOMY_FLIP_VARIANTS}
            animate={flipState}
            style={{ transformStyle: 'preserve-3d' }}
            className="relative w-full"
          >
            {/* ANTERIOR / FRONT FACE (0deg) */}
            <div
              style={{
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
              className={view === 'front' ? 'relative z-10' : 'relative z-0 pointer-events-none'}
            >
              <AnatomyFaceSvg
                face="front"
                uid={uid}
                isVisibleFace={view === 'front'}
                selectedMuscle={selectedMuscle}
                hoveredMuscle={hoveredMuscle}
                secondaryMuscles={secondaryMuscles}
                onHoverMuscle={setHoveredMuscle}
                onSelectMuscle={onSelectMuscle}
              />
            </div>

            {/* POSTERIOR / BACK FACE (180deg) */}
            <div
              style={{
                transform: 'rotateY(180deg)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
              className={`absolute inset-0 ${view === 'back' ? 'z-10' : 'z-0 pointer-events-none'}`}
            >
              <AnatomyFaceSvg
                face="back"
                uid={uid}
                isVisibleFace={view === 'back'}
                selectedMuscle={selectedMuscle}
                hoveredMuscle={hoveredMuscle}
                secondaryMuscles={secondaryMuscles}
                onHoverMuscle={setHoveredMuscle}
                onSelectMuscle={onSelectMuscle}
              />
            </div>
          </motion.div>

          {/* 3D Turntable Pedestal Floor Ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative -mt-4 mx-auto w-[74%] h-7 flex items-center justify-center"
          >
            <motion.div
              variants={PEDESTAL_FLIP_VARIANTS}
              animate={flipState}
              className="w-full h-full rounded-full border border-[#82CB15]/35 bg-[radial-gradient(ellipse_at_center,rgba(130,203,21,0.16),transparent_72%)]"
              style={{ transform: 'rotateX(70deg)' }}
            />
          </div>
        </div>

        {/* Smooth Live Readout + 3D Turn Control */}
        <div className="mt-2 min-h-[26px] flex items-center justify-center gap-2.5 flex-wrap">
          <AnimatePresence mode="wait" initial={false}>
            {hoveredMuscle ? (
              <motion.span
                key={`hover-${hoveredMuscle}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="text-[11px] font-semibold text-[#4D7C0F] dark:text-[#82CB15] tracking-wide"
              >
                {MUSCLE_REGION_MAP[hoveredMuscle].name} ·{' '}
                {MUSCLE_REGION_MAP[hoveredMuscle].category}
              </motion.span>
            ) : selectedMuscle ? (
              <motion.span
                key={`sel-${selectedMuscle}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="text-[11px] font-semibold text-[#525E56] dark:text-[#9AA39C]"
              >
                {view === 'front' ? 'Front' : 'Back'} ·{' '}
                <strong className="text-[#4D7C0F] dark:text-[#82CB15]">
                  {MUSCLE_REGION_MAP[selectedMuscle].name}
                </strong>
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-[11px] text-[#525E56] dark:text-[#9AA39C]"
              >
                Tap muscle or swipe to rotate 3D
              </motion.span>
            )}
          </AnimatePresence>

          {onToggleView && !compact && (
            <button
              type="button"
              onClick={onToggleView}
              className="h-6 px-2.5 rounded-lg border border-white/12 bg-white/[0.05] hover:border-[#82CB15]/50 text-[10px] font-semibold text-[#F5F7F5] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCw className="h-3 w-3 text-[#82CB15]" aria-hidden="true" />
              {view === 'front' ? 'Rotate to Back' : 'Rotate to Front'}
            </button>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
