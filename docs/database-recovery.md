# Dejavue database recovery

## Choose the recovery point

Request the encrypted application snapshot, its manifest, and the matching application transport recovery kit from a backup custodian. Use a recovery point from before the incident. Repository access and the backup decryption identity are managed separately. An authorized recipient needs an age version with post-quantum identity support.

In the manifest, select the Dejavue database and the matching pgvector image and roles archive. Use the same PostgreSQL major and a compatible vector extension build.

## Restore on an isolated host

Keep production traffic and scheduled jobs off the recovery instance. Use the exact database image recorded in the manifest and an encrypted, owner-only staging directory. Set `SNAPSHOT` to the snapshot directory, `AGE_IDENTITY` to your protected local identity, and `ARCHIVE` to one relative dump path selected above. The following check reads the complete custom dump.

~~~bash
set -o pipefail
umask 077
age --decrypt --identity "$AGE_IDENTITY" "$SNAPSHOT/$ARCHIVE" | pg_restore --file=/dev/null
~~~

1. Initialize an empty, isolated cluster under a temporary recovery administrator. Import the volume’s encrypted `globals.sql.age` through `psql -X -v ON_ERROR_STOP=1` before restoring data. This reconstructs the original roles.
2. Restore each application database with its original owner and permissions. Point `RESTORE_ADMIN_URL` at a maintenance database on the isolated cluster. Its destination database names must be available.

~~~bash
age --decrypt --identity "$AGE_IDENTITY" "$SNAPSHOT/$ARCHIVE" | pg_restore --exit-on-error --create --dbname="$RESTORE_ADMIN_URL"
~~~

3. Compare tables, roles, sequences and row counts with the chosen recovery point before allowing writes. Restore any separately managed application files and credentials needed by the workload.

## Reconnect the application

Verify a pgvector query and the recorded migration history on the isolated database. Start the migration job first, then the web process, worker and bot. Preserve the deployment’s CA verification and its authenticated network path.

Check the vector extension, then the migration job, web, worker and bot. Keep external integrations disabled during a rehearsal. Confirm a normal application login and an expected rejection with invalid credentials. Record the snapshot timestamp and results before switching traffic. Keep the previous recovery point until the restored service has passed these checks.
