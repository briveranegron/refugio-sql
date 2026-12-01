-- Refugio del Valle Bruma: esquema del bestiario.
-- Lo comparten el dataset visible (seed.sql) y los ocultos (hidden/*.sql).

CREATE TABLE especies (
  especie   TEXT PRIMARY KEY,
  nombre    TEXT NOT NULL,
  elemento  TEXT NOT NULL,
  dieta     TEXT NOT NULL,
  imagen    TEXT NOT NULL
);

CREATE TABLE criaturas (
  id            INTEGER PRIMARY KEY,
  nombre        TEXT NOT NULL,
  especie       TEXT NOT NULL REFERENCES especies(especie),
  edad_meses    INTEGER NOT NULL,
  peso_kg       REAL NOT NULL,
  salud         INTEGER NOT NULL,
  corral        TEXT NOT NULL,
  apodo         TEXT,
  rescatada_en  TEXT NOT NULL
);
