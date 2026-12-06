# Reference: Backend Clean Architecture Layer Rules

| Layer | Allowed Dependencies | Forbidden Dependencies |
| :--- | :--- | :--- |
| `domain/` | `decimal.js`, pure TypeScript types, `DomainException` | `@nestjs/*`, `drizzle-orm`, `postgres`, `bullmq` |
| `application/` | `domain/`, Port interfaces, `TransactionManagerPort` | Express/Fastify HTTP objects, raw Drizzle queries |
| `infrastructure/` | `drizzle-orm`, `@nestjs/bullmq`, `@aws-sdk/client-s3`, `domain/` | HTTP Request/Response objects |
| `presentation/` | `@nestjs/common`, `nestjs-zod`, `@nestjs/swagger`, `application/` | Direct Drizzle DB access |
