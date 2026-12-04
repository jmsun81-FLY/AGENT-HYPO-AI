import { jsPDF } from "jspdf";
import type {
  DistributionChartData,
  PythonHypothesisResult,
} from "../types/hypothesis";
import { formatPValue, formatStatNumber } from "./formatStats";

function toPdfSafeText(input: string): string {
  return input
    .replace(/μ₀/g, "mu_0")
    .replace(/μ/g, "mu")
    .replace(/x̄/g, "x-bar")
    .replace(/σ/g, "sigma")
    .replace(/α/g, "alpha")
    .replace(/H₀/g, "H0")
    .replace(/Hₐ/g, "Ha")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/→/g, "->")
    .replace(/[−–]/g, "-")
    .replace(/—/g, "--")
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"');
}

function cleanMarkdownForPdf(input: string): string {
  return toPdfSafeText(
    input
      .replace(/^#{1,4}\s+/gm, "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\\alpha/g, "alpha")
      .replace(/\\mu_0/g, "mu_0")
      .replace(/\\mu/g, "mu")
      .replace(/\\bar\{x\}/g, "x-bar")
      .replace(/\\sigma/g, "sigma")
      .replace(/\\le/g, "<=")
      .replace(/\\ge/g, ">=")
      .replace(/\\ne/g, "!=")
      .replace(/\$/g, "")
  ).trim();
}

/**
 * Render the exact Python + SciPy distribution data onto a high-resolution
 * offscreen canvas (1600x560) for crisp print-grade embedding inside jsPDF.
 * Uses zero JS statistical approximations — strictly plots Python coordinates.
 */
function renderChartDataToPng(
  chartData: DistributionChartData,
  directionLabel: string,
  statSymbol: string
): string | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const W = 1600;
  const H = 560;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // White card background + border
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);

  // Title bar inside chart
  ctx.fillStyle = "#0F172A";
  ctx.font = "bold 26px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(chartData.distribution_name, 40, 46);

  ctx.fillStyle = "#0F766E";
  ctx.font = "bold 22px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`α = 0.05 · ${directionLabel} · SciPy PDF`, W - 40, 46);

  const padL = 96;
  const padR = 96;
  const padT = 92;
  const padB = 112;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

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
  } = chartData;

  const safeMaxPdf = maxPdf > 0 ? maxPdf : 0.4;
  const toX = (x: number) => padL + ((x - xMin) / (xMax - xMin)) * plotW;
  const toY = (y: number) => padT + plotH - (y / (safeMaxPdf * 1.15)) * plotH;
  const baseY = toY(0);

  // Baseline axis
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padL, baseY);
  ctx.lineTo(W - padR, baseY);
  ctx.stroke();

  // Zero centerline
  ctx.save();
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(toX(0), padT);
  ctx.lineTo(toX(0), baseY);
  ctx.stroke();
  ctx.restore();

  // Amber rejection region shading
  ctx.fillStyle = "rgba(217, 119, 6, 0.25)";
  for (const region of rejectionRegions) {
    if (region.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(toX(region[0].x), baseY);
    for (const pt of region) {
      ctx.lineTo(toX(pt.x), toY(pt.y));
    }
    ctx.lineTo(toX(region[region.length - 1].x), baseY);
    ctx.closePath();
    ctx.fill();
  }

  // Deep Teal (#0F766E) distribution curve
  if (curvePoints.length > 1) {
    ctx.strokeStyle = "#0F766E";
    ctx.lineWidth = 5;
    ctx.beginPath();
    curvePoints.forEach((pt, idx) => {
      const px = toX(pt.x);
      const py = toY(pt.y);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  // Dashed Amber (#D97706) critical value lines & labels
  critValues.forEach((cv, idx) => {
    const cx = toX(cv);
    ctx.save();
    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(cx, padT + 14);
    ctx.lineTo(cx, baseY);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#B45309";
    ctx.font = "bold 22px monospace";
    ctx.textAlign = "center";
    ctx.fillText(critLabels[idx] ?? cv.toFixed(4), cx, baseY + 34);
  });

  // Zero axis label
  ctx.fillStyle = "#475569";
  ctx.font = "600 22px monospace";
  ctx.textAlign = "center";
  ctx.fillText("0", toX(0), baseY + 34);

  // Royal Blue (#2563EB) observed test statistic + off-scale indicator
  const statX = isOffScale
    ? offScaleSide === "left"
      ? padL + 22
      : W - padR - 22
    : toX(Math.max(xMin, Math.min(xMax, testStat)));
  const statY =
    !isOffScale && statPdf !== null ? toY(statPdf) : padT + plotH * 0.55;

  if (isOffScale) {
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 3;
    const bx = offScaleSide === "right" ? W - padR - 54 : padL + 36;
    ctx.beginPath();
    ctx.moveTo(bx, baseY - 12);
    ctx.lineTo(bx + 12, baseY + 12);
    ctx.moveTo(bx + 12, baseY - 12);
    ctx.lineTo(bx + 24, baseY + 12);
    ctx.stroke();

    ctx.strokeStyle = "#2563EB";
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (offScaleSide === "right") {
      ctx.moveTo(statX - 14, baseY - 52);
      ctx.lineTo(statX + 14, baseY - 52);
      ctx.moveTo(statX + 4, baseY - 62);
      ctx.lineTo(statX + 14, baseY - 52);
      ctx.lineTo(statX + 4, baseY - 42);
    } else {
      ctx.moveTo(statX + 14, baseY - 52);
      ctx.lineTo(statX - 14, baseY - 52);
      ctx.moveTo(statX - 4, baseY - 62);
      ctx.lineTo(statX - 14, baseY - 52);
      ctx.lineTo(statX - 4, baseY - 42);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = "#2563EB";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(statX, padT - 4);
  ctx.lineTo(statX, baseY);
  ctx.stroke();

  if (!isOffScale) {
    ctx.fillStyle = "#2563EB";
    ctx.beginPath();
    ctx.arc(statX, statY, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const statText = isOffScale
    ? `${statSymbol} = ${formatStatNumber(testStat, 4)} (off-scale)`
    : `${statSymbol} = ${formatStatNumber(testStat, 4)}`;
  ctx.fillStyle = "#2563EB";
  ctx.font = "bold 24px monospace";
  ctx.textAlign =
    statX > W - padR - 210 ? "right" : statX < padL + 210 ? "left" : "center";
  ctx.fillText(statText, statX, padT - 16);

  // Legend strip at bottom
  const legendY = H - 24;
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, H - 56);
  ctx.lineTo(W - 40, H - 56);
  ctx.stroke();

  let lx = 44;
  // Distribution curve legend
  ctx.strokeStyle = "#0F766E";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lx, legendY - 6);
  ctx.lineTo(lx + 34, legendY - 6);
  ctx.stroke();
  ctx.fillStyle = "#334155";
  ctx.font = "600 20px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Distribution curve", lx + 44, legendY);
  lx += 265;

  // Rejection region legend
  ctx.fillStyle = "rgba(217, 119, 6, 0.32)";
  ctx.fillRect(lx, legendY - 17, 22, 20);
  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 2;
  ctx.strokeRect(lx, legendY - 17, 22, 20);
  ctx.fillStyle = "#334155";
  ctx.fillText("Rejection region (α = 0.05)", lx + 32, legendY);
  lx += 330;

  // Critical value legend
  ctx.save();
  ctx.strokeStyle = "#D97706";
  ctx.lineWidth = 3.5;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.moveTo(lx, legendY - 6);
  ctx.lineTo(lx + 34, legendY - 6);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#334155";
  ctx.fillText("Critical value(s)", lx + 44, legendY);
  lx += 245;

  // Observed statistic legend
  ctx.strokeStyle = "#2563EB";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lx, legendY - 6);
  ctx.lineTo(lx + 34, legendY - 6);
  ctx.stroke();
  ctx.fillStyle = "#2563EB";
  ctx.font = "bold 20px monospace";
  ctx.fillText(
    `Observed ${statSymbol} = ${formatStatNumber(testStat, 4)}${isOffScale ? " (off-scale)" : ""}`,
    lx + 44,
    legendY
  );

  return canvas.toDataURL("image/png");
}

export function generatePdfReport(
  result: PythonHypothesisResult,
  interpretation: string | null
): void {
  if (
    result.status !== "success" ||
    !result.statistics ||
    !result.sample_info ||
    !result.hypotheses ||
    !result.outcomes
  ) {
    return;
  }

  const stats = result.statistics;
  const info = result.sample_info;
  const hyp = result.hypotheses;
  const outcomes = result.outcomes;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const PAGE_W = 210;
  const PAGE_H = 297;
  const MARGIN = 15;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const BOTTOM_LIMIT = PAGE_H - 18;

  let y = MARGIN;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN + 4;
    }
  };

  const drawSectionHeading = (
    title: string,
    accentHex: [number, number, number]
  ) => {
    ensureSpace(14);
    doc.setFillColor(accentHex[0], accentHex[1], accentHex[2]);
    doc.rect(MARGIN, y, 2.2, 5.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(20, 43, 69); // #142B45
    doc.text(toPdfSafeText(title), MARGIN + 5, y + 4.3);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, y + 7, PAGE_W - MARGIN, y + 7);
    y += 10.5;
  };

  const drawKeyValueRow = (label: string, value: string, shaded: boolean) => {
    const safeLabel = toPdfSafeText(label);
    const safeValue = toPdfSafeText(value);
    const labelW = 56;
    const valueLines = doc.splitTextToSize(safeValue, CONTENT_W - labelW - 6) as string[];
    const rowH = Math.max(6.8, valueLines.length * 4.5 + 2.5);
    ensureSpace(rowH + 1);

    if (shaded) {
      doc.setFillColor(248, 250, 252);
      doc.rect(MARGIN, y, CONTENT_W, rowH, "F");
    }
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.rect(MARGIN, y, CONTENT_W, rowH);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(safeLabel, MARGIN + 3, y + 4.6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(15, 23, 42);
    doc.text(valueLines, MARGIN + labelW, y + 4.6);
    y += rowH;
  };

  // =========================================================================
  // A. REPORT HEADER
  // =========================================================================
  doc.setFillColor(20, 43, 69); // Deep Navy #142B45
  doc.rect(MARGIN, y, CONTENT_W, 24, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text("AGENT HYPO", MARGIN + 6, y + 9.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.setTextColor(203, 213, 225);
  doc.text("One-Sample Hypothesis Testing Report", MARGIN + 6, y + 16);

  const now = new Date();
  const formattedTimestamp = `${now.toLocaleDateString("en-CA")} ${now.toLocaleTimeString(
    [],
    { hour: "2-digit", minute: "2-digit", second: "2-digit" }
  )}`;
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated: ${formattedTimestamp}`, PAGE_W - MARGIN - 6, y + 9.5, {
    align: "right",
  });
  doc.text("Deterministic Python + SciPy Engine", PAGE_W - MARGIN - 6, y + 16, {
    align: "right",
  });

  y += 30;

  // =========================================================================
  // B. RESEARCH QUESTION AND INPUT PARAMETERS
  // =========================================================================
  drawSectionHeading("1. Research Question and Input Parameters", [37, 99, 235]); // Royal Blue

  drawKeyValueRow("Variable Name", info.variable_name, true);
  drawKeyValueRow("Variable Description", info.variable_description, false);
  drawKeyValueRow("Sample Size (n)", String(info.sample_size), true);
  drawKeyValueRow("Sample Mean (x-bar)", String(info.sample_mean), false);
  drawKeyValueRow(
    "Hypothesized Mean (mu_0)",
    String(info.hypothesized_mean),
    true
  );
  drawKeyValueRow(
    info.pop_std_known
      ? "Population SD (sigma) Known"
      : "Population SD Known",
    info.pop_std_known
      ? `Yes — Known population SD (sigma = ${info.std_dev})`
      : `No — Unknown population SD (sample s = ${info.std_dev})`,
    false
  );
  drawKeyValueRow(
    "Test Type & Direction",
    `${result.test_type} (${result.tail_label})`,
    true
  );
  drawKeyValueRow("Significance Level (alpha)", `${stats.alpha} (Fixed 95% confidence)`, false);

  y += 6;

  // =========================================================================
  // C. HYPOTHESES
  // =========================================================================
  drawSectionHeading("2. Hypotheses", [15, 118, 110]); // Deep Teal
  drawKeyValueRow(
    "Null Hypothesis",
    `${hyp.null_symbolic} — ${hyp.null_text}`,
    true
  );
  drawKeyValueRow(
    "Alternative Hypothesis",
    `${hyp.alternative_symbolic} — ${hyp.alternative_text}`,
    false
  );

  y += 6;

  // =========================================================================
  // D. VERIFIED PYTHON STATISTICAL RESULTS
  // =========================================================================
  drawSectionHeading(
    "3. Verified Python Statistical Results (Deterministic SciPy Output)",
    [15, 118, 110]
  );

  drawKeyValueRow("Standard Error", formatStatNumber(stats.standard_error), true);
  drawKeyValueRow(
    stats.statistic_label,
    formatStatNumber(stats.test_statistic),
    false
  );
  drawKeyValueRow(
    "Degrees of Freedom",
    stats.degrees_of_freedom !== null
      ? String(stats.degrees_of_freedom)
      : "N/A (Standard Normal Z)",
    true
  );
  drawKeyValueRow(
    "Selected p-value",
    formatPValue(stats.p_values.selected),
    false
  );
  drawKeyValueRow(
    "All Tail p-values",
    `Left: ${formatPValue(stats.p_values.left_tailed)}  |  Right: ${formatPValue(
      stats.p_values.right_tailed
    )}  |  Two-tailed: ${formatPValue(stats.p_values.two_tailed)}`,
    true
  );
  drawKeyValueRow(
    "Critical Values (alpha = 0.05)",
    `Left: ${formatStatNumber(
      stats.critical_values.alpha_0_05.left
    )}  |  Right: ${formatStatNumber(stats.critical_values.alpha_0_05.right)}`,
    false
  );
  drawKeyValueRow(
    "Critical Values (alpha = 0.025)",
    `Left: ${formatStatNumber(
      stats.critical_values.alpha_0_025.left
    )}  |  Right: ${formatStatNumber(stats.critical_values.alpha_0_025.right)}`,
    true
  );
  drawKeyValueRow(
    "Active Rejection Rule",
    stats.critical_values.active_rejection_rule,
    false
  );
  drawKeyValueRow("Technical Outcome", outcomes.technical_outcome, true);

  y += 6;

  // =========================================================================
  // E. STATISTICAL VISUALIZATION (Embedded High-Res Chart, Never Split)
  // =========================================================================
  if (result.chart_data) {
    const chartAspectH = Math.round(CONTENT_W * (560 / 1600)); // ~62mm
    ensureSpace(14 + chartAspectH + 4);
    drawSectionHeading("4. Statistical Distribution Visualization", [15, 118, 110]);
    const chartPng = renderChartDataToPng(
      result.chart_data,
      result.test_direction ?? "right-tailed",
      stats.statistic_symbol
    );
    if (chartPng) {
      doc.addImage(chartPng, "PNG", MARGIN, y, CONTENT_W, chartAspectH);
      y += chartAspectH + 6;
    }
  }

  // =========================================================================
  // F. RESEARCH CONCLUSIONS
  // =========================================================================
  drawSectionHeading("5. Research Conclusions", [67, 56, 202]); // Indigo

  // Technical Outcome box (Neutral Blue for both decisions)
  const techText = toPdfSafeText(`Python Technical Outcome: ${outcomes.technical_outcome}`);
  ensureSpace(14);
  doc.setFillColor(239, 246, 255); // soft neutral blue
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(MARGIN, y, CONTENT_W, 10, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text(techText, MARGIN + 4, y + 6.4);
  y += 13;

  // Practical Outcome box (Deterministic Python)
  const pracLines = doc.splitTextToSize(
    toPdfSafeText(outcomes.practical_outcome),
    CONTENT_W - 8
  ) as string[];
  const pracH = 9 + pracLines.length * 4.6;
  ensureSpace(pracH + 3);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(MARGIN, y, CONTENT_W, pracH, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(15, 118, 110);
  doc.text("Python Practical Outcome (Deterministic):", MARGIN + 4, y + 5.2);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(pracLines, MARGIN + 4, y + 10);
  y += pracH + 4;

  // Gemini Interpretation (AI-Generated Summary, clearly distinguished)
  ensureSpace(16);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(67, 56, 202); // Indigo #4338CA
  doc.text(
    "Gemini Interpretation (AI-Generated Summary Anchored to Python Output):",
    MARGIN,
    y + 4
  );
  y += 7;

  const interpBody = interpretation
    ? cleanMarkdownForPdf(interpretation)
    : "Gemini interpretation was unavailable at the time of export. Deterministic Python statistical results and outcomes above remain fully verified.";
  const interpParagraphs = interpBody
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);

  for (const para of interpParagraphs) {
    const lines = doc.splitTextToSize(para, CONTENT_W) as string[];
    const blockH = lines.length * 4.6 + 2;
    ensureSpace(blockH);
    doc.text(lines, MARGIN, y + 3);
    y += blockH;
  }

  y += 4;

  // =========================================================================
  // G. TEAM CREDITS
  // =========================================================================
  ensureSpace(16);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text("Designed & Developed by Group 4", PAGE_W / 2, y, {
    align: "center",
  });
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Yu Deng · Kuan-Yi Mao · Weisheng Ni · Shuxia Ren · Jiming Sun · Xing Wei · Zhenzhen Yin",
    PAGE_W / 2,
    y,
    { align: "center" }
  );

  // Add page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let pageIdx = 1; pageIdx <= totalPages; pageIdx++) {
    doc.setPage(pageIdx);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, PAGE_H - 13, PAGE_W - MARGIN, PAGE_H - 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "AGENT HYPO · One-Sample Hypothesis Testing Report",
      MARGIN,
      PAGE_H - 8.5
    );
    doc.text(`Page ${pageIdx} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 8.5, {
      align: "right",
    });
  }

  const datePart = now.toLocaleDateString("en-CA"); // YYYY-MM-DD
  doc.save(`AGENT_HYPO_Hypothesis_Test_Report_${datePart}.pdf`);
}
