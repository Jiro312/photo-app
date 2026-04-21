"use client";

import { useEffect, type RefObject } from "react";

const ROW_PX = 8;   // grid-auto-rows
const GAP_PX = 12;  // margin-bottom on each card (gap-3)

export { ROW_PX as MASONRY_ROW_PX };

export function useMasonryLayout(
  ref: RefObject<HTMLDivElement | null>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  deps: any[],
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const calc = () => {
      for (const child of Array.from(el.children)) {
        const inner = child.firstElementChild as HTMLElement | null;
        const h = inner ? inner.getBoundingClientRect().height : 0;
        (child as HTMLElement).style.gridRowEnd = `span ${Math.ceil((h + GAP_PX) / ROW_PX)}`;
      }
    };

    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
