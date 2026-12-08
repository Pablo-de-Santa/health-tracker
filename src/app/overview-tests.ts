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

interface TestAnchor { slot: number; x: number; y: number; width: number }

export function routeTestConnectors(anchors: readonly TestAnchor[], width: number, height: number) {
  const narrow = width < 760;
  const ordered = [...anchors].sort((a, b) => a.x - b.x || a.slot - b.slot);
  const middle = Math.floor(ordered.length / 2);
  return [ordered.slice(0, middle), ordered.slice(middle)].flatMap((side, column) => {
    const right = column === 1;
    const approach = narrow ? 4 : 9;
    const startRail = (right ? Math.max(...side.map(item => item.x)) : Math.min(...side.map(item => item.x))) + (right ? approach : -approach);
    let lastY = -Infinity;
    return side.sort((a, b) => a.y - b.y || a.slot - b.slot).map((anchor, row) => {
      const x = Math.max(14, Math.min(width - anchor.width - 14, right
        ? (narrow ? .70 : .77) * width
        : (narrow ? .31 : .52) * width - anchor.width));
      const y = height * ((narrow ? .30 : .22) + row * (narrow ? .21 : .23));
      const endX = x + (right ? -13 : anchor.width + 10);
      const endY = y + 23;
      const bendX = (startRail + endX) / 2;
      // Leave the body horizontally before fanning into the labels. All pipes on
      // a side share the same bend x and preserve their vertical order.
      const dotY = lastY = Math.max(anchor.y, lastY + 3);
      const room = right ? endX > startRail : endX < startRail;
      const path = room
        ? `M${anchor.x},${dotY} H${startRail} C${bendX},${dotY} ${bendX},${endY} ${endX},${endY}`
        : '';
      return { slot: anchor.slot, x, y, dotX: anchor.x, dotY, path };
    });
  });
}
