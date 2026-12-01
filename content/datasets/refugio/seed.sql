INSERT INTO especies (especie, nombre, elemento, dieta, imagen) VALUES
  ('musgolin',  'Musgolín',  'planta',   'luz',        '/criaturas/musgolin.svg'),
  ('chispurra', 'Chispurra', 'tormenta', 'omnívora',   '/criaturas/chispurra.svg'),
  ('brasetera', 'Brasetera', 'fuego',    'minerales',  '/criaturas/brasetera.svg'),
  ('gotalina',  'Gotalina',  'agua',     'plancton',   '/criaturas/gotalina.svg'),
  ('cantillo',  'Cantillo',  'roca',     'minerales',  '/criaturas/cantillo.svg'),
  ('sombrilla', 'Sombrilla', 'sombra',   'frutívora',  '/criaturas/sombrilla.svg'),
  ('plumbrisa', 'Plumbrisa', 'viento',   'granívora',  '/criaturas/plumbrisa.svg'),
  ('escarchin', 'Escarchín', 'hielo',    'omnívora',   '/criaturas/escarchin.svg');

INSERT INTO criaturas (id, nombre, especie, edad_meses, peso_kg, salud, corral, apodo, rescatada_en) VALUES
  (1,  'Bruma',    'plumbrisa', 14, 0.6,  88, 'torre',   'Vilanito',  '2024-03-12'),
  (2,  'Tizón',    'brasetera', 30, 4.2,  72, 'cueva',   'Pitorro',   '2023-11-02'),
  (3,  'Romero',   'musgolin',   9, 2.3,  95, 'bosque',  'Setitas',   '2025-04-20'),
  (4,  'Perla',    'gotalina',   6, 1.1,  64, 'laguna',  NULL,        '2025-06-01'),
  (5,  'Canela',   'chispurra', 22, 3.4,  47, 'torre',   'Chispa',    '2024-08-15'),
  (6,  'Bellota',  'cantillo',  40, 12.5, 81, 'cueva',   'Piedrín',   '2022-09-30'),
  (7,  'Brezo',    'musgolin',  26, 2.9,  50, 'bosque',  NULL,        '2024-01-18'),
  (8,  'Lucero',   'sombrilla', 11, 0.9,  69, 'cueva',   'Farolito',  '2025-02-07'),
  (9,  'Escarcha', 'escarchin', 18, 1.6,  92, 'laguna',  'Púas',      '2024-12-24'),
  (10, 'Pompón',   'chispurra',  4, 2.1,  58, 'pradera', NULL,        '2025-09-03'),
  (11, 'Hebra',    'sombrilla', 33, 1.3,  35, 'torre',   'Tinta',     '2023-05-14'),
  (12, 'Brizna',   'plumbrisa',  8, 0.4,  76, 'pradera', 'Diente',    '2025-05-29'),
  (13, 'Ciruela',  'gotalina',  16, 1.8,  41, 'laguna',  NULL,        '2024-06-11'),
  (14, 'Trueno',   'cantillo',  52, 18.7, 90, 'cueva',   'Ronquidos', '2021-10-05'),
  (15, 'Almendra', 'brasetera',  7, 3.8,  83, 'cueva',   'Tetera',    '2025-03-03'),
  (16, 'Nieve',    'escarchin', 12, 1.4,  62, 'laguna',  NULL,        '2025-01-21');
