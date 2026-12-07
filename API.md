# API overview

All write requests require the session CSRF token from `GET /api/csrf` in `X-CSRF-Token`.

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/auth/me` returns the signed-in user and portal role.
- `GET /api/civic?module=<active-module>` returns records for the selected portal module, including Public meet.
- `POST /api/civic` creates a persisted module record; `PATCH /api/civic/:id/status` is government-only and audited.
- `PATCH /api/civic/:id/project-progress` updates an authorized department's published Infrastructure under development project and notifies citizens.
- `GET /api/public-meetings` lists upcoming meetings for citizens and registration totals for government; `POST /api/public-meetings` publishes a government meeting; `POST /api/public-meetings/:id/register` registers a citizen once.
- `GET /api/interdepartment/messages`, `POST /api/interdepartment/messages`, and `POST /api/interdepartment/messages/:id/replies` provide a government-only announcement and reply board with manually entered department names.
- `GET /api/notifications`; `POST /api/notifications/:id/read`
- `GET /api/health`

See `server/src/index.ts` for schemas, authorization and response shapes.
