import React from 'react';
import * as Slider from '@radix-ui/react-slider';

interface EditorialSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onValueChange: (val: number) => void;
  variant?: 'hairline' | 'default';
  accentColor?: string;
  className?: string;
  ariaLabel?: string;
}

export const EditorialSlider: React.FC<EditorialSliderProps> = ({
  value,
  min,
  max,
  step = 0.1,
  disabled = false,
  onValueChange,
  variant = 'default',
  accentColor,
  className = '',
  ariaLabel,
}) => {
  const safeMax = max > min ? max : min + 1;
  const clampedValue = Math.min(safeMax, Math.max(min, Number.isFinite(value) ? value : min));
  const isHairline = variant === 'hairline';

  return (
    <Slider.Root
      value={[clampedValue]}
      min={min}
      max={safeMax}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      onValueChange={([next]) => {
        if (typeof next === 'number') onValueChange(next);
      }}
      className={`group relative flex touch-none select-none items-center ${
        isHairline ? 'h-3 w-full cursor-pointer' : 'h-4 cursor-pointer'
      } ${disabled ? 'cursor-default opacity-40' : ''} ${className}`}
    >
      <Slider.Track
        className={`relative w-full grow overflow-hidden rounded-full bg-white/15 transition-all ${
          isHairline ? 'h-[2px] group-hover:h-[4px]' : 'h-[3px]'
        }`}
      >
        <Slider.Range
          className="absolute h-full rounded-full transition-colors"
          style={{ backgroundColor: accentColor || '#ffffff' }}
        />
      </Slider.Track>
      <Slider.Thumb
        className={`block rounded-full bg-white shadow transition-all focus:outline-none ${
          isHairline
            ? 'h-2.5 w-2.5 scale-75 opacity-0 group-hover:scale-100 group-hover:opacity-100 focus:opacity-100'
            : 'h-3 w-3 hover:scale-110 focus:ring-2 focus:ring-white/40'
        }`}
      />
    </Slider.Root>
  );
};
