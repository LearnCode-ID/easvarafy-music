'use client';

import React, { forwardRef } from 'react';

export type SymbolVariant = 'monochrome' | 'duotone' | 'fill';
export interface SymbolProps extends React.SVGProps<SVGSVGElement> {
  variant?: SymbolVariant;
  size?: string | number;
  title?: string;
  alt?: string;
  color?: string;
  /** Compatibility with existing app consumers; SF artwork has fixed weights. */
  weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';
}
type GlyphProps = Omit<React.SVGProps<SVGSVGElement>, 'size'> & { size?: number };
type Glyph = React.ComponentType<GlyphProps>;
interface Variants { monochrome: Glyph; duotone: Glyph; fill: Glyph }

/** Named SVG adapter; imported SF components preserve their original viewBoxes. */
export function createSymbol(glyphs: Variants, name: string, defaultVariant: SymbolVariant = 'monochrome') {
  const Symbol = forwardRef<SVGSVGElement, SymbolProps>(function AppSymbol({
    variant, weight, size = 24, className, strokeWidth: _strokeWidth, fill, title, alt, color, style,
    'aria-label': ariaLabel, 'aria-labelledby': labelledBy, 'aria-hidden': hidden,
    ...props
  }, ref) {
    const filled = fill === 'currentColor' || /(?:^|\s)fill-current(?:\s|$)/.test(className || '');
    const selectedVariant = weight === 'fill' || weight === 'duotone' ? weight : variant ?? (filled ? 'fill' : defaultVariant);
    const Glyph = glyphs[selectedVariant];
    const label = ariaLabel ?? title ?? alt;
    return <Glyph
      {...props}
      ref={ref}
      size={typeof size === 'number' ? size : 24}
      width={size}
      height={size}
      className={className}
      style={{ ...(color ? { color } : {}), ...style, ...(name === 'MoreVertical' ? { transform: `${style?.transform ?? ''} rotate(90deg)`.trim() } : {}) }}
      data-symbol={name}
      data-symbol-source="sf-symbols-lib"
      data-symbol-variant={selectedVariant}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-hidden={hidden ?? (!label && !labelledBy ? true : undefined)}
      focusable="false"
    />;
  });
  Symbol.displayName = `${name}Symbol`;
  return Symbol;
}
