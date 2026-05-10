# AI Development Rules

## Purpose

This document defines mandatory development rules for all AI-generated code, dependencies, frameworks, and infrastructure configurations in this project.

All AI assistants, code generators, and contributors **MUST** follow these rules.

---

# 1. Dependency Stability Rules

## ONLY Use Stable LTS Versions

The project MUST use:

- Stable releases only
- LTS (Long-Term Support) versions only
- Production-ready packages only

### NEVER Use

- Beta versions
- Alpha versions
- Release candidates (RC)
- Canary releases
- Experimental builds
- Nightly builds
- Preview versions

### Forbidden Version Patterns

```bash
-beta
-alpha
-rc
-canary
-next
-preview
-experimental
-nightly
```

### Examples of INVALID Dependencies

```json
"next": "15.0.0-canary"
"react": "19.0.0-beta"
"typescript": "5.8.0-dev"
```

### Examples of VALID Dependencies

```json
"next": "14.x"
"react": "18.x"
"typescript": "5.x"
```

---

# 2. Package Selection Rules

## AI MUST Prioritize

1. Official stable packages
2. Widely adopted libraries
3. Enterprise-supported ecosystems
4. Actively maintained packages
5. Mature production-ready solutions

## AI MUST Avoid

- Abandoned libraries
- Unmaintained repositories
- Experimental ecosystems
- Hype-based packages without production maturity

---

# 3. Next.js Rules

## Use

- Stable Next.js LTS versions only
- Stable React versions only
- Stable App Router features only

## DO NOT Use

- Experimental React APIs
- Unstable Server Actions APIs
- Beta rendering features
- Canary releases

---

# 4. Database Rules

## Use

- Stable PostgreSQL versions
- Stable Prisma releases

## NEVER Use

- Experimental database drivers
- Preview ORM features
- Unstable migration engines

---

# 5. Infrastructure Rules

## Use Stable Production-Ready Versions For

- Docker
- Kubernetes
- Redis
- RabbitMQ
- NGINX

## Avoid

- Preview container runtimes
- Experimental orchestration tools

---

# 6. AI Code Generation Rules

AI-generated code MUST:

- Be production-ready
- Avoid deprecated APIs
- Avoid experimental syntax
- Avoid unstable framework features
- Prioritize long-term maintainability
- Prioritize backward compatibility

---

# 7. Versioning Policy

## Dependency Version Strategy

### Major Versions

- Use carefully after compatibility review

### Minor Versions

- Allowed if stable

### Patch Versions

- Automatically acceptable

## Preferred Strategy

```json
"next": "^14.2.0"
```

## Avoid

```json
"next": "latest"
```

---

# 8. Enterprise Stability Policy

## The Project Prioritizes

- Stability
- Maintainability
- Predictability
- Upgrade safety
- Enterprise compatibility

## The Project DOES NOT Prioritize

- Bleeding-edge features
- Experimental tooling
- Hype-based ecosystems

---

# 9. Security Rules

Dependencies MUST:

- Have active security maintenance
- Avoid known critical vulnerabilities
- Support long-term patching

## AI Should Avoid Packages With

- Unresolved CVEs
- Abandoned maintenance
- Poor adoption

---

# 10. Final AI Instruction

When generating code for this project:

## ALWAYS

- Use stable LTS versions
- Use mature libraries
- Use enterprise-grade tooling
- Prioritize maintainability

## NEVER

- Use beta versions
- Use experimental APIs
- Use unstable framework features
- Use preview releases
- Use canary builds
