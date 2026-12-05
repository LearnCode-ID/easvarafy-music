"use client";

import {
  Children,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** Scroll-only presentation: does not select music or change a link's destination. */
export function HomeScrollRail({
  children,
  label,
  className,
  pages,
  activeKey,
}: {
  children: ReactNode;
  label: string;
  className: string;
  pages?: string[];
  activeKey?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const count = Children.count(children);
  const [position, setPosition] = useState({
    start: false,
    end: false,
    page: 0,
  });
  const move = useCallback((item: HTMLElement, center = false) => {
    const rail = ref.current;
    if (!rail) return;
    const left =
      rail.scrollLeft +
      item.getBoundingClientRect().left -
      rail.getBoundingClientRect().left;
    rail.scrollTo({
      left: center
        ? left - (rail.clientWidth - item.offsetWidth) / 2
        : left - parseFloat(getComputedStyle(rail).paddingLeft),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, []);
  useEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const edge =
          rail.getBoundingClientRect().left +
          parseFloat(getComputedStyle(rail).paddingLeft);
        const distances = Array.from(rail.children).map((item) =>
          Math.abs(item.getBoundingClientRect().left - edge)
        );
        const page = distances.length
          ? distances.indexOf(Math.min(...distances))
          : 0;
        const next = {
          start: rail.scrollLeft > 2,
          end: rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 2,
          page,
        };
        setPosition((old) =>
          old.start === next.start &&
          old.end === next.end &&
          old.page === next.page
            ? old
            : next
        );
      });
    };
    measure();
    rail.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    Array.from(rail.children).forEach((child) => observer.observe(child));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      rail.removeEventListener("scroll", measure);
    };
  }, [count]);
  useEffect(() => {
    const rail = ref.current;
    if (!rail || !activeKey) return;
    const active = Array.from(rail.children).find(
      (item) => (item as HTMLElement).dataset.scrollKey === activeKey
    );
    if (active) move(active as HTMLElement, true);
  }, [activeKey, move]);
  return (
    <div className="home-scroll-group">
      <div
        className="home-scroll-frame"
        data-scroll-start={position.start}
        data-scroll-end={position.end}
      >
        <div
          id={id}
          ref={ref}
          role="group"
          aria-label={label}
          className={className}
          onClickCapture={(event) => {
            if (pages) return;
            const target = (event.target as HTMLElement).closest<HTMLElement>(
              "button,a"
            );
            if (target && ref.current?.contains(target)) move(target, true);
          }}
          onFocusCapture={(event) => {
            const item = Array.from(ref.current?.children || []).find((child) =>
              child.contains(event.target)
            );
            if (item) move(item as HTMLElement, !pages);
          }}
        >
          {children}
        </div>
      </div>
      {pages && (
        <>
          <div
            className="home-carousel-dots"
            role="group"
            aria-label="Pilih kartu Wrapped"
          >
            {pages.map((title, index) => (
              <button
                key={title}
                type="button"
                aria-label={`Lihat kartu ${index + 1} dari ${
                  pages.length
                }: ${title}`}
                aria-current={position.page === index ? "true" : undefined}
                aria-controls={id}
                title={title}
                onClick={() => {
                  const item = ref.current?.children[index];
                  if (item) move(item as HTMLElement);
                }}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <p
            className="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            Kartu {position.page + 1} dari {pages.length}:{" "}
            {pages[position.page]}
          </p>
        </>
      )}
    </div>
  );
}
