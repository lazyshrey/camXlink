import React from "react";

interface MonitorChartProps {
  data: number[];
  label: string;
  currentValue: string;
  color: string;
  minMax: number;
  id: string;
  icon?: React.ReactNode;
}

export default function MonitorChart({
  data,
  label,
  currentValue,
  color,
  minMax,
  id,
  icon,
}: MonitorChartProps) {
  const chartWidth = 280;
  const chartHeight = 80;
  const maxVal = Math.max(minMax, ...data, 1);
  let pathD = "";
  let fillD = "";

  if (data.length > 1) {
    const points = data.map((val, idx) => {
      const x = (idx / 39) * chartWidth;
      const y = chartHeight - (val / maxVal) * (chartHeight - 12) - 6;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    pathD = `M ${points.join(" L ")}`;
    fillD = `M 0,${chartHeight} L ${points.join(" L ")} L ${chartWidth},${chartHeight} Z`;
  } else if (data.length === 1) {
    const y = chartHeight - (data[0] / maxVal) * (chartHeight - 12) - 6;
    pathD = `M 0,${y} L ${chartWidth},${y}`;
    fillD = `M 0,${chartHeight} L 0,${y} L ${chartWidth},${y} L ${chartWidth},${chartHeight} Z`;
  }

  return (
    <div className="monitor-chart-card">
      <div className="monitor-chart-info">
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {icon}
          <span className="monitor-chart-label">{label}</span>
        </div>
        <span className="monitor-chart-value" style={{ color }}>
          {currentValue}
        </span>
      </div>
      <div className="monitor-chart-wrapper">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          width="100%"
          height={chartHeight}
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={`gradient-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.15" />
              <stop offset="100%" stopColor={color} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            y1={chartHeight / 2}
            x2={chartWidth}
            y2={chartHeight / 2}
            stroke="rgba(255,255,255,0.05)"
            strokeDasharray="2,2"
          />
          <line
            x1="0"
            y1={chartHeight - 2}
            x2={chartWidth}
            y2={chartHeight - 2}
            stroke="rgba(255,255,255,0.05)"
          />
          {pathD && (
            <>
              <path d={fillD} fill={`url(#gradient-${id})`} />
              <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
