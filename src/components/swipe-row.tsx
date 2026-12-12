'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface SwipeAction {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  className: string;
}

const ACTION_WIDTH = 76;

/** Resistance past an edge: the further you pull, the less it follows */
function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * overshoot);
}

/**
 * A row that slides left under a finger to reveal actions. Touch only:
 * mouse and keyboard users reach the same actions from the row's detail view.
 */
export function SwipeRow({
  actions,
  children,
  className,
}: {
  actions: SwipeAction[];
  children: React.ReactNode;
  className?: string;
}) {
  const width = actions.length * ACTION_WIDTH;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{
    x: number;
    y: number;
    base: number;
    axis: 'x' | 'y' | null;
    id: number;
  } | null>(null);
  const moved = useRef(false);
  const open = offset !== 0;

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, base: offset, axis: null, id: e.pointerId };
    moved.current = false;
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis) {
      // Commit to a direction only after ~10px, so vertical scrolling stays smooth
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        d.axis = 'x';
        e.currentTarget.setPointerCapture(d.id);
        setDragging(true);
      } else if (Math.abs(dy) > 10) {
        d.axis = 'y';
      } else {
        return;
      }
    }
    if (d.axis !== 'x') return;
    moved.current = true;
    let next = d.base + dx;
    if (next > 0) next = rubberband(next, width);
    if (next < -width) next = -width - rubberband(-width - next, width);
    setOffset(next);
  }

  function onPointerEnd() {
    const d = drag.current;
    drag.current = null;
    if (!d || d.axis !== 'x') return;
    setDragging(false);
    setOffset(prev => (prev < -width / 2 ? -width : 0));
  }

  return (
    <div className={cn('relative overflow-hidden', className)}>
      <div
        className="absolute inset-y-0 right-0 flex"
        style={{ width }}
        aria-hidden={!open}
      >
        {actions.map(action => (
          <button
            key={action.label}
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOffset(0);
              action.onClick();
            }}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-1 text-[13px] font-semibold text-white',
              action.className
            )}
          >
            {action.icon}
            {action.label}
          </button>
        ))}
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={e => {
          // A drag, or a tap while open, shouldn't also open the row
          if (moved.current || open) {
            e.stopPropagation();
            e.preventDefault();
            if (!moved.current) setOffset(0);
            moved.current = false;
          }
        }}
        className={cn(
          'relative touch-pan-y bg-card',
          !dragging &&
            'transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)] motion-reduce:transition-none',
          open && 'shadow-[8px_0_16px_rgba(16,10,30,0.18)]'
        )}
        style={{ transform: `translateX(${offset}px)` }}
      >
        {children}
      </div>
    </div>
  );
}
