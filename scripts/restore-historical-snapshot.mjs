// Adapted from the November archive verifier. Only the pinned historical artifact is supported.
import pg from "pg";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import assert from "node:assert/strict";
const backupPath = process.argv[2];
const verifierPath = "docs/database-history/07_PHASE_01_7_VERIFICATION.sql";
const manifest = JSON.parse(readFileSync(join(dirname(backupPath), "backup-manifest.json")));
const port = 56429;
const password = process.env.PGPASSWORD;
assert.match(password, /^[0-9a-f]{32}$/);
assert.equal(manifest.project_ref, "ttldhvtrhsaiqxddcdwa");
const backupBytes = readFileSync(backupPath);
const backup = JSON.parse(backupBytes.toString("utf8"));
const backupSha256 = createHash("sha256").update(backupBytes).digest("hex");
const startedAt = new Date().toISOString();
const skipped = [];
const skippedRelationGrants = [];
const bootstrapRoleDifferences = [];
const deferredDefaults = [];
const report = {
  status: "running",
  started_at: startedAt,
  completed_at: null,
  source_backup: { path: backupPath, sha256: backupSha256, bytes: backupBytes.length },
  postgres_version: null,
  cluster_directory: null,
  restored: {},
  skipped: skipped,
  skipped_grants: skippedRelationGrants,
  target_bootstrap_role_differences: bootstrapRoleDifferences,
  data_comparison: { tables: 0, rows: 0, mismatches: [] },
  verifier: null,
  error: null,
};
assert.equal(backupSha256, "613fdec1d677abfb0ea226060fb453999fc6c14def1fe11799d95828f6751cbb");
assert.equal(manifest.artifacts["logical-backup.json"].sha256, backupSha256);
assert.equal(manifest.artifacts["logical-backup.json"].bytes, backupBytes.length);
const log = message => console.log(message);
function ident(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function qualified(schema, name) {
  return `${ident(schema)}.${ident(name)}`;
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function rowsHash(rows) {
  const sorted = rows.map(canonical).sort();
  return createHash("sha256").update(`[${sorted.join(",")}]`).digest("hex");
}

const columnsByTable = new Map();
for (const column of backup.columns) {
  const key = `${column.schema}.${column.table}`;
  if (!columnsByTable.has(key)) columnsByTable.set(key, []);
  columnsByTable.get(key).push(column);
}
for (const columns of columnsByTable.values()) columns.sort((a, b) => a.ordinal - b.ordinal);

const roleNames = backup.roles.map((role) => role.name);
const grantTargets = ["PUBLIC", ...roleNames.map(ident)].join(", ");
let client;
try {
  client = new pg.Client({ host: "127.0.0.1", port, user: "postgres", password, database: "postgres" });
  await client.connect();
  const identity = (await client.query("select current_setting('data_directory') as dir, inet_server_addr() as host, current_setting('cluster_name') as tag")).rows[0];
  assert.equal(identity.host, "127.0.0.1");
  assert.equal(identity.tag, "liveschool_dr_1126");
  assert.equal(resolve(identity.dir), resolve(process.argv[3]));
  assert.equal(dirname(dirname(resolve(identity.dir))), resolve("test-results"));
  assert.match(resolve(identity.dir), /dr-[a-f0-9]{32}[\\/]pgdata$/);
  await client.query("set client_min_messages to warning");
  await client.query("set search_path to pg_catalog");
  await client.query("set timezone to 'UTC'");
  report.postgres_version = (await client.query("show server_version")).rows[0].server_version;

  log("restoring roles and memberships");
  for (const role of backup.roles) {
    const exists = await client.query("select 1 from pg_roles where rolname = $1", [role.name]);
    if (exists.rowCount) continue;
    const attributes = [
      role.superuser ? "SUPERUSER" : "NOSUPERUSER",
      role.inherit ? "INHERIT" : "NOINHERIT",
      role.createrole ? "CREATEROLE" : "NOCREATEROLE",
      role.createdb ? "CREATEDB" : "NOCREATEDB",
      role.can_login ? "LOGIN" : "NOLOGIN",
      role.replication ? "REPLICATION" : "NOREPLICATION",
      role.bypass_rls ? "BYPASSRLS" : "NOBYPASSRLS",
      `CONNECTION LIMIT ${role.connection_limit}`,
    ];
    if (role.valid_until) attributes.push(`VALID UNTIL '${role.valid_until.replaceAll("'", "''")}'`);
    await client.query(`create role ${ident(role.name)} ${attributes.join(" ")}`);
    for (const setting of role.config ?? []) {
      const separator = setting.indexOf("=");
      const name = setting.slice(0, separator);
      const value = setting.slice(separator + 1);
      await client.query(`alter role ${ident(role.name)} set ${ident(name)} = '${value.replaceAll("'", "''")}'`);
    }
  }
  for (const role of backup.roles) {
    for (const membership of role.memberships) {
      await client.query(`set role ${ident(membership.grantor)}`);
      try {
        await client.query(`grant ${ident(role.name)} to ${ident(membership.role)}${membership.admin ? " with admin option" : ""}`);
      } finally {
        await client.query("reset role");
      }
    }
  }
  const postgresRole = backup.roles.find((role) => role.name === "postgres");
  if (!postgresRole.superuser) {
    bootstrapRoleDifferences.push({
      role: "postgres",
      attribute: "superuser",
      source: postgresRole.superuser,
      target: true,
      reason: "PostgreSQL requires the portable cluster bootstrap superuser to retain SUPERUSER",
    });
  }
  const postgresAttributes = [
    postgresRole.inherit ? "INHERIT" : "NOINHERIT",
    postgresRole.createrole ? "CREATEROLE" : "NOCREATEROLE",
    postgresRole.createdb ? "CREATEDB" : "NOCREATEDB",
    postgresRole.can_login ? "LOGIN" : "NOLOGIN",
    postgresRole.replication ? "REPLICATION" : "NOREPLICATION",
    postgresRole.bypass_rls ? "BYPASSRLS" : "NOBYPASSRLS",
    `CONNECTION LIMIT ${postgresRole.connection_limit}`,
  ];
  if (postgresRole.valid_until) postgresAttributes.push(`VALID UNTIL '${postgresRole.valid_until.replaceAll("'", "''")}'`);
  await client.query(`alter role postgres ${postgresAttributes.join(" ")}`);
  await client.query("alter role postgres reset all");
  for (const setting of postgresRole.config ?? []) {
    const separator = setting.indexOf("=");
    const name = setting.slice(0, separator);
    const value = setting.slice(separator + 1);
    await client.query(`alter role postgres set ${ident(name)} = '${value.replaceAll("'", "''")}'`);
  }

  log("restoring schemas and available extensions");
  for (const schema of backup.schemas) {
    const exists = await client.query("select 1 from pg_namespace where nspname = $1", [schema.name]);
    if (!exists.rowCount) await client.query(`create schema ${ident(schema.name)} authorization ${ident(schema.owner)}`);
    await client.query(`alter schema ${ident(schema.name)} owner to ${ident(schema.owner)}`);
  }
  for (const extension of backup.extensions) {
    if (extension.name === "supabase_vault") {
      skipped.push({ object_type: "extension", schema: extension.schema, name: extension.name, reason: "Supabase Vault extension is unavailable in portable PostgreSQL" });
      continue;
    }
    await client.query(`create extension if not exists ${ident(extension.name)} with schema ${ident(extension.schema)}`);
  }

  log("restoring enum, composite, and domain types");
  for (const type of backup.enum_types) {
    const labels = type.labels.map((label) => `'${label.replaceAll("'", "''")}'`).join(", ");
    await client.query(`create type ${qualified(type.schema, type.name)} as enum (${labels})`);
    await client.query(`alter type ${qualified(type.schema, type.name)} owner to ${ident(type.owner)}`);
  }
  for (const type of backup.composite_types) {
    const attributes = backup.composite_attributes
      .filter((attribute) => attribute.schema === type.schema && attribute.type === type.name)
      .map((attribute) => {
        const collation = attribute.collation ? ` collate ${qualified(attribute.collation.schema, attribute.collation.name)}` : "";
        return `${ident(attribute.name)} ${attribute.formatted_type}${collation}${attribute.nullable ? "" : " not null"}${attribute.default ? ` default ${attribute.default}` : ""}`;
      });
    await client.query(`create type ${qualified(type.schema, type.name)} as (${attributes.join(", ")})`);
    await client.query(`alter type ${qualified(type.schema, type.name)} owner to ${ident(type.owner)}`);
  }
  for (const type of backup.domain_types) {
    await client.query(`create domain ${qualified(type.schema, type.name)} as ${type.base_type}${type.default ? ` default ${type.default}` : ""}${type.not_null ? " not null" : ""}`);
    await client.query(`alter domain ${qualified(type.schema, type.name)} owner to ${ident(type.owner)}`);
  }

  log("restoring tables and sequences");
  const generatedHelper = backup.functions.find((fn) => fn.schema === "realtime" && fn.name === "to_regrole" && fn.identity_args === "role_name text");
  await client.query(generatedHelper.definition);
  await client.query(`alter function realtime.to_regrole(role_name text) owner to ${ident(generatedHelper.owner)}`);
  const identitySequences = new Set();
  for (const columns of columnsByTable.values()) {
    for (const column of columns) {
      if (column.identity) identitySequences.add(`${column.schema}.${column.table}_${column.name}_seq`);
    }
  }
  for (const sequence of backup.sequences) {
    if (identitySequences.has(`${sequence.schemaname}.${sequence.sequencename}`)) continue;
    let minimum = String(sequence.min_value);
    let maximum = String(sequence.max_value);
    if (sequence.data_type === "bigint") {
      if (BigInt(minimum) < -9223372036854775808n) minimum = "-9223372036854775808";
      if (BigInt(maximum) > 9223372036854775807n) maximum = "9223372036854775807";
    } else if (sequence.data_type === "integer") {
      if (Number(minimum) < -2147483648) minimum = "-2147483648";
      if (Number(maximum) > 2147483647) maximum = "2147483647";
    } else if (sequence.data_type === "smallint") {
      if (Number(minimum) < -32768) minimum = "-32768";
      if (Number(maximum) > 32767) maximum = "32767";
    }
    await client.query(`create sequence ${qualified(sequence.schemaname, sequence.sequencename)} as ${sequence.data_type} start with ${sequence.start_value} increment by ${sequence.increment_by} minvalue ${minimum} maxvalue ${maximum} cache ${sequence.cache_size}${sequence.cycle ? " cycle" : " no cycle"}`);
  }
  for (const table of Object.values(backup.tables)) {
    const key = `${table.schema}.${table.name}`;
    const definitions = columnsByTable.get(key).map((column) => {
      const collation = column.collation ? ` collate ${qualified(column.collation.schema, column.collation.name)}` : "";
      let definition = `${ident(column.name)} ${column.formatted_type}${collation}`;
      if (column.identity) definition += ` generated always as identity`;
      if (column.generated) definition += ` generated always as (${column.default}) stored`;
      if (!column.nullable) definition += " not null";
      if (column.default && !column.generated && !(table.schema === "vault" && table.name === "secrets" && column.name === "nonce")) definition += ` default ${column.default}`;
      if (column.default && !column.generated && table.schema === "vault" && table.name === "secrets" && column.name === "nonce") {
        deferredDefaults.push({ schema: table.schema, table: table.name, column: column.name, expression: column.default });
      }
      return definition;
    });
    const partition = table.relkind === "p" ? ` partition by ${table.partition_key}` : "";
    const persistence = table.persistence === "u" ? " unlogged" : table.persistence === "t" ? " temporary" : "";
    await client.query(`create ${persistence.trim()} table ${qualified(table.schema, table.name)} (${definitions.join(", ")})${partition}`);
    await client.query(`alter table ${qualified(table.schema, table.name)} owner to ${ident(table.owner)}`);
  }
  for (const sequence of backup.sequences) {
    await client.query(`alter sequence ${qualified(sequence.schemaname, sequence.sequencename)} owner to ${ident(sequence.sequenceowner)}`);
    const ownerColumn = backup.columns.find((column) => column.default && column.default.includes(`'${sequence.schemaname}.${sequence.sequencename}'::regclass`));
    if (ownerColumn) await client.query(`alter sequence ${qualified(sequence.schemaname, sequence.sequencename)} owned by ${qualified(ownerColumn.schema, ownerColumn.table)}.${ident(ownerColumn.name)}`);
  }

  log("inserting exported table rows");
  for (const [key, table] of Object.entries(backup.tables)) {
    const columns = columnsByTable.get(key).filter((column) => !column.generated);
    if (table.row_count === 0) continue;
    if (!columns.length) throw new Error(`No insertable columns for ${key}`);
    const values = [];
    const placeholders = [];
    for (const row of table.data) {
      const rowPlaceholders = columns.map((column) => {
        values.push(row[column.name]);
        return `$${values.length}`;
      });
      placeholders.push(`(${rowPlaceholders.join(", ")})`);
    }
    await client.query(`insert into ${qualified(table.schema, table.name)} (${columns.map((column) => ident(column.name)).join(", ")}) values ${placeholders.join(", ")}`, values);
  }

  log("restoring functions");
  const functionOrder = ["auth", "liveschool_internal", "public", "storage", "realtime", "extensions", "graphql_public", "pgbouncer", "vault"];
  const restoredFunctionKeys = new Set();
  let pendingFunctions = functionOrder.flatMap((schema) => backup.functions.filter((candidate) => candidate.schema === schema));
  for (const fn of pendingFunctions.filter((candidate) => candidate.schema === "vault")) {
    skipped.push({ object_type: "function", schema: fn.schema, name: fn.name, identity_args: fn.identity_args, reason: "Function requires the unavailable supabase_vault native library" });
  }
  pendingFunctions = pendingFunctions.filter((candidate) => candidate.schema !== "vault");
  while (pendingFunctions.length) {
    const nextPending = [];
    for (const fn of pendingFunctions) {
      try {
        await client.query(fn.definition);
        const routineKeyword = fn.kind === "p" ? "procedure" : "function";
        const routineIdentity = `${qualified(fn.schema, fn.name)}(${fn.identity_args})`;
        await client.query(`alter ${routineKeyword} ${routineIdentity} owner to ${ident(fn.owner)}`);
        restoredFunctionKeys.add(`${fn.schema}.${fn.name}(${fn.identity_args})`);
      } catch (error) {
        if (/function .* does not exist|type .* does not exist/i.test(error.message)) {
          nextPending.push(fn);
        } else {
          throw error;
        }
      }
    }
    if (nextPending.length === pendingFunctions.length) {
      throw new Error(`Unresolved function dependencies: ${nextPending.map((fn) => `${fn.schema}.${fn.name}(${fn.identity_args})`).join(", ")}`);
    }
    pendingFunctions = nextPending;
  }
  for (const item of deferredDefaults) {
    try {
      await client.query(`alter table ${qualified(item.schema, item.table)} alter column ${ident(item.column)} set default ${item.expression}`);
    } catch (error) {
      skipped.push({ object_type: "column_default", schema: item.schema, table: item.table, name: item.column, reason: error.message });
    }
  }

  log("restoring constraints and indexes");
  for (const type of ["p", "u", "c", "f"]) {
    for (const constraint of backup.constraints.filter((candidate) => candidate.type === type)) {
      const notValid = constraint.validated ? "" : " not valid";
      await client.query(`alter table ${qualified(constraint.schema, constraint.table)} add constraint ${ident(constraint.name)} ${constraint.definition}${notValid}`);
    }
  }
  for (const index of backup.indexes.filter((candidate) => !candidate.constraint_name)) {
    await client.query(index.definition);
  }

  log("restoring views, triggers, RLS policies, and event triggers");
  for (const view of backup.views) {
    if (view.schema === "extensions") continue;
    if (view.schema === "vault") {
      skipped.push({ object_type: "view", schema: view.schema, name: view.name, reason: "View depends on unavailable supabase_vault functions" });
      continue;
    }
    await client.query(`create view ${qualified(view.schema, view.name)} as ${view.definition}`);
    await client.query(`alter view ${qualified(view.schema, view.name)} owner to ${ident(view.owner)}`);
  }
  for (const trigger of backup.triggers) {
    await client.query(trigger.definition);
    if (trigger.enabled !== "O") {
      const mode = trigger.enabled === "D" ? "disable" : trigger.enabled === "R" ? "enable replica" : "enable always";
      await client.query(`alter table ${qualified(trigger.schema, trigger.table)} ${mode} trigger ${ident(trigger.name)}`);
    }
  }
  for (const table of Object.values(backup.tables)) {
    await client.query(`alter table ${qualified(table.schema, table.name)} ${table.rls_enabled ? "enable" : "disable"} row level security`);
    if (table.rls_forced) await client.query(`alter table ${qualified(table.schema, table.name)} force row level security`);
  }
  for (const policy of backup.policies) {
    const roles = policy.roles.length ? policy.roles.map((role) => role === "public" ? "PUBLIC" : ident(role)).join(", ") : "PUBLIC";
    let sql = `create policy ${ident(policy.name)} on ${qualified(policy.schema, policy.table)} as ${policy.permissive ? "permissive" : "restrictive"} for ${policy.command} to ${roles}`;
    if (policy.qual) sql += ` using (${policy.qual})`;
    if (policy.with_check) sql += ` with check (${policy.with_check})`;
    await client.query(sql);
  }
  log("restoring grants and default privileges");
  for (const schema of backup.schemas) {
    await client.query(`revoke all privileges on schema ${ident(schema.name)} from ${grantTargets}`);
    await client.query(`revoke all privileges on all tables in schema ${ident(schema.name)} from ${grantTargets}`);
    await client.query(`revoke all privileges on all sequences in schema ${ident(schema.name)} from ${grantTargets}`);
    await client.query(`revoke all privileges on all functions in schema ${ident(schema.name)} from ${grantTargets}`);
    if (backup.functions.some((fn) => fn.schema === schema.name && fn.kind === "p")) {
      await client.query(`revoke all privileges on all procedures in schema ${ident(schema.name)} from ${grantTargets}`);
    }
  }
  for (const grant of backup.schema_grants) {
    await client.query(`grant ${grant.privilege} on schema ${ident(grant.schema)} to ${grant.grantee === "PUBLIC" ? "PUBLIC" : ident(grant.grantee)}${grant.is_grantable ? " with grant option" : ""}`);
  }
  const skippedRelationKeys = new Set(
    skipped.filter((item) => item.object_type === "view").map((item) => `${item.schema}.${item.name}`)
  );
  for (const grant of backup.table_grants) {
    if (skippedRelationKeys.has(`${grant.schema}.${grant.table}`)) {
      skippedRelationGrants.push({ ...grant, reason: "Grant targets a documented Supabase-only view exclusion" });
      continue;
    }
    const objectType = backup.sequences.some((sequence) => sequence.schemaname === grant.schema && sequence.sequencename === grant.table) ? "sequence" : "table";
    await client.query(`grant ${grant.privilege} on ${objectType} ${qualified(grant.schema, grant.table)} to ${grant.grantee === "PUBLIC" ? "PUBLIC" : ident(grant.grantee)}${grant.is_grantable ? " with grant option" : ""}`);
  }
  for (const grant of backup.routine_grants) {
    const key = `${grant.schema}.${grant.routine}(${grant.identity_args})`;
    if (!restoredFunctionKeys.has(key)) continue;
    const fn = backup.functions.find((candidate) => `${candidate.schema}.${candidate.name}(${candidate.identity_args})` === key);
    const objectType = fn?.kind === "p" ? "procedure" : "function";
    await client.query(`grant ${grant.privilege} on ${objectType} ${qualified(grant.schema, grant.routine)}(${grant.identity_args}) to ${grant.grantee === "PUBLIC" ? "PUBLIC" : ident(grant.grantee)}${grant.is_grantable ? " with grant option" : ""}`);
  }
  for (const grant of backup.default_privileges) {
    await client.query(`set role ${ident(grant.owner_role)}`);
    try {
      const inSchema = grant.schema ? ` in schema ${ident(grant.schema)}` : "";
      const objectType = grant.object_type === "S" ? "sequences" : grant.object_type === "f" ? "functions" : "tables";
      await client.query(`alter default privileges${inSchema} grant ${grant.privilege} on ${objectType} to ${grant.grantee === "PUBLIC" ? "PUBLIC" : ident(grant.grantee)}${grant.is_grantable ? " with grant option" : ""}`);
    } finally {
      await client.query("reset role");
    }
  }

  log("restoring publications and sequence positions");
  for (const publication of backup.publications) {
    const operations = ["insert", "update", "delete", "truncate"].filter((operation) => publication[operation]).join(", ");
    await client.query(`create publication ${ident(publication.name)}${publication.all_tables ? " for all tables" : ""} with (publish = '${operations}')`);
    await client.query(`alter publication ${ident(publication.name)} owner to ${ident(publication.owner)}`);
  }
  for (const publicationTable of backup.publication_tables) {
    await client.query(`alter publication ${ident(publicationTable.publication)} add table ${qualified(publicationTable.schema, publicationTable.table)}`);
  }
  for (const sequence of backup.sequences) {
    if (sequence.last_value !== null) await client.query(`select setval($1, $2, true)`, [`${sequence.schemaname}.${sequence.sequencename}`, sequence.last_value]);
  }

  log("restoring event triggers after catalog changes");
  for (const eventTrigger of backup.event_triggers) {
    const tags = eventTrigger.tags?.length ? ` when tag in (${eventTrigger.tags.map((tag) => `'${tag.replaceAll("'", "''")}'`).join(", ")})` : "";
    await client.query(`create event trigger ${ident(eventTrigger.name)} on ddl_command_end${tags} execute function ${qualified(eventTrigger.function_schema, eventTrigger.function)}()`);
    await client.query(`alter event trigger ${ident(eventTrigger.name)} owner to ${ident(eventTrigger.owner)}`);
    if (eventTrigger.enabled !== "O") await client.query(`alter event trigger ${ident(eventTrigger.name)} ${eventTrigger.enabled === "D" ? "disable" : eventTrigger.enabled === "R" ? "enable replica" : "enable always"}`);
  }

  log("validating restored rows and catalog counts");
  for (const [key, table] of Object.entries(backup.tables)) {
    const result = await client.query(`select to_jsonb(t) as row from ${qualified(table.schema, table.name)} t`);
    const expectedHash = rowsHash(table.data);
    const actualHash = rowsHash(result.rows.map((row) => row.row));
    report.data_comparison.tables += 1;
    report.data_comparison.rows += result.rowCount;
    if (result.rowCount !== table.row_count || expectedHash !== actualHash) {
      report.data_comparison.mismatches.push({ table: key, expected_rows: table.row_count, actual_rows: result.rowCount, expected_sha256: expectedHash, actual_sha256: actualHash });
    }
  }
  const countQueries = {
    tables: "select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    columns: "select count(*)::int as n from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and a.attnum>0 and not a.attisdropped",
    constraints: "select count(*)::int as n from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    indexes: "select count(*)::int as n from pg_index i join pg_class c on c.oid=i.indrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    functions: "select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind in ('f','p') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    core_functions: "select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where p.prokind in ('f','p') and n.nspname in ('auth','public','storage','liveschool_internal')",
    triggers: "select count(*)::int as n from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    policies: "select count(*)::int as n from pg_policies where schemaname !~ '^pg_' and schemaname <> 'information_schema'",
    views: "select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('v','m') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'",
    sequences: "select count(*)::int as n from pg_sequences where schemaname !~ '^pg_' and schemaname <> 'information_schema'",
    event_triggers: "select count(*)::int as n from pg_event_trigger",
    composite_types: "select count(*)::int as n from pg_type t join pg_namespace n on n.oid=t.typnamespace where t.typtype='c' and n.nspname !~ '^pg_' and n.nspname <> 'information_schema' and not exists (select 1 from pg_class c where c.reltype=t.oid and c.relkind in ('r','p','v','m','f'))",
  };
  for (const [name, sql] of Object.entries(countQueries)) {
    report.restored[name] = (await client.query(sql)).rows[0].n;
  }
  report.restored.enum_types = (await client.query("select count(*)::int as n from pg_type t join pg_namespace n on n.oid=t.typnamespace where t.typtype='e' and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'")).rows[0].n;
  report.restored.schema_grants = (await client.query("select count(*)::int as n from pg_namespace n cross join lateral aclexplode(n.nspacl) a where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'")).rows[0].n;
  report.restored.table_grants = (await client.query("select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join lateral aclexplode(c.relacl) a where c.relkind in ('r','p','v','m','S','f') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'")).rows[0].n;
  report.restored.source_table_grants = backup.table_grants.length;
  report.restored.default_privileges = (await client.query("select count(*)::int as n from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a")).rows[0].n;

  for (const table of Object.values(backup.tables)) {
    const flags = (await client.query("select relrowsecurity,relforcerowsecurity from pg_class where oid=$1::regclass", [qualified(table.schema, table.name)])).rows[0];
    assert.equal(flags.relrowsecurity, table.rls_enabled);
    assert.equal(flags.relforcerowsecurity, table.rls_forced);
  }
  log("running Phase 01.7 verifier against restored database");
  const verifierResults = await client.query(readFileSync(verifierPath, "utf8"));
  const verifierStatements = Array.isArray(verifierResults) ? verifierResults : [verifierResults];
  const verifierRow = verifierStatements.flatMap((result) => result.rows ?? []).find((row) => row.result);
  if (!verifierRow) throw new Error("Phase 01.7 verifier did not return its result document");
  report.verifier = verifierRow.result;
  const expected = {
    tables: 78,
    columns: 591,
    constraints: 311,
    indexes: 229,
    functions: 141,
    core_functions: 65,
    triggers: 29,
    policies: 30,
    views: 3,
    sequences: 2,
    event_triggers: 7,
    enum_types: 12,
    composite_types: 3,
    schema_grants: 64,
    table_grants: backup.table_grants.length - skippedRelationGrants.length,
    default_privileges: 300,
  };
  const countMismatches = Object.entries(expected).filter(([name, value]) => report.restored[name] !== value).map(([name, value]) => ({ name, expected: value, actual: report.restored[name] }));
  const expectedSkipped = skipped.length === 8
    && skipped.filter((item) => item.object_type === "extension").length === 1
    && skipped.filter((item) => item.object_type === "function").length === 5
    && skipped.filter((item) => item.object_type === "view").length === 1
    && skipped.filter((item) => item.object_type === "column_default").length === 1
    && skippedRelationGrants.length === 14;
  const bootstrapRoleDifferenceExpected = bootstrapRoleDifferences.length === (postgresRole.superuser ? 0 : 1)
    && bootstrapRoleDifferences.every((item) => item.role === "postgres" && item.attribute === "superuser" && item.source === false && item.target === true);
  const verifierPassed = report.verifier?.overall_status === "schema_checks_passed" && report.verifier?.summary?.ok === 13;
  report.count_mismatches = countMismatches;
  report.platform_exclusions_match_expected = expectedSkipped;
  report.target_bootstrap_role_differences_match_expected = bootstrapRoleDifferenceExpected;
  if (report.data_comparison.mismatches.length || countMismatches.length || !expectedSkipped || !bootstrapRoleDifferenceExpected || !verifierPassed) {
    report.status = "failed";
    process.exitCode = 1;
  } else {
    report.status = "passed_with_documented_supabase_extension_exclusions";
  }
  console.log(JSON.stringify({ startedAt, endedAt: new Date().toISOString(), status: report.status, sha256: backupSha256,
    snapshot: backup.source_data_generated_at, postgres: report.postgres_version, rows: report.data_comparison.rows,
    tables: report.data_comparison.tables, mismatches: report.data_comparison.mismatches.length,
    catalog: report.restored, counts: countMismatches, exclusions: skipped.length, skippedGrants: skippedRelationGrants.length,
    authUsers: backup.tables["auth.users"].row_count, identities: backup.tables["auth.identities"].row_count,
    verifier: report.verifier.summary.ok, rlsFlags: Object.keys(backup.tables).length }));
} catch (error) {
  console.error("Restore stopped", error.code, error.stack?.split("\n").find(line => line.includes("restore-historical-snapshot.mjs")));
  process.exitCode = 1;
} finally {
  if (client) await client.end();
}
