# Changelog

## 0.0.2

- Acknowledge Apple Home writes before waiting for OnStar so slow commands stay responsive.
- Keep the active switch lit while a command is pending. Ignore overlapping taps and log unconfirmed commands.
- Document how to complete GM verification from a single Homebridge Terminal in Docker.

## 0.0.1

- Introduce `homebridge-gmc-onstar` and the `GMCOnStar` platform with a Sierra setup example.
- Update OnStarJS2 to 2.17.1 for the current GM Garage API and check the returned VIN during read-only inspection.
- Document switching from `homebridge-onstar-dev` and installing on Homebridge 2.6.

## Upstream Cadillac OnStar 0.3.0 — 2026-11-08

First public release as `homebridge-cadillac-onstar`.

- Four momentary Homebridge switches for Start, Stop, Lock, and Unlock.
- Fifteen-minute local remote-start tracking with duplicate-start protection.
- Saved-session authentication with a pinned, source-verified OnStarJS dependency and browser-login fallbacks disabled in the background worker.
- Private token storage, sanitized command failures, and no queued or automatic command retries.
- Setup, interactive sign-in, and connection-check command-line helpers.
- Offline regression tests, package-content inspection, and CI for Node.js 22, 24, and 26.
