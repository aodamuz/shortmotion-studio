import type { ChangeEvent } from "react";

interface RangeFieldProps {
  label: string;
  valueText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  colSpan2?: boolean;
  alignTop?: boolean;
  onChange: (value: number) => void;
}

export default function RangeField({
  label,
  valueText,
  value,
  min,
  max,
  step,
  colSpan2 = false,
  alignTop = false,
  onChange,
}: RangeFieldProps) {
  return (
    <label className={`flex flex-col gap-1 ${colSpan2 ? "col-span-2" : ""}`}>
      <div className="flex items-center justify-between text-slate-400">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-slate-300">
          {valueText}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          onChange(Number.parseFloat(e.target.value))
        }
        className={`w-full accent-studio-accent cursor-pointer ${
          alignTop ? "mt-1.5" : ""
        }`}
      />
    </label>
  );
}
