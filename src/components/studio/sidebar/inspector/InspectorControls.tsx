import type { ReactNode } from "react";
import type { StudioOption } from "@studio/core/options";

interface InspectorAccordionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function InspectorAccordion({
  title,
  defaultOpen = false,
  children,
}: InspectorAccordionProps) {
  return (
    <details open={defaultOpen} className="group">
      <summary className="px-3 py-2 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
        <span>{title}</span>
        <span className="text-slate-500 text-2xs group-open:rotate-180 transition-transform">
          ▾
        </span>
      </summary>
      {children}
    </details>
  );
}

interface InspectorSelectProps {
  label: string;
  value: string;
  options: ReadonlyArray<StudioOption>;
  colSpan2?: boolean;
  onChange: (value: string) => void;
  children?: ReactNode;
}

export function InspectorSelect({
  label,
  value,
  options,
  colSpan2 = false,
  onChange,
  children,
}: InspectorSelectProps) {
  return (
    <label className={`flex flex-col gap-1 ${colSpan2 ? "col-span-2" : ""}`}>
      <span className="text-slate-400">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
      >
        {children ??
          options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
      </select>
    </label>
  );
}

interface InspectorColorInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export function InspectorColorInput({
  label,
  value,
  onChange,
}: InspectorColorInputProps) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-slate-400">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
      />
    </label>
  );
}
