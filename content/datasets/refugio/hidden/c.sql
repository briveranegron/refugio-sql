-- Oculto C: mismos id que el visible con otros datos, mayúsculas distintas ('PIMIENTA', 'zumbido',
-- 'lunita'), un apodo vacío (''), un nombre con 'pi' en medio ('Espiga').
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
  (1,  'Tostada',  'brasilla', 15, 3.8,  87, 'cueva',   'Brasita',   '2025-09-18'),
  (2,  'PIMIENTA', 'brasilla',  8, 2.5,  55, 'cueva',   'Picante',   '2026-04-30'),
  (3,  'Rescoldo', 'brasilla', 11, 3.3,  63, 'torre',   '',          '2026-06-30'),
  (4,  'Nenúfar',  'marejo',   10, 1.0,  48, 'laguna',  'Charquito', '2026-04-12'),
  (5,  'Centella', 'nimbo',    12, 2.4,  79, 'torre',   'zumbido',   '2025-11-03'),
  (6,  'Pedrusco', 'geodo',    45, 14.5, 89, 'pradera', NULL,        '2022-02-02'),
  (7,  'Helecho',  'musgario', 11, 2.8,  64, 'bosque',  NULL,        '2025-10-20'),
  (8,  'Umbría',   'penumbra',  6, 0.8,  52, 'torre',   'Lunita',    '2026-07-15'),
  (9,  'Témpano',  'escarcha', 22, 1.9,  94, 'laguna',  NULL,        '2024-12-12'),
  (10, 'Cobre',    'geodo',    36, 11.0, 70, 'cueva',   'Bronce',    '2023-03-03'),
  (11, 'Copete',   'vilano',    3, 0.3,  66, 'pradera', NULL,        '2026-10-01'),
  (12, 'Espiga',   'musgario', 12, 2.0,  58, 'bosque',  'lunita',    '2025-08-08'),
  (13, 'Burbuja',  'marejo',   18, 1.4,  81, 'laguna',  'Pompita',   '2025-01-25'),
  (14, 'Brillo',   'nimbo',    26, 3.1,  44, 'torre',   NULL,        '2024-09-19');
