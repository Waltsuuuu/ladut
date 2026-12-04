import { useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import { isCardTap, updateCardTap } from './cardTap';
import type { CardTapGesture } from './cardTap';

function control(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return target.closest(
    'button:not([data-trail-toggle]), a, input, select, textarea, summary, [role="button"]',
  );
}

/** Observe pointer gestures without capturing them or preventing native scrolling. */
export function useCardTap(toggle: () => void) {
  const ref = useRef<HTMLElement>(null);
  const gesture = useRef<CardTapGesture | null>(null);
  const scroll = useRef({ version: 0, at: -Infinity });
  useEffect(() => {
    const card = ref.current;
    if (!card) return;
    const down = (event: PointerEvent) => {
      gesture.current = null;
      if (!event.isPrimary || event.button !== 0 || control(event.target))
        return;
      gesture.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        started: performance.now(),
        scrollVersion: scroll.current.version,
        cancelled: false,
        ended: false,
      };
    };
    const move = (event: PointerEvent) => {
      if (gesture.current?.id === event.pointerId)
        updateCardTap(gesture.current, event.clientX, event.clientY);
    };
    const up = (event: PointerEvent) => {
      if (gesture.current?.id !== event.pointerId) return;
      updateCardTap(gesture.current, event.clientX, event.clientY);
      gesture.current.ended = true;
    };
    const cancel = (event: PointerEvent) => {
      if (gesture.current?.id === event.pointerId)
        gesture.current.cancelled = true;
    };
    const otherPointer = (event: PointerEvent) => {
      if (!event.isPrimary && gesture.current) gesture.current.cancelled = true;
    };
    const onScroll = () => {
      scroll.current = {
        version: scroll.current.version + 1,
        at: performance.now(),
      };
    };
    card.addEventListener('pointerdown', down, { passive: true });
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerup', up, { passive: true });
    document.addEventListener('pointercancel', cancel, { passive: true });
    document.addEventListener('pointerdown', otherPointer, { passive: true });
    window.addEventListener('scroll', onScroll, {
      capture: true,
      passive: true,
    });
    return () => {
      card.removeEventListener('pointerdown', down);
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', cancel);
      document.removeEventListener('pointerdown', otherPointer);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, []);
  function onClick(event: MouseEvent<HTMLElement>) {
    if (control(event.target)) return;
    const target = event.target instanceof Element ? event.target : null;
    if (event.detail === 0 && target?.closest('[data-trail-toggle]')) {
      gesture.current = null;
      toggle();
      return;
    }
    const tap = gesture.current;
    gesture.current = null;
    if (
      isCardTap(tap, performance.now(), scroll.current.version) &&
      performance.now() - scroll.current.at > 200 &&
      !window.getSelection()?.toString()
    )
      toggle();
  }
  return { ref, onClick };
}
