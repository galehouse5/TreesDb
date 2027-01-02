-- One line per table: its row count and a hash of everything in it. Run it on a
-- database and on its restored backup; the two outputs must be the same.
--   psql "$DATABASE_URL" -At -f scripts/maintenance/table-fingerprints.sql
select table_schema || '.' || table_name,
  (xpath('/row/c/text()', query_to_xml(format(
    'select count(*) c from %I.%I', table_schema, table_name), false, true, '')))[1]::text,
  (xpath('/row/h/text()', query_to_xml(format(
    'select md5(string_agg(md5(t::text), '''' order by md5(t::text))) h from %I.%I t',
    table_schema, table_name), false, true, '')))[1]::text
from information_schema.tables
where table_schema in ('public', 'drizzle') and table_type = 'BASE TABLE'
order by 1;
