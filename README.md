# LC Studio — Personal LeetCode Learning & Analytics Platform

A local-first, single-user engineering workspace built to transform `LeetCode (1).xlsx` into a structured learning tracker, evidence-based analytics platform, interactive knowledge graph, and Gemini CLI AI assistant.

## Stack

- **Workspaces:** npm workspaces (`backend`, `frontend`)
- **Backend:** Hono, Node.js, TypeScript, Prisma ORM, SQLite, Zod, ExcelJS
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Radix UI, TanStack Table, TanStack Query, React Flow (`@xyflow/react`), Recharts, Motion for React, Lucide React
- **AI Integration:** Provider-independent CLI adapter (`GeminiCliProvider` using local `gemini` CLI with strict JSON validation & human approval)
- **Testing:** Vitest

## Quick Start

```bash
# 1. Install dependencies & configure local SQLite env
npm install
cp backend/.env.example backend/.env

# 2. Generate Prisma client & push SQLite schema
npm run db:generate
npm run db:push

# 3. Seed from backend/data/LeetCode (1).xlsx (idempotent)
npm run db:seed

# 4. Run Backend (http://localhost:3001) and Frontend (http://localhost:5173)
npm run dev
```

## Verification Commands

```bash
npm run build   # Generates Prisma client and builds backend and frontend
npm test        # Runs Vitest suite (workbook import, REST API, analytics, graph, AI JSON validation)
```

## Documentation

- [Workbook Audit](docs/workbook-audit.md)
- [Product Requirements](docs/product-requirements.md)
- [Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [Design System](docs/design-system.md)
- [Implementation Roadmap](docs/implementation-roadmap.md)
- [Contributing & Git Workflow](CONTRIBUTING.md)
