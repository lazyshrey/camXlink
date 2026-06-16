import React from "react";

interface ControlSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
  disabled: boolean;
  minLabel?: string;
  maxLabel?: string;
}

export default function ControlSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  disabled,
  minLabel,
  maxLabel,
}: ControlSliderProps) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="field-group">
      <div className="field-row-header">
        <label className="field-label">{label}</label>
        <span className="field-value">{display}</span>
      </div>
      <div className="slider-wrapper">
        <input
          type="range"
          className="field-slider"
          min={min}
          max={max}
          step={step}
          value={value}
          style={{ "--slider-pct": `${pct}%` } as React.CSSProperties}
          onChange={(e) => onChange(step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value))}
          onDragStart={(e) => e.preventDefault()}
          disabled={disabled}
        />
      </div>
      {(minLabel || maxLabel) && (
        <div className="slider-ticks">
          <span>{minLabel ?? min}</span>
          <span>{maxLabel ?? max}</span>
        </div>
      )}
    </div>
  );
}
