# MeloSaath — Future Self-Hosting & VPS Migration Plan

MeloSaath is intentionally decoupled from Supabase and Vercel behind `src/services/contracts.ts`.

## Migration Mapping

| Layer | Current (Free Tier) | Self-Hosted Target |
|---|---|---|
| Web & API Runtime | Vercel Hobby | Docker container (`Dockerfile` standalone Next.js build) behind Caddy/Nginx TLS |
| Database | Supabase PostgreSQL | `postgres:16-alpine` container (same `supabase/migrations/` SQL!) |
| Authentication | Supabase Auth | Self-hosted GoTrue / Keycloak / Better-Auth adapter implementing `AuthService` |
| Realtime | Supabase Realtime | Dedicated Node.js/Rust WebSocket service + Redis Pub/Sub implementing `RealtimeService` |
| Object Storage | Supabase Storage | MinIO (`minio/minio`) S3-compatible private buckets implementing `StorageService` |
| Calling | Public STUN P2P | `coturn` TURN relay + LiveKit / mediasoup SFU for group calls |
| Rate Limiting | In-memory sliding window | Redis sliding window / Caddy rate-limit middleware |

## Quick Start with Docker Compose
```bash
cp .env.example .env.production
# Edit .env.production with strong passwords and public domain
docker compose up -d --build
```

## Backup & Restore Procedures
```bash
# Database dump
pg_dump "$DATABASE_URL" --format=custom --no-owner -f melosaath_$(date +%F).dump

# Restore
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" melosaath_2026-12-23.dump

# Object storage mirror (MinIO client)
mc mirror myminio/music-uploads ./backups/music-uploads
```

## Zero-Downtime Cutover Checklist
1. Export PostgreSQL database from Supabase using `pg_dump`.
2. Sync private Storage buckets to MinIO/S3.
3. Import dump into self-hosted PostgreSQL and verify row counts + RLS policies.
4. Switch `INFRA_PROVIDER` and adapter bindings in `src/adapters/`.
5. Lower DNS TTL before cutover and verify `/api/health`.
