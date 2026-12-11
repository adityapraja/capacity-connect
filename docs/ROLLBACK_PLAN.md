# Rollback Plan — Capacity Connect

## Overview
This document describes the rollback procedures for Capacity Connect production deployments.

## Rollback Triggers
- Health check failures (>5% error rate for 5 minutes)
- Critical Sentry alerts (5xx > 1% for 5 minutes)
- Database migration failures
- Performance degradation (p95 > 2s)
- Data integrity issues detected

---

## 1. Application Rollback (Blue/Green)

### Pre-requisites
- Blue/Green deployment configured in Kubernetes/ECS
- Previous stable image tagged and available
- Database migrations are backward compatible (or have down migrations)

### Procedure
```bash
# 1. Verify current deployment
kubectl get pods -n production -l app=capacity-connect-api

# 2. Identify previous stable image
docker images capacity-connect-api --format "table {{.Repository}}\t{{.Tag}}\t{{.CreatedAt}}"

# 3. Rollback deployment
kubectl rollout undo deployment/capacity-connect-api -n production
# OR specify revision:
# kubectl rollout undo deployment/capacity-connect-api -n production --to-revision=3

# 4. Verify rollback
kubectl rollout status deployment/capacity-connect-api -n production
curl -f https://api.capacity-connect.local/health
```

### Verification Checklist
- [ ] `/health` returns 200 OK
- [ ] `/ready` returns 200 with `status: ready`
- [ ] Key user flows work (login, enroll, attempt, certificate)
- [ ] Sentry error rate < 0.1%
- [ ] Database connections healthy

---

## 2. Database Migration Rollback

### Pre-requisites
- All migrations have `down` functions
- `migrate-mongo` configured with `changelog` collection
- Database backup taken before migration

### Procedure
```bash
# 1. Check migration status
npm run migrate:status --prefix server

# 2. Rollback last migration
npm run migrate:down --prefix server

# 3. Verify rollback
npm run migrate:status --prefix server

# 4. Verify data integrity
npm run verify:integrity --prefix server
```

### If Migration Has No Down Function
1. Restore database from pre-migration snapshot
2. Manually revert schema changes
3. Run `verify:integrity` to confirm

---

## 3. Database Snapshot Rollback (Last Resort)

### When to Use
- Migration rollback failed
- Data corruption detected
- Schema changes incompatible with rollback

### Procedure (AWS RDS Example)
```bash
# 1. Identify latest snapshot before deployment
aws rds describe-db-snapshots \
  --db-instance-identifier capacity-connect-prod \
  --snapshot-type manual \
  --query 'reverse(sort_by(DBSnapshots, &SnapshotCreateTime))[0].DBSnapshotIdentifier'

# 2. Restore to new instance
aws rds restore-db-instance-from-db-snapshot \
  --db-instance-identifier capacity-connect-restored \
  --db-snapshot-identifier <snapshot-id> \
  --db-instance-class db.r6g.xlarge

# 3. Update DNS/connection strings
# Update Route53 / Kubernetes secrets / connection strings

# 4. Verify
curl -f https://api.capacity-connect.local/health
```

---

## 4. Configuration Rollback

### Environment Variables
```bash
# Revert to previous .env.production
git checkout HEAD~1 -- .env.production
# Or restore from parameter store
aws ssm get-parameters --names /capacity-connect/prod --with-decryption
```

### Feature Flags
```bash
# Disable new features via feature flags
redis-cli SET feature:new_certificate_flow 0
redis-cli SET feature:new_analytics_dashboard 0
```

---

## 5. Frontend Rollback

### Vercel/Netlify
```bash
# Via CLI
vercel rollback <deployment-url>

# Or via dashboard: select previous deployment → Promote to Production
```

### Self-hosted (Nginx + Static Files)
```bash
# Switch Nginx to previous build directory
nginx -s reload
# Or swap symlinks
ln -sfn /var/www/client-v1.2.3 /var/www/current
nginx -s reload
```

---

## 6. Rollback Decision Matrix

| Severity | Action | Max Time | Authority |
|----------|--------|----------|-----------|
| P0 - Service Down | Full rollback (app + DB) | 15 min | Tech Lead |
| P1 - Major Feature Broken | Feature flag off / hotfix | 30 min | Tech Lead |
| P2 - Minor Bug | Hotfix deploy | 1 hour | On-call |
| P3 - Cosmetic | Next sprint | N/A | Team |

---

## 6. Post-Rollback Actions

1. **Root Cause Analysis** - Within 24 hours
2. **Update Runbook** - Document what failed and why
3. **Update Tests** - Add regression test for the issue
4. **Update Monitoring** - Add alerts for the specific failure mode
5. **Team Retrospective** - Within 48 hours

---

## 7. Contact Information

| Role | Name | Contact |
|------|------|---------|
| Tech Lead | - | - |
| On-call Engineer | - | - |
| DBA | - | - |
| DevOps | - | - |

---

## 8. Quick Reference Commands

```bash
# Quick health check
curl -f https://api.capacity-connect.local/health
curl -f https://api.capacity-connect.local/ready

# View recent deployments
kubectl rollout history deployment/capacity-connect-api -n production

# Check Sentry for errors
# https://sentry.io/organizations/capacity-connect/issues/

# Check logs
kubectl logs -n production -l app=capacity-connect-api --tail=100
```

---

*Last Updated: 2026-12-10*
*Next Review: Before next production deployment*