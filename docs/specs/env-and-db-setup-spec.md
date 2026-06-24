# Environment and Database Setup Spec

## Purpose

Define the environment variables and database setup requirements for the backend pipeline. This file is a setup checklist and contract; actual `.env` values, production secrets, and database provisioning are left to the implementer.

## Required Environment Variables

### App Runtime

```dotenv
NODE_ENV=development
PORT=3000
APP_BASE_URL=http://localhost:3000
SESSION_SECRET=
```

### Gemini

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=
GEMINI_LIVE_MODEL=
GEMINI_ENABLE_LIVE_API=true
GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS=900
```

### BizCrush

```dotenv
BIZCRUSH_API_KEY=
BIZCRUSH_BASE_URL=
BIZCRUSH_MEETING_NOTES_ENDPOINT=
BIZCRUSH_SUMMARY_ENDPOINT=
BIZCRUSH_TIMEOUT_MS=30000
```

### Database

```dotenv
DATABASE_URL=
DATABASE_SSL_MODE=require
FIELD_ENCRYPTION_KEY=
```

### Queue

```dotenv
REDIS_URL=
BIZCRUSH_SUMMARY_QUEUE_NAME=bizcrush-summary
```

### Logging and Security

```dotenv
LOG_LEVEL=info
LOG_REDACT_TRANSCRIPTS=true
AUDIT_LOG_ENABLED=true
RAW_AUDIO_RETENTION_ENABLED=false
```

## Optional Environment Variables

```dotenv
VOICE_TYPED_FALLBACK_ENABLED=true
PROVIDER_RAW_PAYLOAD_RETENTION_DAYS=7
TRANSCRIPT_RETENTION_DAYS=
SUMMARY_RETENTION_DAYS=
```

Retention values should be set by product, legal, and compliance policy.

## Database Requirements

Use Postgres for V1 if patient data will be retained beyond a local prototype.

Minimum requirements:

- TLS connections.
- Automated backups.
- Point-in-time recovery if available.
- Separate development, staging, and production databases.
- Restricted production access.
- Migration history stored in version control.
- Application-layer encryption for sensitive transcript and summary fields.

## Initial Schema Groups

Create migrations in this order:

1. Patient identity and schedules.
2. Question sets and question definitions.
3. Conversation sessions.
4. Transcript segments.
5. Structured answers.
6. Safety signals.
7. Session summaries.
8. Provider events.
9. Audit events.

## Local Development Setup

For local development, the implementer can choose:

- Dockerized Postgres and Redis.
- Hosted development Postgres and Redis.
- SQLite only for throwaway prototypes, not for realistic patient-data testing.

Do not use real patient data in local development.

## Production Readiness Gates

Before production:

- Confirm Gemini account/configuration is acceptable for patient data.
- Confirm BizCrush account/configuration is acceptable for patient data.
- Confirm BAA/compliance status where required.
- Confirm database encryption and backup policy.
- Confirm logs redact transcript and summaries.
- Confirm deletion/export path for patient data.
- Confirm incident response owner and escalation path.
