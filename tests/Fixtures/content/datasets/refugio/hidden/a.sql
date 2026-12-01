-- Edge case: no creature has a nickname.
INSERT INTO especies VALUES
  ('musgolin', 'Musgolín', 'planta', 'herbívora', '/criaturas/musgolin.svg'),
  ('gotalina', 'Gotalina', 'agua', 'luz', '/criaturas/gotalina.svg');
INSERT INTO criaturas VALUES
  (11, 'Liquen', 'musgolin', 5, 2.5, 88, 'bosque', NULL, '2025-02-01'),
  (12, 'Gota', 'gotalina', 9, 0.7, 91, 'laguna', NULL, '2025-02-11'),
  (13, 'Raíz', 'musgolin', 60, 6.3, 40, 'bosque', NULL, '2022-12-24');
