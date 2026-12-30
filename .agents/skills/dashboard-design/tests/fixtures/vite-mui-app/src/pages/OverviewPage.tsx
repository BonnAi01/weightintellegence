import { Card, CardContent, Typography } from "@mui/material";
import { MetricCard } from "../components/MetricCard";

export function OverviewPage() {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Overview</Typography>
        <MetricCard label="MRR" value="$124,230" delta={18.4} />
      </CardContent>
    </Card>
  );
}
