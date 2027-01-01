"""Postgres adapter for the small set of parameterised demo queries."""
import os
from psycopg import connect, sql
from psycopg.rows import dict_row


class Record(dict):
    def __getitem__(self, key):
        if isinstance(key, int):
            return tuple(self.values())[key]
        return super().__getitem__(key)


def record(cursor):
    build = dict_row(cursor)
    return lambda values: Record(build(values))


class CloudStore:
    def __init__(self, service):
        if service not in ('east','west','central','courier','retailer'):
            raise ValueError('Unexpected store')
        self.schema = sql.Identifier('rn_' + service)
        self.lock = 'resolvenet:' + service
        self.conn = connect(os.environ['DATABASE_URL'], row_factory=record,
                            prepare_threshold=None, connect_timeout=8)
        self.scope()

    def scope(self):
        self.conn.execute(sql.SQL('SET LOCAL search_path = {}, pg_catalog').format(self.schema))

    def execute(self, statement, values=()):
        if statement == 'BEGIN IMMEDIATE':
            self.scope()
            return self.conn.execute('SELECT pg_advisory_xact_lock(hashtext(%s))', (self.lock,))
        if statement.startswith('INSERT OR IGNORE INTO'):
            statement = statement.replace('INSERT OR IGNORE INTO','INSERT INTO')+' ON CONFLICT DO NOTHING'
        return self.conn.execute(statement.replace('?', '%s'), values)

    def executescript(self, ddl):
        self.execute('BEGIN IMMEDIATE')
        self.conn.execute(sql.SQL('CREATE SCHEMA IF NOT EXISTS {}').format(self.schema))
        for statement in ddl.split(';'):
            if statement.strip():
                self.conn.execute(statement.replace(' BLOB',' BYTEA').replace(
                    'pickups(id TEXT','pickups(rowid BIGSERIAL UNIQUE,id TEXT'))

    def executemany(self, statement, rows):
        with self.conn.cursor() as cursor:
            cursor.executemany(statement.replace('INSERT OR IGNORE INTO','INSERT INTO').replace(
                '?','%s')+' ON CONFLICT DO NOTHING', rows)

    def commit(self):
        self.conn.commit()
        self.scope()

    def __enter__(self):
        return self

    def __exit__(self, typ, exc, tb):
        if typ is None:
            self.conn.commit()
        else:
            self.conn.rollback()

    def close(self):
        self.conn.close()
