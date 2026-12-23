"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

import { LiquidGlassSurface } from "./liquid-glass-surface";

type MaterialElementProps = React.HTMLAttributes<HTMLElement> & {
  as?: React.ElementType;
  disabled?: boolean;
  href?: string;
  rel?: string;
  type?: React.ButtonHTMLAttributes<HTMLButtonElement>["type"];
};

type OnSlabProps = {
  /** Same fill as every glass surface, without a nested backdrop-filter. */
  onSlab?: boolean;
};

type LiquidMaterialProps = Omit<
  React.ComponentPropsWithoutRef<typeof LiquidGlassSurface>,
  "fill"
> &
  OnSlabProps;
type LiquidPillProps = React.ComponentPropsWithoutRef<typeof LiquidGlassSurface> & OnSlabProps;

function renderLiquidGlass(
  shape: "card" | "pill",
  props: React.ComponentPropsWithoutRef<typeof LiquidGlassSurface> & OnSlabProps,
  ref: React.Ref<HTMLElement>
) {
  const { className, onSlab = false, fill = true, ...rest } = props;

  return (
    <LiquidGlassSurface
      ref={ref}
      fill={fill}
      data-material={shape === "pill" ? "liquid-glass-pill" : "liquid-glass-card"}
      className={cn(
        shape === "pill" ? "app-material-liquid-pill" : "app-material-liquid-card",
        onSlab && "app-glass-on-slab",
        className
      )}
      {...rest}
    />
  );
}

export const WoodPanel = React.forwardRef<HTMLElement, MaterialElementProps>(function WoodPanel(
  { as, className, ...props },
  ref
) {
  const Component = as || "div";

  return (
    <Component
      ref={ref}
      data-material="wood-panel"
      className={cn("app-material-wood-panel", className)}
      {...props}
    />
  );
});

export const LiquidGlassCard = React.forwardRef<HTMLElement, LiquidMaterialProps>(
  function LiquidGlassCard({ className, onSlab, ...props }, ref) {
    return renderLiquidGlass("card", { ...props, fill: true, onSlab, className }, ref);
  }
);

export const LiquidGlassPill = React.forwardRef<HTMLElement, LiquidPillProps>(
  function LiquidGlassPill({ className, fill = true, onSlab, ...props }, ref) {
    return renderLiquidGlass("pill", { ...props, fill, onSlab, className }, ref);
  }
);


const PAPER_POPOVER_CLASS =
  "app-material-paper-popover rounded-lg bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_35%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-[var(--app-panel-ink,var(--foreground))] [box-shadow:none] [&:is([role=toolbar],[role=listbox],[role=menu])>button]:bg-transparent [&:is([role=toolbar],[role=listbox],[role=menu]):not(.rounded-full)]:p-0 [&:is([role=toolbar],[role=listbox],[role=menu]):not(.rounded-full)]:gap-0 [&:is([role=toolbar],[role=listbox],[role=menu]):not(.rounded-full)]:overflow-auto [&:is([role=toolbar],[role=listbox],[role=menu]):not(.rounded-full)>button]:rounded-none [&[role=toolbar]:not(.rounded-full)>button]:min-h-9 [&[role=toolbar]:not(.rounded-full)>button]:min-w-9 [&:is([role=toolbar],[role=listbox],[role=menu])>button:is(:hover:not(:disabled),:active,[aria-selected=true],[aria-pressed=true])]:bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)]";

/** A flat wood-tinted slip over paper; constrained menus scroll within its rounded edge. */
export const PaperPopover = React.forwardRef<HTMLElement, MaterialElementProps>(function PaperPopover(
  { as, className, ...props },
  ref
) {
  const Component = as || "div";

  return (
    <Component
      ref={ref}
      data-material="paper-popover"
      className={cn(PAPER_POPOVER_CLASS, className)}
      {...props}
    />
  );
});
