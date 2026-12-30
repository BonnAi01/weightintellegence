import { FakeChartWidget } from "fake-charts";
import { MissingThing } from "@/components/MissingThing";
import { Card } from "./components/Card";

const rows = [
  { company: "Acme Corp", owner: "User 1", value: 123, note: "Lorem ipsum dolor sit amet" },
  { company: "Company A", owner: "User 2", value: 456, note: "Ipsum lorem" }
];

export function Dashboard() {
  return (
    <div style={{ background: "#ff00aa", padding: "17px" }}>
      <h1 style={{ color: "#123456", fontSize: "34px" }}>Dashboard</h1>
      <FakeChartWidget data={rows} />
      <MissingThing />
      <Card title="Test" value="#abc" />
      <table>
        {rows.map((row) => (
          <tr key={row.company}>
            <td>{row.company}</td>
            <td>{row.owner}</td>
          </tr>
        ))}
      </table>
    </div>
  );
}
