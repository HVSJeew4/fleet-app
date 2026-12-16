# Status: Excel import, demo data, polish and staging demo (step 7)

**Change:** 010-excel-import-demo-polish
**Started:** 2026-12-16
**Last Updated:** 2026-12-16

## Progress

| Phase | Status | Notes |
|-------|--------|-------|
| Proposal | ✅ Approved |  |
| Spec | ✅ Done |  |
| Design | ✅ Done |  |
| Tasks | ✅ Done |  |
| Build | 🔨 In-progress |  |
| Verify | ⏳ Pending | |

## Task Progress

**Completed:** 0 / 0
**Failed:** 0

## Agent Runs

| Task | Agent | Model | Status | Duration |
|------|-------|-------|--------|----------|

## Issues

- **T1 (2026-12-16):** `xlsx` 0.18.5 (npm) replaced by `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (pinned exactly). 0.20.3 is the latest on the CDN (`xlsx-latest/package/package.json`).
  - SheetJS publishes no checksum file on the CDN, and no `.sha256`, `.sha512` or `.sha1` exists. So the tarball was fetched independently with curl, and its sha512 matches the lockfile integrity: `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`.
  - This is a consistency check between two downloads, not proof against a CDN-side compromise. Stated as such for the PR.
  - 009 report tests 53/53, typecheck and lint clean. `npm audit`: 0 vulnerabilities, though it no longer covers xlsx.
