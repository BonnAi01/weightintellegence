# ER Diagram --- SQL Server Product and Weight Data

## Scope

This diagram documents the two verified primary tables and the filtered
product master view.

**Important:** The line between the tables is a logical association by
product code, not a declared foreign key. Earlier metadata inspection
did not return a declared FK between these two tables.

``` mermaid
erDiagram
    PRD_MST_B10 {
        int Id "Identity; observed master identifier"
        varchar PrdType "F for normal reporting"
        smallint PrdCode "Not unique in observed data"
        varchar PrdName
        varchar PrdAsgnCode
        varchar LocInfo
        decimal ThWeight
        int PrdWgtCount
        decimal Prd1KgGEq
        char PrdActive
    }

    PRD_WEIGHT_DATA {
        int WgtAid PK "Identity; clustered primary key"
        nvarchar WgtEmpCode
        nvarchar WgtPrdCode
        nvarchar WgtPrdBatch
        decimal WgtPrdWeight
        datetime WgtCreatedOnApp
        datetime WgtCreatedOn
        varchar WgtPrdType
        int BtryPer
    }

    PRD_MST_B10 ||..o{ PRD_WEIGHT_DATA : "logical product-code association"
```

## Filtered view

``` sql
CREATE VIEW dbo.v_prdmstB10 AS
SELECT *
FROM dbo.PrdMstB10
WHERE PrdType = 'F'
  AND PrdActive = 'Y';
```

## Reporting join

``` sql
SELECT
    w.WgtAid,
    w.WgtPrdCode,
    w.WgtPrdWeight,
    p.Id AS MasterId,
    p.PrdName,
    p.ThWeight
FROM dbo.PrdWeightData AS w
LEFT JOIN dbo.v_prdmstB10 AS p
    ON LTRIM(RTRIM(w.WgtPrdCode))
       = CONVERT(varchar(6), p.PrdCode)
WHERE w.WgtPrdType = 'F';
```

## Relationship cautions

1.  `PrdCode` is not unique in the observed base master table.
2.  Test uniqueness in `v_prdmstB10` before relying on one master row
    per product code.
3.  A `LEFT JOIN` preserves weight transactions even when no current
    active F-category product matches.
4.  A `NULL` master result means no match in the current view; it does
    not prove the product was absent when the transaction was created.
5.  The view applies `PrdType = 'F'` and `PrdActive = 'Y'`. The weight
    table is separately filtered to `WgtPrdType = 'F'`.
