export type VeitDateTimeFieldProps = {
  label: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  value: Date;
  /** Nur mit gültigen Werten, auf die Minute genau. */
  onChange: (value: Date) => void;
  min?: Date;
  max?: Date;
};
