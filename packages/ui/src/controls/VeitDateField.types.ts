export type VeitDateFieldProps = {
  label: string;
  labelHidden?: boolean;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  /** Ein Tag als `2027-01-31` bzw. eine Uhrzeit als `18:30`; leer: '' */
  value: string;
  onChange: (value: string) => void;
  /** Lässt sich wieder leeren. */
  clearable?: boolean;
  min?: string;
  max?: string;
};
export type VeitDateTimeFieldProps = Omit<VeitDateFieldProps, 'labelHidden' | 'value' | 'onChange' | 'clearable' | 'min' | 'max'> & {
  value: Date;
  /** Nur mit gültigen Werten. */
  onChange: (value: Date) => void;
  min?: Date;
  max?: Date;
};
