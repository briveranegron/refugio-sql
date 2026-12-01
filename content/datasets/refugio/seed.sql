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
  (1,  'Tostada',    'brasilla', 14, 3.6,  88, 'cueva',   'Brasita',   '2025-09-18'),
  (2,  'Pimienta',   'brasilla',  7, 2.4,  72, 'cueva',   'Picante',   '2026-04-30'),
  (3,  'Cerilla',    'brasilla',  3, 1.2,  46, 'pradera', NULL,        '2026-08-21'),
  (4,  'Ondina',     'marejo',   12, 2.8,  91, 'laguna',  'Burbuja',   '2025-11-03'),
  (5,  'Bígaro',     'marejo',    5, 1.6,  63, 'laguna',  NULL,        '2026-06-12'),
  (6,  'Pistacho',   'musgario',  6, 2.1,  79, 'bosque',  'Brotecito', '2026-05-27'),
  (7,  'Trébol',     'musgario', 26, 4.3,  50, 'bosque',  'Hojita',    '2024-09-10'),
  (8,  'Chispita',   'nimbo',    11, 0.9,  58, 'torre',   'Zumbido',   '2025-12-24'),
  (9,  'Borrasca',   'nimbo',    30, 2.2,  41, 'torre',   'Nubarrón',  '2024-05-15'),
  (10, 'Grava',      'geodo',    40, 16.4, 95, 'cueva',   'Ronquidos', '2023-07-07'),
  (11, 'Mica',       'geodo',    12, 9.8,  67, 'cueva',   NULL,        '2025-11-29'),
  (12, 'Copo',       'escarcha',  8, 1.9,  90, 'laguna',  'Helado',    '2026-03-19'),
  (13, 'Sorbete',    'escarcha', 18, 2.6,  37, 'laguna',  'Frambuesa', '2025-05-02'),
  (14, 'Medianoche', 'penumbra', 10, 1.4,  74, 'cueva',   'Lunita',    '2026-01-31'),
  (15, 'Mora',       'penumbra', 22, 1.8,  82, 'cueva',   NULL,        '2024-12-12'),
  (16, 'Pirueta',    'vilano',    4, 0.5,  86, 'pradera', 'Molinillo', '2026-07-09'),
  (17, 'Pelusa',     'vilano',   16, 0.7,  61, 'torre',   'Algodón',   '2025-08-14'),
  (18, 'Cometa',     'vilano',    2, 0.3,  93, 'pradera', NULL,        '2026-10-25');
