-- Refugio del Valle Bruma: el libro del criadero de dragoncitos.
-- Lo comparten el dataset visible (seed.sql) y los ocultos (hidden/*.sql).

CREATE TABLE especies (
  especie   TEXT PRIMARY KEY,   -- 'brasilla', 'marejo', ... (minúsculas, sin tildes)
  nombre    TEXT NOT NULL,      -- 'Brasilla'
  elemento  TEXT NOT NULL,      -- fuego, agua, planta, tormenta, roca, hielo, sombra, viento
  dieta     TEXT NOT NULL,
  imagen    TEXT NOT NULL       -- '/dragones/{especie}.svg'
);

CREATE TABLE dragones (
  id          INTEGER PRIMARY KEY,
  nombre      TEXT NOT NULL,                              -- nombre propio de la cría
  especie     TEXT NOT NULL REFERENCES especies(especie),
  edad_meses  INTEGER NOT NULL,
  peso_kg     REAL NOT NULL,
  salud       INTEGER NOT NULL,                           -- 0..100
  nido        TEXT NOT NULL,                              -- 'bosque','laguna','cueva','pradera','torre'
  apodo       TEXT,                                       -- NULL a propósito en varias filas
  llegada     TEXT NOT NULL                               -- fecha ISO 'YYYY-MM-DD' (día de la eclosión)
);
