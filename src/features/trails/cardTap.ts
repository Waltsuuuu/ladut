export interface CardTapGesture {
  id: number;
  x: number;
  y: number;
  started: number;
  scrollVersion: number;
  cancelled: boolean;
  ended: boolean;
}

export function updateCardTap(
  gesture: CardTapGesture,
  x: number,
  y: number,
): void {
  if (Math.hypot(x - gesture.x, y - gesture.y) > 8) gesture.cancelled = true;
}

export function isCardTap(
  gesture: CardTapGesture | null,
  now: number,
  scrollVersion: number,
): boolean {
  return (
    gesture !== null &&
    gesture.ended &&
    !gesture.cancelled &&
    now >= gesture.started &&
    now - gesture.started <= 600 &&
    gesture.scrollVersion === scrollVersion
  );
}
