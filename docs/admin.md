# Admin & Operations Notes

## PgBouncer Auth

PgBouncer uses MD5 auth (`auth_type = md5`). The `infra/pgbouncer/userlist.txt` file contains a pre-hashed password entry.

**Format:** `"username" "md5<md5hex(password + username)>"`

**Current entry** (user: `studybuddy`, password: `localdev`):
```
"studybuddy" "md542a1104c4c8911b904e6b2d412764570"
```

**How to regenerate** if credentials change:
```bash
echo -n "<password><username>" | md5sum | cut -d' ' -f1
# e.g. echo -n "localdevstudybuddy" | md5sum | cut -d' ' -f1
# → 42a1104c4c8911b904e6b2d412764570
# Prepend "md5" → md542a1104c4c8911b904e6b2d412764570
```

Then update `infra/pgbouncer/userlist.txt` and restart the container:
```bash
docker compose restart pgbouncer
```

> Note: `auth_type = trust` was attempted first but PgBouncer still requires a valid `userlist.txt` entry even in trust mode. MD5 is used instead — acceptable for local dev.
