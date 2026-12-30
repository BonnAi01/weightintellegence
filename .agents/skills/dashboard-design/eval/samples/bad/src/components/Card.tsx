export function Card({ title, value }: { title: string; value: string }) {
  return (
    <div style={{ border: "1px solid #cccccc", borderRadius: "18px", boxShadow: "0 10px 40px #00000033" }}>
      <div style={{ color: "#333333" }}>{title}</div>
      <div style={{ color: value }}>{value}</div>
    </div>
  );
}
