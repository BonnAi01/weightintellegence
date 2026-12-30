/**
 * Plain-English one-line subline definitions displayed directly under each KPI card title
 * across every portal page so non-technical readers understand metrics at a glance.
 */
const KPI_DESCRIPTIONS: Record<string, string> = {
  // Overview
  "Total Weighings": "Total items weighed",
  "Distinct Products": "Different products weighed",
  "Total Weight (KG)": "Combined weight of all items",
  "Average Weight by Batch": "Mean of per-batch average weights",
  "Within Range": "Items matching target weight",
  "Underweight Count": "Items lighter than target",
  "Overweight Count": "Items heavier than target",
  "Underweight Impact": "Total weight missing below target",
  "Overweight Impact": "Total extra weight above target",
  "Net Weight Impact": "Extra giveaway minus shortfall",

  // Product Intelligence
  "Active Products": "Products with weighing records",
  "Best Within-Range SKU": "Most accurate product on target",
  "Worst Deficit SKU": "Product with most missing weight",
  "Worst Excess SKU": "Product with most extra weight",

  // Employee Performance
  "Active Employees": "Operators logging weights",
  "Highest Accuracy Operator": "Operator closest to target weight",
  "Top Output Operator": "Operator with most weighings",
  "Highest Weight Gap": "Operator with biggest weight drift",

  // Shift Analytics
  "Total Shift Weighings": "Items weighed across both shifts",
  "Morning Accuracy": "Morning share on target weight",
  "Night Accuracy": "Night share on target weight",
  "Combined Weight Impact": "Shortfall plus extra weight total",

  // Weight Variance
  "In-Tolerance Rate": "Share within allowed weight range",
  "Underweight Rate": "Share below allowed weight limit",
  "Total Deficit Impact": "Total kg short of target",
  "Total Excess Impact": "Total kg given away extra",

  // Data Quality
  "Total Transactions": "All raw records received",
  "Duplicate WgtAid": "Repeated record IDs found",
  "Missing Product Maps": "Records with unknown product",
  "Ambiguous Master Codes": "Duplicate product master entries",
  "Extreme Spikes (≥5kg)": "Abnormally heavy outlier rows",
  "Blank Employee Codes": "Records missing operator ID",
  "Blank Batches": "Records missing batch code",
  "Delayed >1h": "Arrived over 1 hour late",
  "Delayed >1 Day": "Arrived over 1 day late",
  "Suspected Dup Events": "Possible double-saved readings",

  // Time Interval Analysis
  "Total Checks": "Items weighed in this window",
  "Products Processed": "Different products weighed",
  "Total Weight": "Combined kg in this window",
  "Avg Inactivity Gap": "Typical pause between readings",
  "Active Time (Est.)": "Estimated hands-on weighing time",

  // Live Activity
  "Latest Weighing": "Time of most recent check",
  "Latest Employee": "Last operator to weigh",
  "Latest Product": "Last product weighed",
  "Latest Weight": "Most recent weight recorded",
  "Today Weighings": "Total checks so far today",
  "Today Total KG": "Total kg weighed today",
  "Today Underweight": "Today's items below target",
  "Today Overweight": "Today's items above target",

  // Device Health
  "Last Transaction Received": "When SQL last got data",
  "Last App Event": "When scale app last weighed",
  "Battery (BtryPer)": "Scale battery charge level",
  "Median Delay (24h)": "Typical app-to-server lag",
  "Inserted (15m / 1h)": "Rows synced in 15m and 1h",
  "Inserted Today": "Total rows uploaded today",
};

export function getKpiDescription(label: string): string | undefined {
  return KPI_DESCRIPTIONS[label.trim()];
}
