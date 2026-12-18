# Contributing to catotag

This document describes how changes are made to catotag. Read the [README](README.md) first for an overview of the application and its architecture.

## Branching model

- `main` is the production branch. Every change merged into it is deployed automatically: the frontend to Vercel and the backend to Render.
- `main` is protected. Nobody pushes to it directly; all changes arrive through pull requests.
- Work on a short-lived branch created from the latest `main`. Use a prefix that describes the change:

  | Prefix | Use |
  |---|---|
  | `feature/` | New functionality, e.g. `feature/match-history-filter` |
  | `fix/` | Bug fixes, e.g. `fix/timer-after-reload` |
  | `docs/` | Documentation only |
  | `chore/` | Tooling, dependencies, configuration |

## Workflow

1. Update your local `main` and create a branch:
   ```bash
   git switch main
   git pull
   git switch -c feature/short-description
   ```
2. Make the change, with tests where applicable, and run the checks locally (see below).
3. Commit with a clear message in the imperative mood, e.g. `Add undo for deleted presets`.
4. Push the branch and open a pull request against `main`:
   ```bash
   git push -u origin feature/short-description
   gh pr create --fill
   ```
5. Fill in the pull request template. Describe what changed, why, and how it was tested.
6. Wait for the automated checks to pass and for an approving review from the other maintainer.
7. Merge the pull request on GitHub. The branch is deleted automatically after the merge.

Keep pull requests focused on one topic. Large changes are easier to review when split into several smaller pull requests.

## Merge requirements

A pull request can be merged into `main` only when:

- the CI checks **Backend tests (sqlite)**, **Backend tests (postgres)** and **Frontend build** have passed;
- the branch is up to date with `main`;
- at least one other maintainer has approved it, and the approval was given after the latest push;
- all review conversations are resolved.

## Local setup

See [Getting started](README.md#getting-started) in the README. In short:

```bash
# Backend
cd backend
cp .env.example .env        # set SECRET_KEY
python3 -m venv venv
venv/bin/pip install -r requirements-dev.txt
venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000

# Frontend
cd frontend
cp .env.example .env.local
npm install
npm start
```

## Checks to run before opening a pull request

```bash
# Backend tests
cd backend && venv/bin/python -m pytest -q tests

# Frontend production build (fails on any warning, as in CI and on Vercel)
cd frontend && CI=true npm run build
```

The backend tests can also run against PostgreSQL; see [Testing against PostgreSQL](README.md#testing-against-postgresql).

## Guidelines

- **Secrets:** never commit `.env` files, passwords, database URLs or tokens. Production secrets are kept only in the Render and Vercel dashboards.
- **Security-relevant code:** changes to authentication, authorization or data storage need tests in `backend/tests/test_api.py` that show users cannot access each other's data.
- **Offline-first:** the application must keep working without a network connection. New features store their data on the device first and synchronise in the background.
- **Database schema:** tables are created at startup but existing tables are not altered. Discuss any schema change before implementing it, as a migration tool is required for the production database.
- **Code style:** follow the conventions of the surrounding code. User-facing text in the application is written in English.

## Preview deployments

Vercel builds a preview of every pull request. The preview runs the frontend only: the production backend accepts requests from the production address alone, so signing in and cloud backup do not work there. Everything that runs on the device, such as tagging, layouts and XML export, can be reviewed in the preview.
