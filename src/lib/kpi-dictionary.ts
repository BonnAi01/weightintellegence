export interface KpiDefinition {
  id: string;
  name: string;
  meaning: string;
  sqlFormula: string;
  unit: string;
  level: "Transaction" | "Overall" | "Product" | "Employee" | "Shift" | "Variance";
  validation: string;
}

export const KPI_DICTIONARY: KpiDefinition[] = [
  {
    id: "total_weighings",
    name: "Total Weighings",
    meaning: "Unique weight readings recorded in the filtered scope (WgtPrdType='F', 2026+).",
    sqlFormula: "COUNT(DISTINCT w.WgtAid)",
    unit: "count",
    level: "Overall",
    validation: "Matches raw COUNT(*) on PrdWeightData because WgtAid is PK and V_PrdMstB10.PrdCode is unique.",
  },
  {
    id: "distinct_products",
    name: "Distinct Products",
    meaning: "Distinct active F-category product codes weighed in the filtered scope.",
    sqlFormula: "COUNT(DISTINCT CASE WHEN v.PrdCode IS NOT NULL THEN TRIM(w.WgtPrdCode) END)",
    unit: "count",
    level: "Overall",
    validation: "Unmatched product codes are tracked separately in Data Quality.",
  },
  {
    id: "total_weight_kg",
    name: "Total Weight (KG)",
    meaning: "Sum of actual measured product weights for valid readings.",
    sqlFormula: "SUM(w.WgtPrdWeight)",
    unit: "kg",
    level: "Overall",
    validation: "Compare clean (excl. extreme >=5 kg spikes) vs raw totals when spikes exist.",
  },
  {
    id: "average_weight_kg",
    name: "Average Weight (KG)",
    meaning: "Mean recorded weight across valid transactions.",
    sqlFormula: "SUM(w.WgtPrdWeight) / COUNT(DISTINCT w.WgtAid)",
    unit: "kg",
    level: "Overall",
    validation: "Do not compare against averaged target weights of mixed products.",
  },
  {
    id: "variation_pct",
    name: "Variation %",
    meaning: "Relative difference between actual reading and its own product's ThWeight.",
    sqlFormula: "((w.WgtPrdWeight - v.ThWeight) / v.ThWeight) * 100",
    unit: "%",
    level: "Transaction",
    validation: "Always computed row-by-row against each product's own V_PrdMstB10.ThWeight.",
  },
  {
    id: "underweight_count",
    name: "Underweight Count",
    meaning: "Readings strictly below Target × (1 − Tolerance).",
    sqlFormula: "SUM(CASE WHEN Actual < Target * (1 - tol) THEN 1 ELSE 0 END)",
    unit: "count",
    level: "Variance",
    validation: "Default tolerance is ±2.0%, configurable in Settings.",
  },
  {
    id: "within_range_count",
    name: "Within Range Count",
    meaning: "Readings inside [Target × (1 − Tolerance), Target × (1 + Tolerance)].",
    sqlFormula: "SUM(CASE WHEN Actual BETWEEN Target * (1 - tol) AND Target * (1 + tol) THEN 1 ELSE 0 END)",
    unit: "count",
    level: "Variance",
    validation: "Underweight + Within Range + Overweight = Valid Mapped Weighings.",
  },
  {
    id: "overweight_count",
    name: "Overweight Count",
    meaning: "Readings strictly above Target × (1 + Tolerance).",
    sqlFormula: "SUM(CASE WHEN Actual > Target * (1 + tol) THEN 1 ELSE 0 END)",
    unit: "count",
    level: "Variance",
    validation: "Recalculates immediately whenever tolerance changes in Settings.",
  },
  {
    id: "underweight_impact_kg",
    name: "Underweight Impact (Deficit KG)",
    meaning: "Total KG shortfall below target across underweight readings only.",
    sqlFormula: "SUM(CASE WHEN Actual < Target * (1 - tol) THEN Target - Actual ELSE 0 END)",
    unit: "kg",
    level: "Variance",
    validation: "Kept separate from Underweight Actual KG (SUM of actual weights of underweight items).",
  },
  {
    id: "overweight_impact_kg",
    name: "Overweight Impact (Excess KG)",
    meaning: "Total KG above target across overweight readings only.",
    sqlFormula: "SUM(CASE WHEN Actual > Target * (1 + tol) THEN Actual - Target ELSE 0 END)",
    unit: "kg",
    level: "Variance",
    validation: "Kept separate from Overweight Actual KG (SUM of actual weights of overweight items).",
  },
];
