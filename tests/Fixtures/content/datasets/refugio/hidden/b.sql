-- Edge case: every dragon has a nickname; several share a nest.
INSERT INTO especies VALUES
  ('brasilla', 'Brasilla', 'fuego', 'carbón dulce', '/dragones/brasilla.svg'),
  ('nimbo', 'Nimbo', 'tormenta', 'gotas de rocío', '/dragones/nimbo.svg');
INSERT INTO dragones VALUES
  (21, 'Ascua', 'brasilla', 12, 4.4, 77, 'cueva', 'Ascu', '2024-08-08'),
  (22, 'Trueno', 'nimbo', 25, 3.3, 69, 'pradera', 'Truen', '2023-04-04'),
  (23, 'Brasa', 'brasilla', 7, 1.1, 99, 'bosque', 'Bri', '2025-07-07'),
  (24, 'Nube', 'nimbo', 15, 2.2, 83, 'bosque', 'Nubi', '2025-05-05');
