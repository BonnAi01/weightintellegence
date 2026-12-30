import { NextResponse } from "next/server";
import { getPool, sanitizeDbError } from "@/lib/db";
import { getProductMasterCached } from "@/lib/queries/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [master, pool] = await Promise.all([getProductMasterCached(), getPool()]);
    // Recent 30-day active employees for fast dropdown hydration (PK seek near tail)
    const empRes = await pool.request().query<{ EmpCode: string; Checks: number }>(`
      SELECT
        ISNULL(LTRIM(RTRIM(WgtEmpCode)), '') AS EmpCode,
        COUNT(*) AS Checks
      FROM dbo.PrdWeightData
      WHERE WgtAid >= 8800000
        AND WgtPrdType = 'F'
        AND WgtCreatedOnApp >= '20260101'
      GROUP BY ISNULL(LTRIM(RTRIM(WgtEmpCode)), '')
      ORDER BY Checks DESC;
    `);

    const serverTimeRes = await pool.request().query<{ ServerTime: string }>(
      `SELECT CONVERT(varchar(23), GETDATE(), 126) AS ServerTime;`
    );

    return NextResponse.json(
      {
        serverTime: serverTimeRes.recordset[0].ServerTime,
        employees: empRes.recordset.map((e) => ({ empCode: e.EmpCode, recentChecks: e.Checks })),
        products: master.items.map((p) => ({
          prdCode: String(p.prdCode),
          prdName: p.prdName,
          thWeight: p.thWeight,
          locInfo: p.locInfo,
          duplicateCount: p.duplicateCount,
        })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const { message, code } = sanitizeDbError(err);
    return NextResponse.json({ error: message, code }, { status: 500 });
  }
}
