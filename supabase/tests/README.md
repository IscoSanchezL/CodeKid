# Pruebas de base de datos

`fase5_acceso.sql` comprueba planes, licencias y horarios (misma mecánica).
`fase2_aislamiento.sql` comprueba el aislamiento entre docentes, familias, instituciones y estudiantes (35 comprobaciones).
Crea usuarios y datos de prueba, simula la sesión de cada uno (`set role authenticated` + claims JWT) y termina con un
`raise exception` que **deshace todo** y muestra el resultado. Se ejecuta con `psql -f` contra una base de pruebas o con
el SQL editor de Supabase. Resultado esperado: todas las líneas empiezan por `OK`.
