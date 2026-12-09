"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from '@/components/icons';
import { useBackHandler } from "@/lib/native/backButton";

/** Viewport-level modal with shared accessible bottom-sheet behaviour. */
export function PlaylistActionDialog({
  title,
  label = title,
  id,
  onClose,
  children,
  closeLabel = "Tutup pengaturan playlist",
  appearance = "default",
  anchor = "center",
  headerActions,
}: {
  title: string;
  label?: string;
  id?: string;
  onClose: () => void;
  children: ReactNode;
  closeLabel?: string;
  appearance?: "default" | "player-actions" | "playlist-sheet" | "poster-editor";
  /** "bottom" docks the popup like a mobile sheet (e.g. consent details). */
  anchor?: "center" | "bottom";
  headerActions?: ReactNode;
}) {
  const isSheet = appearance === "player-actions" || appearance === "playlist-sheet";
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useBackHandler(true, () => closeRef.current());
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      }
      if (event.key !== "Tab") return;
      const items = [
        ...dialog.querySelectorAll<HTMLElement>(
          'button, input, textarea, select, summary, [tabindex="0"]'
        ),
      ].filter(
        (item) => !item.matches(":disabled") && item.getClientRects().length > 0
      );
      if (!items.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0],
        last = items[items.length - 1];
      const outside = !items.includes(document.activeElement as HTMLElement);
      if (event.shiftKey && (document.activeElement === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || outside)
      ) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener("keydown", keys);
    return () => {
      dialog.removeEventListener("keydown", keys);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  // Switching from the options view must not leave focus on a removed button.
  useEffect(() => {
    dialogRef.current
      ?.querySelector<HTMLButtonElement>("button")
      ?.focus({ preventScroll: true });
  }, [title]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className={`playlist-dialog-backdrop${isSheet ? " bottom-sheet-backdrop" : ""}${appearance !== "default" ? ` ${appearance}-backdrop` : ""}${anchor === "bottom" ? " playlist-backdrop-sheet" : ""}`}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={label === title ? titleId : undefined}
        aria-label={label === title ? undefined : label}
        tabIndex={-1}
        className="playlist-action-dialog"
        data-presentation={isSheet ? "bottom-sheet" : "dialog"}
        onClick={(event) => event.stopPropagation()}
      >
        {isSheet && <div
          className="bottom-sheet-handle"
          data-testid="bottom-sheet-handle"
          aria-hidden="true"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            dragStart.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
            dialogRef.current?.classList.add('is-dragging');
          }}
          onPointerMove={(event) => {
            if (!dragStart.current) return;
            const distance = Math.max(0, event.clientY - dragStart.current.y);
            dialogRef.current?.style.setProperty('--sheet-drag', `${distance}px`);
          }}
          onPointerUp={(event) => {
            const start = dragStart.current;
            dragStart.current = null;
            dialogRef.current?.classList.remove('is-dragging');
            dialogRef.current?.style.removeProperty('--sheet-drag');
            if (start && event.clientY - start.y > 80 && event.clientY - start.y > Math.abs(event.clientX - start.x)) closeRef.current();
          }}
          onPointerCancel={() => {
            dragStart.current = null;
            dialogRef.current?.classList.remove('is-dragging');
            dialogRef.current?.style.removeProperty('--sheet-drag');
          }}
        ><span /></div>}
        <header className="playlist-dialog-heading">
          <h2
            id={titleId}
            title={title}
            className="font-bold text-lg min-w-0 break-words line-clamp-2"
          >
            {title}
          </h2>
          {headerActions}
          <button
            type="button"
            className="playlist-icon shrink-0"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <div className="playlist-dialog-content space-y-4">{children}</div>
      </div>
    </div>,
    document.body
  );
}
