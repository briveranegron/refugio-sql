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
  (1,  'Bruma',    'plumbrisa', 15, 0.8,  87, 'torre',   'Vilanito',  '2024-03-12'),
  (2,  'Tizón',    'brasetera', 30, 4.2,  72, 'cueva',   NULL,        '2023-11-02'),
  (3,  'BRASA',    'brasetera',  8, 3.3,  55, 'cueva',   'Fogón',     '2025-06-30'),
  (4,  'Nenúfar',  'gotalina',  10, 1.0,  48, 'laguna',  'Charquito', '2025-04-12'),
  (5,  'Centella', 'chispurra', 12, 2.4,  79, 'torre',   'chispa',    '2024-11-03'),
  (6,  'Pedrusco', 'cantillo',  45, 14.1, 89, 'pradera', '',          '2022-02-02'),
  (7,  'Helecho',  'musgolin',  11, 2.8,  63, 'bosque',  NULL,        '2024-10-20'),
  (8,  'Umbría',   'sombrilla',  6, 0.8,  52, 'torre',   'Capita',    '2025-07-15'),
  (9,  'Témpano',  'escarchin', 22, 1.9,  94, 'laguna',  NULL,        '2023-12-12'),
  (10, 'Cobre',    'cantillo',  36, 11.0, 70, 'cueva',   'Bronce',    '2023-03-03'),
  (11, 'Vilano',   'plumbrisa',  3, 0.3,  66, 'pradera', NULL,        '2025-10-01'),
  (12, 'Trufa',    'musgolin',  12, 2.0,  58, 'bosque',  'Chispa',    '2024-08-08'),
  (13, 'Burbuja',  'gotalina',  18, 1.4,  81, 'laguna',  'Pompita',   '2024-01-25'),
  (14, 'Brillo',   'chispurra', 26, 3.1,  44, 'torre',   NULL,        '2023-09-19');
