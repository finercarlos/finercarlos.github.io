# finercarlos.github.io

Dos apps web (PWA) sin compilación ni dependencias que instalar: `card/` (tarjeta de visita, ver `card/README.md`) y `entrenos/` (diario de atletismo y gimnasio). La interfaz, los comentarios y las respuestas van en español.

## Comprobar

- `bash tests/check.sh` compara cómo se entienden los mensajes del entrenador (`tests/fixtures`) con `tests/expected.txt`. Solo cubre `parser.js` y `gym-parser.js`: si tocas cualquier otra cosa, pruébala en el navegador a tamaño de móvil.
- Para verlo en local: `python3 -m http.server 5178` desde la raíz.
- Si cambias el analizador a propósito, regenera con `node tests/show.js > tests/expected.txt` y revisa el diff línea a línea: cada cambio tiene que ser una mejora buscada.

## Publicar

- Lo que llega a `main` se publica solo en GitHub Pages en uno o dos minutos. No hay entorno de pruebas.
- Al cambiar **entrenos**, sube el número de versión en todos estos sitios: `VERSION` en `app.js`, los `?v=` de `index.html`, y `CACHE` y los `?v=` de `ASSETS` en `sw.js`.
- Al cambiar **card**, sube `CACHE` en `card/sw.js`.

## Cosas que no se ven en el código

- Todas las apps de `finercarlos.github.io` (también `/portfolio`, `/envios`, `/ver-juntos`, `/nike-air-hotel`, que viven en otros repositorios) comparten origen: el mismo `localStorage` y la misma caché. Usa claves con el prefijo de la app, y un service worker solo debe borrar cachés con su propio prefijo, como hace `card/sw.js`.
- Los datos de entrenos viven solo en el `localStorage` del móvil. Las claves `entrenos.*.v1` contienen meses de entrenamientos reales: no las renombres ni cambies su formato sin migrar lo que ya hay.
- La clave de la API de Anthropic la escribe el usuario y se guarda en el móvil. No puede salir en copias exportadas, registros ni commits.
- El repositorio es público: nada de teléfonos, claves ni datos personales nuevos.

## Cuánto comprobar

- Ejecuta las pruebas de lo que hayas cambiado una vez, y `tests/check.sh` al final.
- No compares versiones, midas rendimiento ni repitas pruebas que ya pasan si no se pide.
- Haz lo que se ha pedido. Si ves otra cosa que merezca la pena, apúntala al final y no la toques.
- En lo arriesgado (formato de los datos guardados, copias de seguridad, service workers) comprueba todo lo que haga falta.
- En cambios visuales, mira capturas de móvil y escritorio, en claro y en oscuro, y corrige lo peor antes de darlo por terminado: dos rondas como máximo.
