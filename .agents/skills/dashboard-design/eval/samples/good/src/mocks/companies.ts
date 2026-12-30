export interface Company {
  id: string;
  name: string;
  domain: string;
  segment: "Enterprise" | "Mid-market" | "SMB";
  owner: string;
  pipelineValue: number;
  probability: number;
  lastActivityAt: string;
}

export const companies: Company[] = [
  { id: "cmp_001", name: "Northwind Cloud", domain: "northwindcloud.com", segment: "Enterprise", owner: "Dana Whitfield", pipelineValue: 412000, probability: 72, lastActivityAt: "2026-09-17T09:30:00Z" },
  { id: "cmp_002", name: "Meridian Labs", domain: "meridianlabs.com", segment: "Enterprise", owner: "Dana Whitfield", pipelineValue: 288500, probability: 85, lastActivityAt: "2026-09-19T08:05:00Z" },
  { id: "cmp_003", name: "Kestrel Logistics", domain: "kestrellogistics.com", segment: "Enterprise", owner: "Jordan Li", pipelineValue: 531700, probability: 63, lastActivityAt: "2026-09-16T14:40:00Z" },
  { id: "cmp_004", name: "Lantern Retail", domain: "lanternretail.com", segment: "Mid-market", owner: "Dana Whitfield", pipelineValue: 118750, probability: 67, lastActivityAt: "2026-09-19T07:20:00Z" },
  { id: "cmp_005", name: "Vertice Analytics", domain: "verticeanalytics.com", segment: "Mid-market", owner: "Jordan Li", pipelineValue: 96400, probability: 41, lastActivityAt: "2026-09-14T11:10:00Z" },
  { id: "cmp_006", name: "Pinewood Health", domain: "pinewoodhealth.com", segment: "Mid-market", owner: "Sofia Almeida", pipelineValue: 74900, probability: 55, lastActivityAt: "2026-09-12T16:00:00Z" },
  { id: "cmp_007", name: "Harborline Group", domain: "harborlinegroup.com", segment: "SMB", owner: "Ravi Okafor", pipelineValue: 18200, probability: 22, lastActivityAt: "2026-09-18T10:45:00Z" },
  { id: "cmp_008", name: "Solstice Energy", domain: "solsticeenergy.com", segment: "Enterprise", owner: "Jordan Li", pipelineValue: 196300, probability: 48, lastActivityAt: "2026-09-13T09:00:00Z" }
];
