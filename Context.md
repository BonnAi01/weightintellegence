# SQL Server Database Context

## 1. Purpose and scope

This document records the database structure and business rules
established from the SQL Server screenshots and read-only metadata
investigations supplied by the user.

**Primary analytical tables** - `dbo.PrdMstB10` --- product master
table. - `dbo.PrdWeightData` --- product weight transaction/measurement
table. - `dbo.v_prdmstB10` --- filtered view over the product master.

**Important scope limitation:** The table inventory below contains every
table name visible in the supplied Object Explorer screenshot. It is not
yet certified as a complete database inventory. Only the two primary
tables have verified column-level schemas in the available evidence.
Other tables require metadata inspection before their columns or
relationships can be documented.

## 2. Database and environment

-   SQL Server connection shown in screenshots: `202.140.139.53,4879`
-   SQL Server version shown: SQL Server 16.0.1000.6 (SQL Server 2022
    generation)
-   SSMS database dropdown shown: `IonQtyApp`
-   A screenshot of Object Explorer showed `master` expanded under
    System Databases. Confirm the active database before running
    schema-discovery scripts.

Always verify the active database:

``` sql
SELECT
    DB_NAME() AS CurrentDatabase,
    @@SERVERNAME AS ServerName,
    @@VERSION AS SqlServerVersion;
```

## 3. Table inventory visible in Object Explorer

The following names were visible in the supplied table-list screenshot.
Schema shown was `dbo`.

    \# Schema   Table name                Column-level schema verified?
  ---- -------- ------------------------- -------------------------------
     1 dbo      `LabPMaster`              No
     2 dbo      `LabProcessDetail`        No
     3 dbo      `LabProcessStd`           No
     4 dbo      `LabProcessStdN`          No
     5 dbo      `LabProcessStdT`          No
     6 dbo      `LoginInfo`               No
     7 dbo      `NotificationMst`         No
     8 dbo      `ParameterMst`            No
     9 dbo      `PrdMstB10`               Yes
    10 dbo      `PrdMstB10 150925`        No
    11 dbo      `PrdMstB10_141024`        No
    12 dbo      `PrdMstB10_BKDEC2026`     No
    13 dbo      `PrdMstB10_bkNov2026`     No
    14 dbo      `PrdMstB10_old`           No
    15 dbo      `PrdMstSSF`               No
    16 dbo      `PrdWeightData`           Yes
    17 dbo      `PrdWeightData15092021`   No
    18 dbo      `PrdWeightDataTest`       No
    19 dbo      `QltyInspParams`          No
    20 dbo      `Sheet1`                  No
    21 dbo      `STD_SCADA`               No
    22 dbo      `StoreVisitDtl`           No
    23 dbo      `StoreVisitInfo`          No
    24 dbo      `StoreVisitMst`           No
    25 dbo      `tbl_TokenManager`        No
    26 dbo      `Temp_PrdMstB10`          No

Names are transcribed from the visible screenshot. Verify exact spelling
and completeness using the catalog query in section 11.

## 4. Verified schema: dbo.PrdMstB10

Purpose inferred from its columns and observed data: product
master/configuration records.

  ----------------------------------------------------------------------------------------
  Column          SQL Server type         Nullable         Identity Notes
  --------------- --------------- ---------------- ---------------- ----------------------
  `PrdType`       varchar(1)                    No               No Internal product
                                                                    category; business
                                                                    analysis uses `F`

  `PrdCode`       smallint                      No               No Product code; not
                                                                    unique in observed
                                                                    data

  `PrdName`       varchar(75)                  Yes               No Product name

  `PrdAsgnCode`   varchar(15)                  Yes               No Assignment code

  `LocInfo`       varchar(4)                   Yes               No Location, examples
                                                                    include `BN01`

  `ThWeight`      decimal(18,3)                Yes               No Standard/theoretical
                                                                    weight

  `Id`            int                           No        Yes (1,1) Identity column;
                                                                    observed as master
                                                                    identifier

  `PrdWgtCount`   int                          Yes               No Configured weight
                                                                    count

  `Prd1KgGEq`     decimal(18,3)                Yes               No Product-related
                                                                    kilogram equivalent
                                                                    field; business
                                                                    definition needs
                                                                    confirmation

  `PrdActive`     char(1)                      Yes               No Active flag; observed
                                                                    value `Y`
  ----------------------------------------------------------------------------------------

### Important observations

-   `PrdCode` is not unique in the observed data.
-   The same product code and product name can have multiple master rows
    with different `PrdType` values.
-   Examples observed:
    -   Product `16955`: master IDs `16` (`M`) and `120` (`F`).
    -   Product `17915`: master IDs `30` (`M`) and `134` (`F`).
    -   Product `17941`: master IDs `99` and `203`, both observed as
        `F`.
-   Do not use `PrdCode` alone as a unique master key.
-   `Id` is an identity column, but the screenshots do not establish
    that it is declared as a primary key.

## 5. Verified schema: dbo.PrdWeightData

Purpose inferred from its columns and sample rows: individual product
weight records/transactions.

  ------------------------------------------------------------------------------------------
  Column              SQL Server type         Nullable         Identity Key/index evidence
  ------------------- --------------- ---------------- ---------------- --------------------
  `WgtAid`            int                           No        Yes (1,1) Clustered primary
                                                                        key
                                                                        `PK_PrdWeightData`

  `WgtEmpCode`        nvarchar(6)                  Yes               No Employee code

  `WgtPrdCode`        nvarchar(6)                  Yes               No Product code
                                                                        recorded on weight
                                                                        row

  `WgtPrdBatch`       nvarchar(30)                 Yes               No Batch/production
                                                                        reference

  `WgtPrdWeight`      decimal(10,3)                Yes               No Actual recorded
                                                                        weight

  `WgtCreatedOnApp`   datetime                     Yes               No Application
                                                                        timestamp

  `WgtCreatedOn`      datetime                     Yes               No Database timestamp

  `WgtPrdType`        varchar(5)                   Yes               No Internal product
                                                                        category; use `F`
                                                                        for business
                                                                        analysis

  `BtryPer`           int                          Yes               No Meaning requires
                                                                        business
                                                                        confirmation
  ------------------------------------------------------------------------------------------

### Important observations

-   `WgtAid` is an identity column and the clustered primary key.
-   `WgtPrdCode` is stored as `nvarchar(6)`, while `PrdCode` is
    `smallint`. Join expressions may require conversion.
-   `WgtCreatedOnApp` and `WgtCreatedOn` are distinct timestamps and
    should not be treated as interchangeable.
-   Sample transaction IDs in screenshots include values around
    `9,247,xxx` and `6,228,xxx`.
-   Sample weights include values such as `0.124`, `0.715`, and `0.229`.
    Units and business interpretation should be confirmed.

## 6. View: dbo.v_prdmstB10

The view definition was retrieved using `OBJECT_DEFINITION`:

``` sql
CREATE VIEW V_PrdMstB10 AS
SELECT *
FROM PrdMstB10
WHERE PrdType = 'F'
  AND PrdActive = 'Y';
```

The view returns only: - `PrdType = 'F'` - `PrdActive = 'Y'`

This is the preferred product master source for the user's normal
business reporting, unless a task explicitly requires investigating
excluded categories or inactive records.

The view is a SQL Server **view**, not a table-valued function, based on
the returned `CREATE VIEW` definition.

## 7. Business rules established by the user

1.  Normal business analysis must use only `F` category records.
2.  `M` is an internal category and is excluded from normal reporting.
3.  The active product master view filters `PrdType = 'F'` and
    `PrdActive = 'Y'`.
4.  Weight transactions should not be deleted or excluded just because
    no active F-category product master match is found.
5.  Unmatched weight rows should be retained and reported as
    unmatched/missing from the current view.
6.  Do not assume that identical product codes/names imply identical
    master records.
7.  Do not assume `PrdCode` is unique.
8.  Do not claim a database-enforced foreign key unless metadata
    confirms one.

## 8. Logical relationship and ER diagram

The observed logical association is:

-   `PrdWeightData.WgtPrdCode`
-   to `v_prdmstB10.PrdCode`

The user's analysis filters weight rows to `WgtPrdType = 'F'` and joins
to the active F-category view.

**No declared foreign key between `PrdWeightData` and `PrdMstB10` was
returned by the earlier constraint inspection.** The diagram therefore
shows a logical relationship, not a database-enforced FK. Because
`PrdCode` is not unique in the base table, a join to the base table on
`PrdCode` alone can multiply weight rows. The filtered view also needs
uniqueness testing before it is assumed to be one-to-one.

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

    PRD_MST_B10 ||..o{ PRD_WEIGHT_DATA : "logical code association; not an FK"
```

### View definition represented in the diagram

``` text
v_prdmstB10
    = PrdMstB10
      WHERE PrdType = 'F'
        AND PrdActive = 'Y'
```

The logical join used in the user's reporting is:

``` sql
LEFT JOIN dbo.v_prdmstB10 AS p
    ON LTRIM(RTRIM(w.WgtPrdCode))
       = CONVERT(varchar(6), p.PrdCode)
```

Do not add a `PrdType` equality to this join without first verifying the
actual business semantics and values. The view itself already restricts
the master side to `F`; the user's transaction-side rule is
`w.WgtPrdType = 'F'`.

## 9. Data-quality investigation findings

The user ran a `LEFT JOIN` from `PrdWeightData` to `v_prdmstB10` and
found rows where master columns such as `MasterId` and `PrdName` were
`NULL`.

This means the weight transaction did not find a corresponding row in
the **current filtered view**. It does not, by itself, prove that the
product was absent from the master when the transaction was created.

### Unmatched records by year

Results supplied by the user:

  ---------------------------------------------------------------------------------
          Year    Unmatched     Distinct First database Last database       Average
                     weight    unmatched timestamp      timestamp          recorded
                    records      product                                     weight
                                   codes                               
  ------------ ------------ ------------ -------------- -------------- ------------
          2018       30,155           69 2018-07-10     2018-12-30         3.607054
                                         19:15:25.583   03:54:50.253   

          2019      211,616          104 2019-01-02     2019-12-31         0.303602
                                         02:19:14.880   18:01:35.990   

          2020      182,040           92 2020-01-02     2020-12-31         0.312022
                                         21:46:34.267   18:59:15.640   

          2021      327,954          132 2021-01-01     2021-12-31         0.306562
                                         10:17:18.063   16:25:35.640   

          2022      455,602          145 2022-01-01     2022-12-31         0.325751
                                         11:47:01.973   23:26:12.157   

          2023      446,040          111 2023-01-01     2023-12-31         0.491967
                                         00:26:06.603   18:09:11.813   

          2024      463,866          112 2024-01-01     2024-12-31         0.371082
                                         00:16:19.310   22:11:34.433   

          2025      425,893           95 2025-01-01     2025-09-02         0.340664
                                         01:33:20.153   19:12:18.380   
  ---------------------------------------------------------------------------------

**Interpretation cautions** - The 2025 data ends on 2 September 2025 in
the supplied result; it is a partial year. - The 2018 average weight is
3.607054, much higher than later years. Investigate outliers, units, and
source data before interpreting this as a real production shift. - These
counts are rows unmatched against the current view, not proof of
historical master deletion. - The monthly results showed unmatched
records as early as July 2018 and continuing through September 2025. -
The supplied screenshots show January 2022 with 75,654 unmatched rows,
the largest visible monthly count in the displayed results.

### Example missing product codes

The user investigated product codes `8939` and `10640` in the base table
`PrdMstB10`. The query returned no rows for either code, so they were
also absent from the current filtered view. Their weight transactions
nevertheless existed in `PrdWeightData`.

## 10. Safe query patterns

### A. Normal F-category weight report with product details

``` sql
SELECT
    w.WgtAid,
    w.WgtPrdCode,
    w.WgtPrdWeight,
    w.WgtPrdBatch,
    w.WgtCreatedOn,
    p.Id AS MasterId,
    p.PrdName,
    p.ThWeight,
    p.PrdWgtCount,
    p.Prd1KgGEq
FROM dbo.PrdWeightData AS w
LEFT JOIN dbo.v_prdmstB10 AS p
    ON LTRIM(RTRIM(w.WgtPrdCode))
       = CONVERT(varchar(6), p.PrdCode)
WHERE w.WgtPrdType = 'F';
```

### B. Find unmatched F-category weight rows

``` sql
SELECT
    w.WgtAid,
    w.WgtPrdCode,
    w.WgtPrdWeight,
    w.WgtPrdBatch,
    w.WgtCreatedOnApp,
    w.WgtCreatedOn,
    w.WgtEmpCode
FROM dbo.PrdWeightData AS w
WHERE w.WgtPrdType = 'F'
  AND NOT EXISTS
  (
      SELECT 1
      FROM dbo.v_prdmstB10 AS p
      WHERE LTRIM(RTRIM(w.WgtPrdCode))
          = CONVERT(varchar(6), p.PrdCode)
  )
ORDER BY w.WgtCreatedOn DESC, w.WgtAid DESC;
```

### C. Product master duplicate check within the reporting view

``` sql
SELECT
    PrdCode,
    COUNT(*) AS MasterRows,
    COUNT(DISTINCT Id) AS DistinctMasterIds
FROM dbo.v_prdmstB10
GROUP BY PrdCode
HAVING COUNT(*) > 1
ORDER BY MasterRows DESC, PrdCode;
```

### D. Confirm whether the filtered view is unique by product code

``` sql
SELECT
    COUNT(*) AS TotalViewRows,
    COUNT(DISTINCT PrdCode) AS DistinctProductCodes
FROM dbo.v_prdmstB10;
```

If these counts differ, joining only on product code can multiply weight
transactions. Investigate the multiple master rows before selecting a
master record.

## 11. Read-only schema discovery queries

Use these to complete the database documentation. Run them in the
intended application database, not accidentally in `master`.

### A. Complete user-table inventory

``` sql
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    t.create_date AS CreatedDate,
    t.modify_date AS ModifiedDate
FROM sys.tables AS t
JOIN sys.schemas AS s
    ON t.schema_id = s.schema_id
ORDER BY s.name, t.name;
```

### B. Columns and data types for all user tables

``` sql
SELECT
    s.name AS SchemaName,
    t.name AS TableName,
    c.column_id AS ColumnPosition,
    c.name AS ColumnName,
    TYPE_NAME(c.user_type_id) AS DataType,
    c.max_length AS MaxLengthBytes,
    c.precision AS NumericPrecision,
    c.scale AS NumericScale,
    c.is_nullable AS IsNullable,
    c.is_identity AS IsIdentity
FROM sys.tables AS t
JOIN sys.schemas AS s
    ON t.schema_id = s.schema_id
JOIN sys.columns AS c
    ON t.object_id = c.object_id
ORDER BY s.name, t.name, c.column_id;
```

### C. Declared foreign keys

``` sql
SELECT
    fk.name AS ForeignKeyName,
    ps.name AS ParentSchema,
    pt.name AS ParentTable,
    pc.name AS ParentColumn,
    rs.name AS ReferencedSchema,
    rt.name AS ReferencedTable,
    rc.name AS ReferencedColumn
FROM sys.foreign_keys AS fk
JOIN sys.foreign_key_columns AS fkc
    ON fk.object_id = fkc.constraint_object_id
JOIN sys.tables AS pt
    ON fkc.parent_object_id = pt.object_id
JOIN sys.schemas AS ps
    ON pt.schema_id = ps.schema_id
JOIN sys.columns AS pc
    ON pc.object_id = pt.object_id
   AND pc.column_id = fkc.parent_column_id
JOIN sys.tables AS rt
    ON fkc.referenced_object_id = rt.object_id
JOIN sys.schemas AS rs
    ON rt.schema_id = rs.schema_id
JOIN sys.columns AS rc
    ON rc.object_id = rt.object_id
   AND rc.column_id = fkc.referenced_column_id
ORDER BY ParentTable, ForeignKeyName;
```

### D. Views and their definitions

``` sql
SELECT
    s.name AS SchemaName,
    v.name AS ViewName,
    OBJECT_DEFINITION(v.object_id) AS ViewDefinition
FROM sys.views AS v
JOIN sys.schemas AS s
    ON v.schema_id = s.schema_id
ORDER BY s.name, v.name;
```

### E. Indexes and primary keys

``` sql
SELECT
    t.name AS TableName,
    c.name AS ColumnName,
    i.name AS IndexName,
    i.type_desc AS IndexType,
    i.is_primary_key AS IsPrimaryKey,
    i.is_unique AS IsUnique,
    i.is_disabled AS IsDisabled
FROM sys.tables AS t
JOIN sys.indexes AS i
    ON t.object_id = i.object_id
JOIN sys.index_columns AS ic
    ON i.object_id = ic.object_id
   AND i.index_id = ic.index_id
JOIN sys.columns AS c
    ON ic.object_id = c.object_id
   AND ic.column_id = c.column_id
WHERE i.index_id > 0
ORDER BY t.name, i.name, ic.key_ordinal, ic.index_column_id;
```

## 12. Documentation status

  -----------------------------------------------------------------------
  Area                                Status
  ----------------------------------- -----------------------------------
  Visible table inventory             Partially documented from
                                      screenshot

  `PrdMstB10` columns                 Verified from metadata screenshot

  `PrdWeightData` columns             Verified from metadata screenshot

  `v_prdmstB10` definition            Verified from `OBJECT_DEFINITION`
                                      output

  `PrdWeightData.WgtAid` primary key  Verified

  Foreign key between primary tables  None returned in inspected
                                      constraint results

  Logical product-code association    Observed; uniqueness still needs
                                      validation

  F-category business rule            Confirmed by user

  Active-product filter               Confirmed by view definition

  Other table schemas                 Not yet inspected

  Other table relationships           Not yet inspected
  -----------------------------------------------------------------------

## 13. Instructions for future database analysis

-   Use only read-only `SELECT` and metadata queries unless the user
    explicitly authorizes another operation.
-   Do not run `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE`,
    `ALTER`, `DROP`, or `CREATE` statements.
-   Use `dbo.v_prdmstB10` for normal active F-category product
    reporting.
-   Filter `dbo.PrdWeightData` with `WgtPrdType = 'F'` for normal
    business analysis.
-   Preserve unmatched transactions using `LEFT JOIN` or `NOT EXISTS`.
-   Do not assume `PrdCode` is unique.
-   Avoid joining the base master table on product code alone when
    multiple master rows may exist.
-   Clearly label current-view unmatched records; do not claim
    historical deletion without historical evidence.
-   Use `WgtCreatedOn` for database recording time and `WgtCreatedOnApp`
    for application recording time, and show both when investigating
    timestamp discrepancies.
-   Validate row counts before and after joins to detect join
    multiplication.
-   Treat undocumented columns and tables as unknown until catalog
    metadata or business owners confirm their meaning.

------------------------------------------------------------------------

End of database context.
