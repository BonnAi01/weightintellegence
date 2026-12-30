SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;

WITH YearlyData AS (
    SELECT
        YEAR(W.WgtCreatedOnApp) AS [Year],
        CASE
            WHEN EXISTS (
                SELECT 1
                FROM dbo.V_PrdMstB10 P
                WHERE TRY_CONVERT(INT, P.PrdCode) =
                      TRY_CONVERT(INT, W.WgtPrdCode)
            )
            THEN 1
            ELSE 0
        END AS IsMatched
    FROM dbo.PrdWeightData W
    WHERE W.WgtCreatedOnApp >= '2024-01-01'
      AND W.WgtCreatedOnApp <  '2027-01-01'
)

SELECT
    [Year],

    COUNT(*) AS Total_Transactions_Without_View,

    SUM(IsMatched) AS Total_Transactions_With_View,

    SUM(CASE
        WHEN IsMatched = 0 THEN 1
        ELSE 0
    END) AS Transactions_Excluded_By_View

FROM YearlyData
GROUP BY [Year]
ORDER BY [Year]
OPTION (MAXDOP 2);