import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Icon } from '../../app/Icon';

export function RemovalNotice({
  name,
  onUndo,
  onDismiss,
}: {
  name: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    width: number;
    horizontal: boolean;
  } | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDismiss, 180);
    return () => window.clearTimeout(timer);
  }, [leaving, onDismiss]);

  function reset() {
    gesture.current = null;
    setDragging(false);
    setOffset(0);
  }
  function start(event: PointerEvent<HTMLDivElement>) {
    if (
      leaving ||
      !event.isPrimary ||
      event.button !== 0 ||
      (event.target instanceof Element && event.target.closest('button'))
    )
      return;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: event.currentTarget.clientWidth,
      horizontal: false,
    };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        reset();
        return;
      }
      current.horizontal = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    setOffset(dx);
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.x;
    gesture.current = null;
    setDragging(false);
    if (
      current.horizontal &&
      Math.abs(dx) >= Math.min(96, current.width * 0.25)
    ) {
      setOffset(Math.sign(dx) * (current.width + 32));
      setLeaving(true);
    } else setOffset(0);
  }

  return (
    <div className="removal-notice-wrap">
      <div
        className="undo-notice removal-notice"
        role="status"
        data-dragging={dragging}
        data-leaving={leaving}
        style={{
          transform: `translateX(${offset}px)`,
          opacity: Math.max(0, 1 - Math.abs(offset) / 400),
        }}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={reset}
        onLostPointerCapture={() => {
          if (gesture.current) reset();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onDismiss();
        }}
      >
        <span>{name} poistettu.</span>
        <div className="removal-notice-actions">
          <button
            type="button"
            className="button button-quiet"
            onClick={onUndo}
            disabled={leaving}
          >
            Kumoa
          </button>
          <button
            type="button"
            className="button button-quiet icon-button"
            aria-label="Sulje poistoilmoitus"
            onClick={onDismiss}
            disabled={leaving}
          >
            <Icon name="close" />
          </button>
        </div>
      </div>
    </div>
  );
}
