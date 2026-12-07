# Project status

## Active modules

- Infrastructure under development: project budget, progress, timeline and audited progress updates.
- ImpactMap: supplied Demo Nagar image with interactive route overlay and locally persisted government road block/unblock controls; demo distances and routing are illustrative.
- Government complaints: offline, explainable priority triage highlights urgent safety/power reports red with an approval/rejection alert, 1–2 day civic repairs yellow, and routine items blue; category targets are indicative.
- Public meet: government meeting publishing and citizen registration with government-visible attendance counts.
- Interdepartment Communication: government-only work announcements and replies with manually entered department labels.
- Complaints: citizen submission and government resolution workflow.
- ImpactMap uses the supplied map image as a fixed canvas with interactive road hit areas and route overlays.

CrossRoad and AccessAble were removed from the citizen and government application workflows at the user's request. Historical migration files and database records remain preserved; the API no longer accepts those module keys.

## Completed in this update

- Visible Infrastructure module name is translated in English, Hindi and Kannada.
- Public meet supports government scheduling and citizen registration; repeat registration is idempotent and government sees the count.
- Interdepartment Communication is government-only and supports typed department names for announcements and replies.
- Migration `006_meetings_and_interdepartment.sql` adds the persistent tables without changing existing data.
- ResourceRelay UI and API routes were removed. Its historical migrations and stored records are retained.
- PostgreSQL is restricted to localhost; the configured database host was verified as `localhost`, and remote DB hosts are rejected by the API.
- ImpactMap now layers its interactive road and facility hit areas over the supplied local PNG, with panning disabled.
- Citizen dashboard actions are in a separate layout group; citizen ImpactMap road lists now show closed/restricted segments only.
- Removed the red annotation from the map’s blank lower margin while retaining the original map image and fixed interactive road layer.
- ImpactMap recommended-route arrows follow left-side traffic flow and are offset into the traveler’s left lane.
- Complaint cards now show date and time in Asia/Kolkata. Citizens can attach up to three local JPEG/PNG/WebP photos (2 MB each); uploads retain embedded geotags, receive server-side type/size checks, and remain hidden from other citizens.
- Guarded theme and language storage reads so restricted browser storage cannot stop the homepage before React mounts; refreshed the development entry URL to invalidate a stale module cache.

## Verification and pending work

- Passed `npm test` (8 tests, including left-lane direction checks) and `npm run build` after this update. Local app, map asset, and API health endpoints returned HTTP 200. Build retains the known large JavaScript bundle warning.
- Local API health and client HTTP checks returned `ok` and `200`.
- The homepage renders in a React server render with storage intentionally blocked; production build passes. Browser observation is currently denied by a saved localhost permission, so visual confirmation requires a refresh in the user's browser.
- A compiled client is running at `http://127.0.0.1:4173/` with API proxying; homepage, bundled JavaScript/CSS, API health, and CSRF endpoints return HTTP 200. This avoids the development module loader implicated by the blank Chrome page.
- Government complaint photos now open in a full-screen viewer with download and close controls. An official can remove a complaint from only their own list after choosing a local Resolved/Rejected decision; the citizen record and status are preserved. Migration `007_official_complaint_dismissals.sql` stores the private decision.
- Migration, production build, eight unit tests, compiled asset delivery and anonymous dismissal denial passed after this change.
- Government complaints now fill the workspace in responsive cards, with an × control at each card's top right. Both a complaint rejection and a local removal marked Rejected require a written reason; the citizen receives that reason through the complaint details or notification. The compiled build passes and is served at port 4173.
- Public meet now has authenticated list, government creation, and citizen registration API routes; the missing creation route caused the prior generic error. A government login created a temporary meeting through the live API, saw it in the list, and the test meeting and its notifications were removed. Authorized government complaint cards show the complainant's name, email, contact number and postal address in the right-hand space. Build and eight unit tests pass.
- Interdepartment Communication now has government-only announcement list, posting, and reply API routes. A government login posted a temporary announcement, replied, confirmed both in the list, and removed the test data. The complaint and complainant information now share one card with section headings and a divider; the production build passes.
- Government complaint cards now split space evenly between the complaint and complainant fields, enlarge photo previews, arrange contact fields in a compact grid, and omit the duplicate author name. The compiled build is served at port 4173.
- The supplied National Emblem image is used only in the government sign-in orbit and government dashboard badge, with light/dark responsive styling. The production build passes and the image is served locally as JPEG.
- Government sign-in and its homepage card are labeled "Government Official Portal" with two original public-service quotes on the sign-in page, translated into English, Hindi and Kannada. The production build passes at port 4173.
- Created a transparent JANASETU bridge logo mark, added it to the shared navigation header and browser favicon, and kept the site name as accessible text. The production build passes and the logo returns HTTP 200 locally.
- Refined the logo into a distinct charcoal and gold medallion with the teal bridge-shaped J; the header now has subtle hover/focus motion with a reduced-motion fallback. The new transparent PNG is served locally, and the production build passes.
- Replaced the last standalone J mark in the citizen sign-in orbit with the refined JANASETU logo. Header and favicon already use it; the government national emblem remains on its portal. The build passes.
- Interdepartment announcements now show posting department, work department, and specific area as larger labeled fields; form labels and entry text are also larger. The responsive production build passes at port 4173.
- Government complaint cards no longer have a vertical divider or separate complainant panel; status and timestamp span the shared header, with aligned complaint and complainant headings below. The responsive build passes.
- The government emblem now uses a centered circular crop of its medallion area in the sign-in orbit and dashboard badge, removing the oversized black background visible in the dashboard. The build passes and the local image loads.
- The homepage bridge illustration now shows the government emblem in its Government node and the JANASETU logo beside the JANASETU name at the center. The build passes and both local assets return HTTP 200.
- Created a matching citizen medallion and used it in the homepage citizen node, citizen portal card, citizen auth screens and citizen dashboard. Hover/focus motion respects reduced-motion settings; the build passes and the image serves locally.
- Remote database guard test passed. The local map asset returns HTTP 200.
- No known functional errors. Build reports the existing large client bundle warning. Each laptop needs its own local PostgreSQL data store.
- The homepage Government Official Portal card now uses the same circular government emblem as the sign-in and dashboard, with matching hover and focus styling. Production build passes; the local image returns HTTP 200.
- Enlarged the citizen and government bridge cards, emblem images, and central JANASETU badge on the homepage, with mobile sizing. Production build passes.
- The homepage bridge now presents JANASETU in a full-size center card with a larger logo and label, matching the citizen and government cards. Mobile sizing and reduced-motion styling are included; build passes.
- Interdepartment announcements now show posting and work departments in a two-endpoint flow with the arrow centered between them, and specific area on its own row. Existing replies are grouped in a labeled thread with department, author, timestamp, and message; translations added for all three languages. Build passes.
- ImpactMap now has government-only road controls below the map: choose 1-21 road slots, select distinct roads, and block or unblock them. A local PostgreSQL road status table persists overrides and citizen maps read them. Migration applied; build, eight unit tests, and authenticated API role/block/unblock checks pass. The test road was restored.
- Removed the newly added multi-road block/unblock dropdowns, frontend state, API routes, styles, and translations. ImpactMap origin/destination options remain limited to the eight named places on the supplied map; internal junctions are excluded. Existing advisory records and migration history remain preserved. Build and eight tests pass; removed API returns 404.
- ImpactMap now uses the full map width; the old route comparison, road-segment list, and construction advisory side panel were removed. Three government controls sit below the map: road count, one multi-select dropdown containing mapped lanes, and Block/Unblock status. Map clicks share the same selection, multiple road statuses save atomically to local PostgreSQL, and citizen maps read the result. Build, eight tests, and authenticated multi-road API/role checks pass; test roads were restored.
- Fixed ImpactMap default closures: cleared the four saved road-status overrides and stopped applying old published/test advisory records to the current road layer, so all lanes start open. Selecting lanes in the Area dropdown or directly on the map now previews Block/Unblock immediately and recalculates the traversal; saving persists the status for citizen maps. Adjusted route graph access/path coordinates so route lines and keep-left arrows follow road centerlines. Build, eight unit tests, and local website/API health checks pass.
