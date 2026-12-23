"use client";

import { useEffect, useRef, useState } from "react";
import { THEMES } from "@/lib/theme";
import { useTheme } from "./ThemeProvider";

export const ThemeMenu = () => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = THEMES.find((option) => option.id === theme) ?? THEMES[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        className="btn btn-ghost min-h-0 px-2.5 py-1.5 text-[12px]"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        Theme
      </button>
      {open && (
        <div className="theme-menu" role="menu" aria-label="Colour theme">
          {THEMES.map((option) => (
            <button
              key={option.id}
              type="button"
              role="menuitemradio"
              aria-checked={theme === option.id}
              className="theme-option"
              onClick={() => {
                setTheme(option.id);
                setOpen(false);
              }}
            >
              <span className="theme-swatches" aria-hidden>
                {option.swatches.map((color) => (
                  <span key={color} style={{ background: color }} />
                ))}
              </span>
              <span>{option.name}</span>
            </button>
          ))}
          <p className="m-0 px-2.5 py-1.5 text-[11px] text-muted">
            {current.name} is active
          </p>
        </div>
      )}
    </div>
  );
};
