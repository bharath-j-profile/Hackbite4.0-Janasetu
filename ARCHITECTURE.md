# Architecture

JANASETU is a modular monolith: the React/Vite client and Express API share a PostgreSQL database. Session authentication and server-side role checks protect citizen and allowlisted government workflows. Module submissions use typed module keys in `civic_records`; approvals write audit events and notifications in the same database. `002_civic_modules.sql` adds these records.

ImpactMap's locality graph is illustrative and fictional. It is not a navigation or emergency-routing service.
