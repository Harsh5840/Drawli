# Changelog

## 1.0.0 - 2026-11-30

### Changed
- One Next.js application replaces the separate Go backend and frontend.
- Email and password sign-in with an HTTP-only session cookie. Accounts from the old backend are not migrated.
- Google sign-in moved to `/api/auth/google`. Its redirect URI changed.
- Named rooms use the name as their address.

### Fixed
- "Go Live" now shares the link of the room it created.
- Erasing, undo, redo and text now sync. Late joiners see the existing canvas.
- Video calls connect: join messages and sender identity are delivered.
- The eraser works on lines, arrows, diamonds, text and freehand strokes.
- Typing in a text box no longer switches tools.
- SVG export produces real SVG.
- The "Collaborate" link opens the create or join screen.

### Added
- Sign out, tests, Docker image, Compose file and CI.
