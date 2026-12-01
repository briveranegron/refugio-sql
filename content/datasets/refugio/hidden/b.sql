-- Oculto B: ningún apodo es NULL, apodos repetidos ('Chispa'), otra cría apodada 'Lunita',
-- una cría de bosque mayor de 12 meses y un nombre que empieza por 'Pi'.
INSERT INTO especies (especie, nombre, elemento, dieta, imagen) VALUES
  ('brasilla', 'Brasilla', 'fuego',    'castañas tostadas', '/dragones/brasilla.svg'),
  ('marejo',   'Marejo',   'agua',     'algas dulces',      '/dragones/marejo.svg'),
  ('musgario', 'Musgario', 'planta',   'brotes y rocío',    '/dragones/musgario.svg'),
  ('nimbo',    'Nimbo',    'tormenta', 'arándanos',         '/dragones/nimbo.svg'),
  ('geodo',    'Geodo',    'roca',     'minerales',         '/dragones/geodo.svg'),
  ('escarcha', 'Escarcha', 'hielo',    'bayas heladas',     '/dragones/escarcha.svg'),
  ('penumbra', 'Penumbra', 'sombra',   'néctar nocturno',   '/dragones/penumbra.svg'),
  ('vilano',   'Vilano',   'viento',   'semillas',          '/dragones/vilano.svg');

INSERT INTO dragones (id, nombre, especie, edad_meses, peso_kg, salud, nido, apodo, llegada) VALUES
  (201, 'Trufa',     'musgario',  7, 2.2,  80, 'bosque',  'Trufita',   '2026-02-14'),
  (202, 'Ascua',     'brasilla', 15, 4.6,  57, 'cueva',   'Chispa',    '2025-07-21'),
  (203, 'Marea',     'marejo',    6, 1.5,  68, 'laguna',  'Olita',     '2026-05-02'),
  (204, 'Guijo',     'geodo',    60, 20.5, 91, 'cueva',   'Abuelo',    '2021-10-10'),
  (205, 'Ébano',     'penumbra', 11, 1.1,  45, 'cueva',   'Capita',    '2026-01-09'),
  (206, 'Copito',    'escarcha', 12, 1.3,  74, 'laguna',  'Chispa',    '2025-12-31'),
  (207, 'Pimpollo',  'vilano',    9, 0.5,  88, 'pradera', 'Pelusilla', '2026-03-27'),
  (208, 'Relámpago', 'nimbo',    19, 3.0,  53, 'bosque',  'Zas',       '2025-04-17'),
  (209, 'Jengibre',  'brasilla',  4, 3.5,  97, 'cueva',   'Humito',    '2026-08-19'),
  (210, 'Lirio',     'musgario', 28, 2.6,  62, 'bosque',  'Lila',      '2024-06-06'),
  (211, 'Cuarcita',  'geodo',     8, 7.5,  85, 'pradera', 'Lunita',    '2026-04-04');
