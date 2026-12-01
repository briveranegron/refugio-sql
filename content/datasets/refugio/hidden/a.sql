-- Oculto A: todos los apodos son NULL, faltan las especies geodo y penumbra,
-- un nombre en minúsculas ('pipa'), salud 49/50/51 y edades 6/12/13 en los bordes.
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
  (101, 'Avellana', 'musgario', 12, 2.5, 66, 'bosque',  NULL, '2025-04-04'),
  (102, 'pipa',     'vilano',    5, 0.4, 50, 'pradera', NULL, '2026-10-10'),
  (103, 'Orégano',  'brasilla',  6, 2.9, 49, 'cueva',   NULL, '2026-07-07'),
  (104, 'Granizo',  'escarcha', 13, 1.7, 51, 'laguna',  NULL, '2025-02-28'),
  (105, 'Mirlo',    'vilano',   20, 0.7, 93, 'torre',   NULL, '2024-12-01'),
  (106, 'Rayo',     'nimbo',    12, 2.0, 77, 'torre',   NULL, '2025-09-09'),
  (107, 'Tapioca',  'marejo',    9, 1.2, 39, 'laguna',  NULL, '2026-03-18'),
  (108, 'Salvia',   'musgario', 25, 1.9, 71, 'bosque',  NULL, '2024-05-05'),
  (109, 'Bramido',  'nimbo',     3, 2.7, 60, 'pradera', NULL, '2026-11-11'),
  (110, 'Piñón',    'brasilla', 10, 3.5, 95, 'cueva',   NULL, '2026-01-30'),
  (111, 'Ola',      'marejo',   11, 1.5, 88, 'laguna',  NULL, '2025-12-20'),
  (112, 'Chamusco', 'brasilla', 30, 4.5, 82, 'cueva',   NULL, '2024-06-15');
