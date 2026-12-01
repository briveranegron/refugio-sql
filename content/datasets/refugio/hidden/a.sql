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
  (101, 'Abril',    'musgolin',  12, 2.5,  66, 'bosque',  NULL, '2024-04-04'),
  (102, 'brote',    'musgolin',   5, 1.2,  50, 'bosque',  NULL, '2025-10-10'),
  (103, 'Orégano',  'brasetera',  6, 3.1,  49, 'cueva',   NULL, '2025-07-07'),
  (104, 'Granizo',  'escarchin', 13, 1.7,  51, 'laguna',  NULL, '2024-02-29'),
  (105, 'Mirlo',    'plumbrisa', 20, 0.7,  93, 'torre',   NULL, '2023-12-01'),
  (106, 'Rayito',   'chispurra', 12, 2.0,  77, 'torre',   NULL, '2024-09-09'),
  (107, 'Cuarzo',   'cantillo',  48, 15.2, 98, 'cueva',   NULL, '2021-06-15'),
  (108, 'Musa',     'gotalina',   9, 1.2,  39, 'laguna',  NULL, '2025-03-18'),
  (109, 'Penumbra', 'sombrilla', 31, 1.0,  85, 'pradera', NULL, '2023-08-08'),
  (110, 'Bramido',  'chispurra',  3, 2.7,  60, 'pradera', NULL, '2025-11-11'),
  (111, 'Salvia',   'gotalina',  25, 1.9,  71, 'laguna',  NULL, '2024-05-05'),
  (112, 'Piñón',    'cantillo',  10, 9.4,  95, 'bosque',  NULL, '2025-01-30');
