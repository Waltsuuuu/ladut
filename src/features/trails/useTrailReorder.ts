import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { SavedTrail } from './model';
import { dragTarget, reorderTrails } from './ordering';

/** Only the grip captures touch gestures; names and the dialog remain scrollable. */
export function useTrailReorder(
  trails: SavedTrail[],
  onReorder: (trails: SavedTrail[]) => void,
) {
  const list = useRef<HTMLOListElement>(null);
  const latest = useRef({ trails, onReorder });
  latest.current = { trails, onReorder };
  const [preview, setPreview] = useState<{ id: string; target: number } | null>(
    null,
  );
  const frame = useRef(0);
  const drag = useRef<{
    id: string;
    pointer: number;
    y: number;
    target: number;
    original: SavedTrail[];
    centers: number[];
    pane: HTMLDialogElement;
    scrollTop: number;
  } | null>(null);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      drag.current = null;
    },
    [],
  );

  function finish(commit: boolean) {
    const active = drag.current;
    drag.current = null;
    cancelAnimationFrame(frame.current);
    setPreview(null);
    if (commit && active && latest.current.trails === active.original) {
      const reordered = reorderTrails(
        active.original,
        active.id,
        active.target,
      );
      if (reordered !== active.original) latest.current.onReorder(reordered);
    }
  }
  function step() {
    const active = drag.current;
    if (!active) return;
    if (
      !list.current?.isConnected ||
      latest.current.trails !== active.original
    ) {
      finish(false);
      return;
    }
    const bounds = active.pane.getBoundingClientRect();
    const header =
      active.pane.querySelector('.dialog-header')?.getBoundingClientRect()
        .height ?? 0;
    const speed =
      active.y < bounds.top + header + 35
        ? -8
        : active.y > bounds.bottom - 35
          ? 8
          : 0;
    active.pane.scrollTop += speed;
    const target = dragTarget(
      active.centers,
      active.y + active.pane.scrollTop - active.scrollTop,
    );
    if (target !== active.target) {
      active.target = target;
      setPreview({ id: active.id, target });
    }
    frame.current = requestAnimationFrame(step);
  }
  function start(id: string, event: PointerEvent<HTMLSpanElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    const pane = list.current?.closest('dialog');
    if (!list.current || !pane) return;
    const centers = Array.from(list.current.children).map((row) => {
      const rect = row.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    const target = trails.findIndex((trail) => trail.trailId === id);
    if (target < 0) return;
    event.preventDefault();
    list.current.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      pointer: event.pointerId,
      y: event.clientY,
      target,
      original: trails,
      centers,
      pane,
      scrollTop: pane.scrollTop,
    };
    setPreview({ id, target });
    frame.current = requestAnimationFrame(step);
  }
  return {
    list,
    dragging: preview?.id ?? null,
    ordered: preview
      ? reorderTrails(trails, preview.id, preview.target)
      : trails,
    grip: (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLSpanElement>) => start(id, event),
    }),
    events: {
      onPointerMove: (event: PointerEvent<HTMLOListElement>) => {
        if (drag.current?.pointer === event.pointerId)
          drag.current.y = event.clientY;
      },
      onPointerUp: (event: PointerEvent<HTMLOListElement>) => {
        if (drag.current?.pointer === event.pointerId) {
          drag.current.target = dragTarget(
            drag.current.centers,
            event.clientY +
              drag.current.pane.scrollTop -
              drag.current.scrollTop,
          );
          finish(true);
        }
      },
      onPointerCancel: () => finish(false),
      onLostPointerCapture: () => {
        if (drag.current) finish(false);
      },
    },
  };
}
