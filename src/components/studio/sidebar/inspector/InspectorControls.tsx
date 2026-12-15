import type { ChangeEvent, ReactNode } from "react";
import type { StudioOption } from "@studio/core/options";

interface InspectorAccordionProps {
  title: string;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}

export function InspectorAccordion({
  title,
  isOpen,
  defaultOpen = false,
  onToggle,
  children,
}: InspectorAccordionProps) {
  const expanded = isOpen !== undefined ? isOpen : defaultOpen;

  if (onToggle) {
    return (
      <section className={expanded ? "bg-studio-surface/35" : ""}>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
          className={`w-full px-3.5 py-2.5 text-left font-semibold cursor-pointer select-none flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-studio-accent/70 ${
            expanded
              ? "text-white bg-studio-elevated/70"
              : "text-slate-300 hover:text-white hover:bg-white/5"
          }`}
        >
          <span className="truncate">{title}</span>
          <span
            aria-hidden="true"
            className={`text-slate-400 text-2xs transition-transform duration-150 shrink-0 ${
              expanded ? "rotate-180 text-studio-accent" : ""
            }`}
          >
            ▾
          </span>
        </button>
        {expanded && children}
      </section>
    );
  }

  return (
    <details open={expanded} className="group">
      <summary className="px-3.5 py-2.5 font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between hover:bg-white/5">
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
        onChange={(e: ChangeEvent<HTMLSelectElement>) =>
          onChange(e.target.value)
        }
        className="bg-studio-surface border border-white/10 rounded px-2 py-1.5 text-slate-100 focus:outline-none focus:border-studio-accent"
      >
        {children ??
          options.map((opt: StudioOption) => (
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
        onChange={(e: ChangeEvent<HTMLInputElement>) =>
          onChange(e.target.value)
        }
        className="h-8 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
      />
    </label>
  );
}
