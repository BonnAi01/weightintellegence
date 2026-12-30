import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { BillingPage } from "./pages/BillingPage";
import { OverviewPage } from "./pages/OverviewPage";

const theme = createTheme({
  palette: { mode: "light", primary: { main: "#5458c7" } },
  shape: { borderRadius: 8 },
});

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/billing" element={<BillingPage />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
