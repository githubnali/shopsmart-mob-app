# Shopsmart: Project Documentation

Documents written from an analysis of the supplied mobile app designs (13 boards, ~66 artboards, ~35 unique screens). No code has been written yet.

| # | Document | What it covers |
|---|---|---|
| 01 | [Screen analysis](01-screen-analysis.md) | Inventory of every screen, user flows, design defects, missing screens, **open questions**, design tokens |
| 02 | [PRD](02-PRD.md) | Goals, personas, prioritised scope, functional and non-functional requirements, analytics, acceptance criteria, risks, assumptions |
| 03 | [System design](03-system-design.md) | Architecture, tech stack, module map, sequence diagrams (auth, checkout, visual search), state machines, security, caching, scaling, DevOps, ADRs |
| 04 | [API design](04-api-design.md) | REST v1 conventions, error model, every endpoint with payloads, admin API, screen → API map |
| 05 | [DB design](05-db-design.md) | ERD, enums, full PostgreSQL DDL, indexes, concurrency rules, data retention, OpenSearch mapping |
| 06 | [Implementation plan](06-implementation-plan.md) | Sprint plan, testing strategy, Definition of Done, launch checklist |
| 07 | [Getting started](07-getting-started.md) | Beginner guide: how the pieces fit, what to learn, computer setup, build order |

**Before development starts:** resolve the blocking questions in [01 §7](01-screen-analysis.md#7-open-questions-for-the-client-blocking), above all **Q1 (business model / how Myntra and Amazon products are fulfilled)** and **Q2 (launch market and currency)**.

Diagrams use Mermaid. They render on GitHub / GitLab and in VS Code with a Mermaid preview extension.
