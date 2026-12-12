'use client';

import { cn } from '@/lib/utils';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** A pill-shaped dropdown for filters; outlined when it narrows the view */
export function FilterSelect({
  value,
  onValueChange,
  options,
  label,
  active = false,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  label: string;
  /** Draw it outlined to show it's filtering */
  active?: boolean;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          'press h-10! shrink-0 gap-1.5 rounded-full border-0 bg-card px-4 text-sm font-medium text-foreground shadow-none data-[size=default]:h-10 [&_svg]:opacity-100 [&_svg:not([class*=text-])]:text-foreground',
          active && 'font-semibold ring-[1.5px] ring-foreground ring-inset',
          className
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(option => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
