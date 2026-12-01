-- Edge case: every creature has a nickname; several share a corral.
INSERT INTO especies VALUES
  ('brasetera', 'Brasetera', 'fuego', 'minerales', '/criaturas/brasetera.svg'),
  ('chispurra', 'Chispurra', 'tormenta', 'omnívora', '/criaturas/chispurra.svg');
INSERT INTO criaturas VALUES
  (21, 'Ascua', 'brasetera', 12, 4.4, 77, 'cueva', 'Ascu', '2024-08-08'),
  (22, 'Trueno', 'chispurra', 25, 3.3, 69, 'pradera', 'Truen', '2023-04-04'),
  (23, 'Brasa', 'brasetera', 7, 1.1, 99, 'bosque', 'Bri', '2025-07-07'),
  (24, 'Nube', 'chispurra', 15, 2.2, 83, 'bosque', 'Nubi', '2025-05-05');
