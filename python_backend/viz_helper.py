"""
viz_helper.py
Separate Python/SciPy visualization data generator for AGENT HYPO.
Computes exact sampling distribution curve points, critical boundaries,
rejection region polygons, and off-scale metadata using scipy.stats,
without modifying hyp_test_tool3_agent_v2.py.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional
import scipy.stats as stat


def build_distribution_chart_data(raw_result: Dict[str, Any]) -> Dict[str, Any]:
    """
    Generate exact curve & rejection-region coordinates from a verified
    hyp_test_tool3_agent_v2.run_hypothesis_test() result dictionary.
    """
    is_z: bool = bool(raw_result["population_sd_known"])
    df: Optional[int] = raw_result["degrees_of_freedom"]
    test_type: str = raw_result["test_type"]  # 'left', 'right', or 'two'
    test_stat: float = float(raw_result["test_statistic"])
    crit = raw_result["critical_values"]

    distribution = stat.norm if is_z else stat.t(df)
    dist_name = (
        "Standard Normal Distribution (Z)"
        if is_z
        else f"Student's t-Distribution (df = {df})"
    )

    if test_type == "right":
        crit_values = [float(crit["right_0.05"])]
        crit_labels = [f"crit = {crit['right_0.05']:.4f}"]
    elif test_type == "left":
        crit_values = [float(crit["left_0.05"])]
        crit_labels = [f"crit = {crit['left_0.05']:.4f}"]
    else:
        crit_values = [float(crit["left_0.025"]), float(crit["right_0.025"])]
        crit_labels = [
            f"{crit['left_0.025']:.4f}",
            f"+{crit['right_0.025']:.4f}",
        ]

    # Keep central curve readable even for extreme test statistics.
    max_crit_abs = max(abs(c) for c in crit_values)
    normal_limit = max(4.2, max_crit_abs + 1.8)
    off_scale_threshold = 6.5

    if abs(test_stat) <= off_scale_threshold:
        x_bound = max(normal_limit, abs(test_stat) + 0.9)
        is_off_scale = False
        off_scale_side: Optional[str] = None
    else:
        x_bound = normal_limit
        is_off_scale = True
        off_scale_side = "right" if test_stat > 0 else "left"

    x_min = -x_bound
    x_max = x_bound

    # Generate 181 exact PDF coordinates across [x_min, x_max]
    n_points = 180
    curve_points: List[Dict[str, float]] = []
    max_pdf = 0.0
    for i in range(n_points + 1):
        x = x_min + (i / n_points) * (x_max - x_min)
        y = float(distribution.pdf(x))
        if y > max_pdf:
            max_pdf = y
        curve_points.append({"x": round(x, 6), "y": round(y, 6)})

    # Helper to sample a rejection region [a, b] using SciPy PDF
    def sample_region(a: float, b: float, steps: int = 40) -> List[Dict[str, float]]:
        pts: List[Dict[str, float]] = []
        for j in range(steps + 1):
            x = a + (j / steps) * (b - a)
            y = float(distribution.pdf(x))
            pts.append({"x": round(x, 6), "y": round(y, 6)})
        return pts

    rejection_regions: List[List[Dict[str, float]]] = []
    if test_type == "right":
        c_r = crit_values[0]
        if c_r < x_max:
            rejection_regions.append(sample_region(c_r, x_max))
    elif test_type == "left":
        c_l = crit_values[0]
        if c_l > x_min:
            rejection_regions.append(sample_region(x_min, c_l))
    else:
        c_l, c_r = crit_values[0], crit_values[1]
        if c_l > x_min:
            rejection_regions.append(sample_region(x_min, c_l))
        if c_r < x_max:
            rejection_regions.append(sample_region(c_r, x_max))

    stat_pdf = None if is_off_scale else round(float(distribution.pdf(test_stat)), 6)

    return {
        "distribution_name": dist_name,
        "is_z": is_z,
        "degrees_of_freedom": df,
        "test_type": test_type,
        "alpha": float(raw_result["alpha"]),
        "x_min": round(x_min, 6),
        "x_max": round(x_max, 6),
        "max_pdf": round(max_pdf, 6),
        "test_statistic": float(test_stat),
        "stat_pdf": stat_pdf,
        "is_off_scale": is_off_scale,
        "off_scale_side": off_scale_side,
        "critical_values": [round(c, 6) for c in crit_values],
        "critical_labels": crit_labels,
        "curve_points": curve_points,
        "rejection_regions": rejection_regions,
    }
