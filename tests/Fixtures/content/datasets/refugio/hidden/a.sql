-- Edge case: no dragon has a nickname.
INSERT INTO especies VALUES
  ('musgario', 'Musgario', 'planta', 'hojas tiernas', '/dragones/musgario.svg'),
  ('marejo', 'Marejo', 'agua', 'algas', '/dragones/marejo.svg');
INSERT INTO dragones VALUES
  (11, 'Liquen', 'musgario', 5, 2.5, 88, 'bosque', NULL, '2025-02-01'),
  (12, 'Gota', 'marejo', 9, 0.7, 91, 'laguna', NULL, '2025-02-11'),
  (13, 'Raíz', 'musgario', 60, 6.3, 40, 'bosque', NULL, '2022-12-24');
