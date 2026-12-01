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
  (201, 'Trébol',    'musgolin',   7, 2.2,  80, 'bosque', 'Trebolín',   '2025-02-14'),
  (202, 'Ascua',     'brasetera', 15, 4.6,  57, 'cueva',  'Chispa',     '2024-07-21'),
  (203, 'Marea',     'gotalina',   6, 1.5,  68, 'laguna', 'Olita',      '2025-05-02'),
  (204, 'Guijo',     'cantillo',  60, 20.3, 91, 'cueva',  'Abuelo',     '2020-10-10'),
  (205, 'Ébano',     'sombrilla', 11, 1.1,  45, 'cueva',  'Paragüitas', '2025-01-09'),
  (206, 'Copito',    'escarchin', 12, 1.3,  74, 'laguna', 'Chispa',     '2024-12-31'),
  (207, 'Brisa',     'plumbrisa',  9, 0.5,  88, 'bosque', 'Pelusa',     '2025-03-27'),
  (208, 'Relámpago', 'chispurra', 19, 3.0,  53, 'bosque', 'Zas',        '2024-04-17'),
  (209, 'Jengibre',  'brasetera',  4, 3.5,  97, 'cueva',  'Humito',     '2025-08-19'),
  (210, 'Lirio',     'musgolin',  28, 2.6,  62, 'bosque', 'Lila',       '2023-06-06');
