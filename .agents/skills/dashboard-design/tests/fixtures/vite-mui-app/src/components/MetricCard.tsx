import { Card, CardContent, Typography } from "@mui/material";

interface MetricCardProps {
  label: string;
  value: string;
  delta?: number;
}

export function MetricCard({ label, value, delta }: MetricCardProps) {
  return (
    <Card variant="outlined">
      <CardContent>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h5">{value}</Typography>
        {delta !== undefined && <Typography variant="caption">{delta}%</Typography>}
      </CardContent>
    </Card>
  );
}
