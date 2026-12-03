# Contributing & Git Workflow

Thanks for contributing to **LC Studio**! This repository uses a lightweight trunk-based Git workflow backed by GitHub Actions CI.

## 1. Local Setup

```bash
git clone https://github.com/yousefsaad12/lc-studio.git
cd lc-studio
npm install
cp backend/.env.example backend/.env
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

## 2. Branch Naming

Always branch from an up-to-date `main`:

```bash
git checkout main
git pull origin main
git checkout -b feat/short-description
```

Use clear prefixes:
- `feat/<name>` — new features (e.g. `feat/weekly-goal-tracker`)
- `fix/<name>` — bug fixes (e.g. `fix/revisit-date-timezone`)
- `refactor/<name>` — code cleanup without behavior changes
- `docs/<name>` — documentation updates
- `chore/<name>` — tooling, dependencies, CI changes

## 3. Commit Conventions

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(analytics): add weekly goal progress bar`
- `fix(revisits): handle overdue badge timezone offset`
- `docs(readme): document local env setup`
- `test(api): cover weekly notes parser`
- `chore(ci): update node version in workflow`

## 4. Before Opening a Pull Request

Run the same checks that GitHub Actions CI (`.github/workflows/ci.yml`) runs:

```bash
npm run typecheck
npm test
npm run build
```

Keep PRs focused on a single topic, fill out the PR template, and wait for the **CI / Typecheck, Test & Build** check to pass before merging to `main`.

## 5. Never Commit Local State

`.gitignore` excludes `*.db`, `.env`, `node_modules/`, and `dist/`. Keep personal SQLite databases and secrets local; update `backend/.env.example` if new environment variables are introduced.
