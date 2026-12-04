import type {
  DistributionChartData,
  TestDirection,
} from "../types/hypothesis";
import { formatStatNumber } from "../utils/formatStats";

interface DistributionChartProps {
  chartData: DistributionChartData;
  direction: TestDirection;
  statSymbol?: string;
  technicalOutcome?: string;
}

export function DistributionChart({
  chartData,
  direction,
  statSymbol = "t",
  technicalOutcome,
}: DistributionChartProps) {
  const width = 640;
  const height = 225;
  const padL = 44;
  const padR = 44;
  const padT = 30;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const {
    x_min: xMin,
    x_max: xMax,
    max_pdf: maxPdf,
    curve_points: curvePoints,
    rejection_regions: rejectionRegions,
    critical_values: critValues,
    critical_labels: critLabels,
    test_statistic: testStat,
    stat_pdf: statPdf,
    is_off_scale: isOffScale,
    off_scale_side: offScaleSide,
    distribution_name: distName,
  } = chartData;

  const safeMaxPdf = maxPdf > 0 ? maxPdf : 0.4;
  const toSvgX = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toSvgY = (y: number) => padT + plotH - (y / (safeMaxPdf * 1.15)) * plotH;
  const baseY = toSvgY(0);

  const curvePath = curvePoints
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"}${toSvgX(p.x).toFixed(2)},${toSvgY(p.y).toFixed(2)}`
    )
    .join(" ");

  const shadePaths = rejectionRegions.map((region) => {
    if (region.length < 2) return "";
    const first = region[0];
    const last = region[region.length - 1];
    const lineSegs = region
      .map((p) => `L${toSvgX(p.x).toFixed(2)},${toSvgY(p.y).toFixed(2)}`)
      .join(" ");
    return `M${toSvgX(first.x).toFixed(2)},${baseY.toFixed(2)} ${lineSegs} L${toSvgX(
      last.x
    ).toFixed(2)},${baseY.toFixed(2)} Z`;
  });

  const statSvgX = isOffScale
    ? offScaleSide === "left"
      ? padL + 10
      : width - padR - 10
    : toSvgX(Math.max(xMin, Math.min(xMax, testStat)));

  const statDotY =
    !isOffScale && statPdf !== null ? toSvgY(statPdf) : padT + plotH * 0.55;

  const statLabelText = isOffScale
    ? `${statSymbol} = ${formatStatNumber(testStat, 4)} (off-scale)`
    : `${statSymbol} = ${formatStatNumber(testStat, 4)}`;

  const statAnchor =
    statSvgX > width - padR - 100
      ? "end"
      : statSvgX < padL + 100
        ? "start"
        : "middle";

  return (
    <div className="rounded-lg border border-teal-200/90 bg-white p-4 shadow-xs">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="text-[14px] font-semibold text-slate-900">{distName}</span>
        <span className="font-mono tabular-nums font-semibold text-[#0F766E]">
          α = 0.05 · {direction} · SciPy PDF
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Sampling distribution plot for ${distName}`}
      >
        {/* Baseline x-axis */}
        <line
          x1={padL}
          y1={baseY}
          x2={width - padR}
          y2={baseY}
          stroke="#94a3b8"
          strokeWidth={1.3}
        />

        {/* Zero reference line */}
        <line
          x1={toSvgX(0)}
          y1={padT}
          x2={toSvgX(0)}
          y2={baseY}
          stroke="#cbd5e1"
          strokeWidth={1}
          strokeDasharray="3 3"
        />

        {/* Amber (#D97706) rejection region shading */}
        {shadePaths.map((d, idx) =>
          d ? (
            <path key={idx} d={d} fill="#D97706" fillOpacity={0.24} />
          ) : null
        )}

        {/* Prominent Deep Teal (#0F766E) sampling distribution curve */}
        <path
          d={curvePath}
          fill="none"
          stroke="#0F766E"
          strokeWidth={2.6}
        />

        {/* Dashed Amber (#D97706) critical value boundaries */}
        {critValues.map((cv, idx) => {
          const cx = toSvgX(cv);
          return (
            <g key={idx}>
              <line
                x1={cx}
                y1={padT + 8}
                x2={cx}
                y2={baseY}
                stroke="#D97706"
                strokeWidth={1.8}
                strokeDasharray="5 3"
              />
              <text
                x={cx}
                y={baseY + 18}
                textAnchor="middle"
                className="fill-[#B45309] font-mono text-[11px] font-semibold"
              >
                {critLabels[idx] ?? cv.toFixed(4)}
              </text>
            </g>
          );
        })}

        {/* Zero axis tick */}
        <text
          x={toSvgX(0)}
          y={baseY + 18}
          textAnchor="middle"
          className="fill-slate-600 font-mono text-[11px] font-medium"
        >
          0
        </text>

        {/* Off-scale broken-axis indicator when |stat| > 6.5 */}
        {isOffScale && (
          <g>
            {offScaleSide === "right" ? (
              <>
                <line
                  x1={width - padR - 26}
                  y1={baseY - 6}
                  x2={width - padR - 20}
                  y2={baseY + 6}
                  stroke="#475569"
                  strokeWidth={1.6}
                />
                <line
                  x1={width - padR - 20}
                  y1={baseY - 6}
                  x2={width - padR - 14}
                  y2={baseY + 6}
                  stroke="#475569"
                  strokeWidth={1.6}
                />
                <path
                  d={`M${statSvgX - 6},${baseY - 26} L${statSvgX + 6},${baseY - 26} M${statSvgX + 2},${baseY - 30} L${statSvgX + 6},${baseY - 26} L${statSvgX + 2},${baseY - 22}`}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={2}
                />
              </>
            ) : (
              <>
                <line
                  x1={padL + 14}
                  y1={baseY - 6}
                  x2={padL + 20}
                  y2={baseY + 6}
                  stroke="#475569"
                  strokeWidth={1.6}
                />
                <line
                  x1={padL + 20}
                  y1={baseY - 6}
                  x2={padL + 26}
                  y2={baseY + 6}
                  stroke="#475569"
                  strokeWidth={1.6}
                />
                <path
                  d={`M${statSvgX + 6},${baseY - 26} L${statSvgX - 6},${baseY - 26} M${statSvgX - 2},${baseY - 30} L${statSvgX - 6},${baseY - 26} L${statSvgX - 2},${baseY - 22}`}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth={2}
                />
              </>
            )}
          </g>
        )}

        {/* Strong Royal Blue (#2563EB) observed test statistic marker */}
        <g>
          <line
            x1={statSvgX}
            y1={padT - 2}
            x2={statSvgX}
            y2={baseY}
            stroke="#2563EB"
            strokeWidth={2.5}
          />
          {!isOffScale && (
            <circle cx={statSvgX} cy={statDotY} r={4.5} fill="#2563EB" />
          )}
          <text
            x={statSvgX}
            y={padT - 9}
            textAnchor={statAnchor}
            className="fill-[#2563EB] font-mono text-[11.5px] font-bold"
          >
            {statLabelText}
          </text>
        </g>
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-700">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="inline-block h-[2.5px] w-4 bg-[#0F766E]" />
            Distribution curve
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="inline-block h-2.5 w-2.5 border border-[#D97706] bg-[#D97706]/30" />
            Rejection region (α = 0.05)
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-[#D97706]" />
            Critical value(s)
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-[#2563EB]">
            <span className="inline-block h-[2.5px] w-4 bg-[#2563EB]" />
            Observed {statSymbol} = {formatStatNumber(testStat, 4)}
            {isOffScale ? " (off-scale)" : ""}
          </span>
        </div>
        {technicalOutcome && (
          <span className="font-semibold text-slate-800">{technicalOutcome}</span>
        )}
      </div>
    </div>
  );
}
