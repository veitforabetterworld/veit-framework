import { ChevronDown } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import { useState, type ReactNode } from 'react';
import { useVeitPopupHistory } from '@veit/react-dialog';
import { veitSelectClass } from './VeitFormPrimitives.js';

export type VeitSelectOption = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

export type VeitSelectProps = {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: readonly VeitSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  name?: string;
  className?: string;
  'aria-label'?: string;
};

export function VeitSelect({
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder,
  disabled,
  invalid,
  id,
  name,
  className = '',
  'aria-label': ariaLabel,
}: VeitSelectProps) {
  const [open, setOpen] = useState(false);
  useVeitPopupHistory(open, () => setOpen(false));
  return (
    <Select.Root open={open} onOpenChange={setOpen} value={value} defaultValue={defaultValue} onValueChange={onValueChange} disabled={disabled} name={name}>
      <Select.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className={`${veitSelectClass} inline-flex items-center justify-between gap-2 ${invalid ? 'border-destructive' : ''} ${className}`.trim()}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          className="z-1000 max-h-72 overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-lg"
        >
          <Select.Viewport className="p-1">
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="cursor-pointer rounded-md px-2 py-1.5 text-sm outline-none data-highlighted:bg-muted"
              >
                <Select.ItemText>{option.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
