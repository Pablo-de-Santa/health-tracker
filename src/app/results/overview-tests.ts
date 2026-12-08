import type { SystemId } from './health-data';

export interface OverviewTest {
  system: SystemId;
  systemName: string;
  color: string;
  title: string;
  owned: boolean;
  result?: { value: string; unit: string; status: string; flagged: boolean };
}

export const overviewCapacity = 6;

export function overviewPages(tests: readonly OverviewTest[]): OverviewTest[][] {
  const owned = tests.filter(test => test.owned);
  const available = tests.filter(test => !test.owned);
  // Reserve two rotating result positions when purchased results exceed the display.
  const pinnedCount = owned.length > overviewCapacity
    ? overviewCapacity - Math.min(2, owned.length - overviewCapacity)
    : owned.length;
  const pinned = owned.slice(0, pinnedCount);
  const pool = owned.length >= overviewCapacity ? owned.slice(pinnedCount) : available;
  const slots = overviewCapacity - pinned.length;
  if (!slots || pool.length <= slots) return [[...pinned, ...pool]];
  const pages: OverviewTest[][] = [];
  for (let start = 0; start < pool.length; start += slots) {
    pages.push([...pinned, ...pool.slice(Math.min(start, pool.length - slots), Math.min(start + slots, pool.length))]);
  }
  return pages;
}

interface TestAnchor { slot: number; x: number; y: number; width: number; height: number }
interface OverviewHeading { right: number; bottom: number }

export function routeTestConnectors(anchors: readonly TestAnchor[], width: number, height: number, heading?: OverviewHeading) {
  const narrow = width < 760;
  const ordered = [...anchors].sort((a, b) => a.x - b.x || a.slot - b.slot);
  const middle = Math.floor(ordered.length / 2);
  const columns = [ordered.slice(0, middle), ordered.slice(middle)].map((side, column) => {
    const right = column === 1;
    return side.sort((a, b) => a.y - b.y || a.slot - b.slot).map(anchor => {
      const preferredX = right
        ? (narrow ? .70 : .77) * width
        : (narrow ? .31 : .52) * width - anchor.width;
      const clearHeading = !narrow && !right && heading ? heading.right + 12 : 14;
      const x = Math.min(width - anchor.width - 14, Math.max(clearHeading, preferredX));
      return { ...anchor, cardX: x };
    });
  });
  const leftEdge = Math.max(0, ...columns[0].map(anchor => anchor.cardX + anchor.width + 8));
  const rightEdge = Math.min(width, ...columns[1].map(anchor => anchor.cardX - 8));
  const inGutter = (anchor: TestAnchor) => anchor.x >= leftEdge && anchor.x <= rightEdge;
  return columns.flatMap((side, column) => {
    if (!side.length) return [];
    const right = column === 1;
    const approach = narrow ? 4 : 9;
    const gutterAnchors = side.filter(inGutter).map(anchor => anchor.x);
    const startRail = (right ? Math.max(...gutterAnchors) : Math.min(...gutterAnchors)) + (right ? approach : -approach);
    const gap = 12;
    const totalHeight = side.reduce((sum, anchor) => sum + anchor.height, 0) + (side.length - 1) * gap;
    const top = narrow && heading ? Math.max(12, heading.bottom + 10) : 12;
    const bottom = height - (narrow ? (right ? 78 : 56) : 49);
    const firstY = Math.max(top, Math.min(height * (narrow ? .30 : .22), bottom - totalHeight));
    const extraGap = Math.min(
      Math.max(0, bottom - firstY - totalHeight) / Math.max(1, side.length - 1),
      Math.max(0, height * (narrow ? .21 : .23) - Math.max(...side.map(anchor => anchor.height)) - gap),
    );
    let cardY = firstY;
    let lastY = -Infinity;
    return side.map(anchor => {
      const y = cardY;
      cardY += anchor.height + gap + extraGap;
      const endX = anchor.cardX + (right ? -8 : anchor.width + 8);
      const endY = y + 16;
      const bendX = (startRail + endX) / 2;
      // Leave the body horizontally before fanning into the labels. All pipes on
      // a side share the same bend x and preserve their vertical order.
      const dotY = lastY = Math.max(anchor.y, lastY + 3);
      const showDot = inGutter(anchor) && dotY > 0 && dotY < height;
      const room = showDot && (right ? endX > startRail : endX < startRail);
      const path = room
        ? `M${anchor.x},${dotY} H${startRail} C${bendX},${dotY} ${bendX},${endY} ${endX},${endY}`
        : '';
      return { slot: anchor.slot, x: anchor.cardX, y, dotX: anchor.x, dotY, showDot, path };
    });
  });
}
