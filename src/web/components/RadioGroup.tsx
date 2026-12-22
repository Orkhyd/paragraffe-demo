import { type ReactNode, useId } from "react";

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

interface RadioGroupProps<T extends string> {
  label: string;
  options: readonly RadioOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className: string;
  optionClassName: string;
  disabled?: boolean;
  renderLabel?: (label: string) => ReactNode;
}

export function RadioGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
  optionClassName,
  disabled = false,
  renderLabel = (label) => label,
}: RadioGroupProps<T>) {
  const name = useId();
  return (
    <div
      className={className}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
    >
      {options.map((option) => (
        <label key={option.value} className={`radio-option ${optionClassName}`}>
          <input
            type="radio"
            name={name}
            value={option.value}
            aria-label={option.description}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => onChange(option.value)}
          />
          <span>{renderLabel(option.label)}</span>
        </label>
      ))}
    </div>
  );
}
