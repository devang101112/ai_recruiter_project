# TODO

- [x] Update backend `app/core/config.py` to explicitly read `DATABASE_URL` from environment (avoid relying on pydantic field inference).

- [x] Add safe startup logging for resolved DB URL (mask password) to confirm DB connection is correct at runtime.

- [ ] Re-run backend (docker compose) and verify `/api/health`.
- [ ] Test registration end-to-end from frontend; confirm registration returns 200 and creates user.

