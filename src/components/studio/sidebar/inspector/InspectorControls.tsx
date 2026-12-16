import { memo, type ReactNode } from "react";
import type { StudioOption } from "@studio/core/options";
import { LAYER_ANIMATION_OPTIONS } from "@studio/core/options";
import type { LayerAnimationPreset } from "@studio/types";

interface InspectorAccordionProps {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

export const InspectorAccordion = memo(function InspectorAccordion({
  title,
  hint,
  defaultOpen = false,
  children,
}: InspectorAccordionProps) {
  return (
    <details open={defaultOpen} className="group border-b border-white/10">
      <summary className="px-2.5 py-1.5 text-xs-tight font-semibold text-slate-200 cursor-pointer select-none flex items-center justify-between gap-2 hover:bg-white/5 list-none">
        <span className="truncate">{title}</span>
        <span className="flex items-center gap-1.5 shrink-0">
          {hint && (
            <span className="font-mono text-2xs font-normal text-slate-400 tabular-nums truncate max-w-36">
              {hint}
            </span>
          )}
          <span
            aria-hidden="true"
            className="text-slate-500 text-2xs group-open:rotate-180 transition-transform"
          >
            ▾
          </span>
        </span>
      </summary>
      <div className="px-2.5 pb-2.5 pt-1 space-y-2">{children}</div>
    </details>
  );
});

interface InspectorSelectProps {
  label: string;
  value: string;
  options: ReadonlyArray<StudioOption>;
  colSpan2?: boolean;
  onChange: (value: string) => void;
  children?: ReactNode;
}

export const InspectorSelect = memo(function InspectorSelect({
  label,
  value,
  options,
  colSpan2 = false,
  onChange,
  children,
}: InspectorSelectProps) {
  return (
    <label className={`flex flex-col gap-0.5 ${colSpan2 ? "col-span-2" : ""}`}>
      <span className="text-2xs text-slate-400">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-studio-surface border border-white/10 rounded px-2 py-1 text-xs-tight text-slate-100 focus:outline-none focus:border-studio-accent"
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
});

interface InspectorColorInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

export const InspectorColorInput = memo(function InspectorColorInput({
  label,
  value,
  onChange,
}: InspectorColorInputProps) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-2xs text-slate-400">{label}</span>
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-full bg-studio-surface border border-white/10 rounded p-0.5 cursor-pointer"
      />
    </label>
  );
});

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

export const RangeField = memo(function RangeField({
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
        onChange={(e) => onChange(Number.parseFloat(e.target.value))}
        className={`w-full accent-studio-accent cursor-pointer ${
          alignTop ? "mt-1.5" : ""
        }`}
      />
    </label>
  );
});

export const LayerHeaderBar = memo(function LayerHeaderBar({
  title,
  badge,
  visible,
  onToggleVisible,
}: {
  title: string;
  badge?: string;
  visible: boolean;
  onToggleVisible: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 pb-1">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs font-semibold text-white truncate">{title}</span>
        {badge && (
          <span className="font-mono text-2xs text-slate-400 truncate">
            {badge}
          </span>
        )}
      </div>
      <button
        type="button"
        title={visible ? "Ocultar esta capa" : "Mostrar esta capa"}
        aria-pressed={visible}
        onClick={onToggleVisible}
        className={`px-2 py-0.5 rounded text-2xs font-semibold border cursor-pointer shrink-0 transition-colors ${
          visible
            ? "bg-studio-surface text-slate-200 border-white/15 hover:bg-studio-elevated"
            : "bg-studio-bg text-slate-500 border-white/10 line-through"
        }`}
      >
        {visible ? "Visible" : "Oculta"}
      </button>
    </div>
  );
});

export const PositionCenterAccordion = memo(function PositionCenterAccordion({
  title,
  x,
  y,
  onChangeX,
  onChangeY,
  onCenter,
}: {
  title: string;
  x: number;
  y: number;
  onChangeX: (val: number) => void;
  onChangeY: (val: number) => void;
  onCenter: (axis: "both" | "x" | "y") => void;
}) {
  return (
    <details className="group border-t border-white/10 pt-1.5">
      <summary className="py-1 text-xs-tight font-medium text-slate-300 cursor-pointer select-none flex items-center justify-between gap-2 hover:text-white list-none">
        <span className="truncate">{title}</span>
        <span className="flex items-center gap-1.5 shrink-0 font-mono text-2xs text-slate-400 tabular-nums">
          <span>
            {Math.round(x)}, {Math.round(y)}
          </span>
          <span className="text-slate-500 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </span>
      </summary>
      <div className="pt-1.5 space-y-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Centrar en X y Y (0, 0)"
            onClick={() => onCenter("both")}
            className="flex-1 py-0.5 rounded bg-studio-elevated hover:bg-studio-hover border border-white/10 text-2xs text-slate-200 cursor-pointer"
          >
            Centrar
          </button>
          <button
            type="button"
            title="Centrar horizontalmente (X = 0)"
            onClick={() => onCenter("x")}
            className="flex-1 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs text-slate-300 cursor-pointer"
          >
            Centro X
          </button>
          <button
            type="button"
            title="Centrar verticalmente (Y = 0)"
            onClick={() => onCenter("y")}
            className="flex-1 py-0.5 rounded bg-studio-surface hover:bg-studio-elevated border border-white/10 text-2xs text-slate-300 cursor-pointer"
          >
            Centro Y
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <RangeField
            label="X"
            valueText={`${Math.round(x)}px`}
            value={x}
            min={-900}
            max={900}
            step={5}
            onChange={onChangeX}
          />
          <RangeField
            label="Y"
            valueText={`${Math.round(y)}px`}
            value={y}
            min={-900}
            max={900}
            step={5}
            onChange={onChangeY}
          />
        </div>
      </div>
    </details>
  );
});

export const LayerAnimationAccordion = memo(function LayerAnimationAccordion({
  animation,
  speed,
  intensity,
  onChange,
}: {
  animation: LayerAnimationPreset;
  speed: number;
  intensity: number;
  onChange: (patch: {
    animation?: LayerAnimationPreset;
    animSpeed?: number;
    animIntensity?: number;
  }) => void;
}) {
  const animLabel =
    LAYER_ANIMATION_OPTIONS.find((o) => o.value === animation)?.label ||
    animation;

  return (
    <details
      open={animation !== "none"}
      className="group border-t border-white/10 pt-1.5"
    >
      <summary className="py-1 text-xs-tight font-medium text-slate-300 cursor-pointer select-none flex items-center justify-between gap-2 hover:text-white list-none">
        <span>Animación</span>
        <span className="flex items-center gap-1.5 shrink-0 text-2xs text-slate-400">
          <span className="truncate max-w-28">{animLabel}</span>
          <span className="text-slate-500 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </span>
      </summary>
      <div className="pt-1.5 space-y-2">
        <InspectorSelect
          label="Efecto de movimiento"
          value={animation}
          options={LAYER_ANIMATION_OPTIONS}
          onChange={(v) => onChange({ animation: v as LayerAnimationPreset })}
        />
        {animation !== "none" && (
          <div className="grid grid-cols-2 gap-2">
            <RangeField
              label="Velocidad"
              valueText={`${speed.toFixed(1)}x`}
              value={speed}
              min={0.2}
              max={3.0}
              step={0.1}
              onChange={(v) => onChange({ animSpeed: v })}
            />
            <RangeField
              label="Intensidad"
              valueText={`${Math.round(intensity * 100)}%`}
              value={intensity}
              min={0}
              max={2.0}
              step={0.05}
              onChange={(v) => onChange({ animIntensity: v })}
            />
          </div>
        )}
      </div>
    </details>
  );
});
