import { Card, CardContent, Typography } from "@mui/material";

export function BillingPage() {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Billing</Typography>
        <Typography variant="body2" color="text.secondary">
          Invoices and payment methods.
        </Typography>
      </CardContent>
    </Card>
  );
}
