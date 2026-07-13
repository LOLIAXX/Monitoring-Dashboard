import psycopg2
import sys
import os

def get_columns(conn, schema_name, table_name):
    with conn.cursor() as cur:
        cur.execute("""
            SELECT column_name
            FROM information_schema.columns
            WHERE table_name = %s AND table_schema = %s
            ORDER BY ordinal_position
        """, (table_name, schema_name))
        return [row[0] for row in cur.fetchall()]

def main():
    try:
        SOURCE_DB_URL = "postgresql://postgres:AminKamyar1234@127.0.0.1:5433/Kalleh_Amol_DB"
        source_conn = psycopg2.connect(SOURCE_DB_URL)
        print("Connected to source with AminKamyar1234")
    except Exception:
        SOURCE_DB_URL = "postgresql://postgres:kkrr1234@127.0.0.1:5433/Kalleh_Amol_DB"
        source_conn = psycopg2.connect(SOURCE_DB_URL)
        print("Connected to source with kkrr1234")

    TARGET_DB_URL = "postgresql://postgres:kkrr1234@127.0.0.1:5432/Kalleh_Amol_DB"
    target_conn = psycopg2.connect(TARGET_DB_URL)
    print("Connected to target database.")

    TABLES_TO_MIGRATE = [
        ("_timescaledb_internal", "_materialized_hypertable_18"),
        ("_timescaledb_internal", "_materialized_hypertable_19"),
        ("_timescaledb_internal", "_materialized_hypertable_20"),
    ]

    source_conn.autocommit = True
    target_conn.autocommit = True

    for schema, table in TABLES_TO_MIGRATE:
        print(f"Migrating {schema}.{table}...")
        source_cols = get_columns(source_conn, schema, table)
        target_cols = get_columns(target_conn, schema, table)

        common_cols = [col for col in source_cols if col in target_cols]
        if not common_cols:
            print(f"Skipping {schema}.{table}, no common columns found.")
            continue

        columns_str = ", ".join(f'"{col}"' for col in common_cols)

        copy_out_query = f"COPY (SELECT {columns_str} FROM {schema}.{table}) TO STDOUT"
        copy_in_query = f"COPY {schema}.{table} ({columns_str}) FROM STDIN"

        temp_file = f"D:\\{table}.dump"

        with source_conn.cursor() as src_cur:
            print(f"  Exporting {table} to {temp_file}...")
            with open(temp_file, 'wb') as f:
                src_cur.copy_expert(copy_out_query, f)

        with target_conn.cursor() as tgt_cur:
            print(f"  Importing {table} from {temp_file}...")
            with open(temp_file, 'rb') as f:
                try:
                    tgt_cur.copy_expert(copy_in_query, f)
                    print(f"  Import for {table} successful.")
                except Exception as e:
                    print(f"  Error importing {table}: {e}")

        if os.path.exists(temp_file):
            os.remove(temp_file)

    print("Migration complete.")

if __name__ == '__main__':
    main()
