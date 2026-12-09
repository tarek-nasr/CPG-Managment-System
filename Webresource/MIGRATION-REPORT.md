# Web resource migration report — CPG Management System

Generated: 2026-12-09 · Source: Power Apps Code App (`CPG`) · Output: `Webresource/index.html` (423 KB, single file)

## Result
✅ **Ready to upload.** Everything was transferred. The app uses only the Dataverse connector and `getContext()`, and both convert fully.

## How to upload
1. In the target environment, open **Solutions → your solution → New → More → Web resource**.
2. Display name: `CPG Management System`. Name: e.g. `cpg_/cpgmanagement/index.html` (any name ending in `.html`).
3. Type: **Webpage (HTML)**. Upload `Webresource/index.html`. Save, then **Publish**.
4. Open it directly at `https://<org>.crm*.dynamics.com/WebResources/cpg_/cpgmanagement/index.html`, or add it to a model-driven app's site map (Subarea → Web resource).

Upload it into the environment that holds the CPG tables. For this app that is the Code App's home environment (`environmentId` `9ce6fb09-5b63-e9f4-9185-b707b4b3425e` in `power.config.json`). The web resource always reads and writes the environment it is uploaded to.

## Cross-environment calls
No cross-environment calls were found, so nothing was changed for this. `FILE_REDIRECTS` in `kit/vite.webresource.config.ts` is empty.

## What was converted
| Code App piece | In the web resource |
|---|---|
| `@microsoft/power-apps/data`: the 19 generated table services (`cpg_cpgs`, `cpg_cpgrequests`, `cpg_cpgapprovers`, `cpg_cpgvisits`, `cpg_serviceses`, `cpg_icd10diagnosises`, `crd04_specialtieses`, `opd_services`, `systemusers`, `businessunits`, …) and `MicrosoftDataverseService` | Dataverse Web API (`/api/data/v9.2/…`) in the same environment, using the signed-in user's session |
| `@microsoft/power-apps/app` `getContext()`: used in `src/layout/Header.tsx` (user name and initials) and `src/lib/currentUser.ts` (matching the signed-in user to their `systemuser` record for approver checks) | `WhoAmI` + `systemusers` lookup. `fullName` = `fullname`, `userPrincipalName` = `domainname` (falls back to `internalemailaddress`) |
| `@microsoft/power-apps/data/metadata/dataverse` | Type-only import in the generated services, removed at build time. No app code calls `getMetadata`, so nothing is lost |

## Could not transfer
Nothing. Every feature was transferred.

## Behaviour differences to check
- **Security roles.** A Code App acts through a connection, but the web resource acts as the signed-in Dataverse user. Every user needs a role in the hosting environment with the right privileges on all the CPG tables (read and write on CPGs, CPG requests, approvers, visits, KPIs, the ICD‑10/specialty link tables; read on specialties, services, ICD‑10, `systemuser`, `businessunit`).
- **Approver matching (`src/lib/currentUser.ts`).** The app finds the current user with `internalemailaddress eq '<UPN>'`. The UPN now comes from the `systemuser.domainname` column, the same value Entra provided before. Approve and reject still only work for users whose primary email equals their UPN, as in the Code App.
- **Routing.** The app uses `HashRouter`, so in-app navigation (`#/cpgs`, `#/requests`, …) works inside the web resource and its model-driven iframe without changes. No `window.location` navigation was found.
- **Query parameters.** If you link to the page with parameters, a web resource only receives them through `?data=…`. The app does not currently read any parameters.
- **Size.** 423 KB (113 KB gzipped), far below the 5 MB default limit.

## Files written
Everything is in one folder, `Webresource/`:
- `Webresource/index.html`: the web resource (upload this one file)
- `Webresource/MIGRATION-REPORT.md`: this report
- `Webresource/kit/`: build kit (shims + Vite config). Rebuild any time with `npm run build:webresource`.

Outside the folder only `package.json` (and `package-lock.json`) changed: a `build:webresource` script and the `vite-plugin-singlefile` dev dependency. The normal `build` script and the Code App source are untouched, so the Code App still builds and runs as before.

## Checks run
- Build: OK. One output file, `Webresource/index.html`, 422.6 KB.
- Smoke test (headless Chromium, mocked Dataverse, 2 sample CPGs + 1 request): rendered yes, console errors 0, page errors 0, calls to other orgs 0, external calls 0, external files referenced 0. The CPG list page showed the sample rows, the filters (specialty and approver lookups loaded) and the signed-in user's name in the header.
