# AngCol — Lectionary Frontend

<!-- sync-marker:start -->
Last synced from private commit `41ded7e19f0527337bb6554c5b80c0f50e4c8eeb`
<!-- sync-marker:end -->

Public static frontend for the AngCol lectionary web application (HTML/CSS/JS).

This repository contains only the frontend. The backend API and the
lectionary dataset are private and are not included here.

The frontend loads readings from the API under `${BASE_PATH}api/`
(e.g. `GET /lect/api/lectionary/date/YYYY-MM-DD`) and works offline for
previously viewed dates via `localStorage`.

## Licence

AngCol © 2025 by Stephen Stewart is licensed under CC BY-NC-ND 4.0.
See [LICENSE.md](LICENSE.md).
