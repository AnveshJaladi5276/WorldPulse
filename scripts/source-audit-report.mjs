// Writes docs/SOURCE_AUDIT_REPORT.md from the audit data (npm run sources:report).
// A unit test fails if the report is out of date.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSourceAuditReport } from "../lib/pulse/data/sourceAuditReport.ts";

const out = fileURLToPath(new URL("../docs/SOURCE_AUDIT_REPORT.md", import.meta.url));
writeFileSync(out, buildSourceAuditReport(), "utf8");
console.log(`wrote ${out}`);
