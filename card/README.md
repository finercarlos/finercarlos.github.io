# Contact card

Tarjeta de visita web con estilo liquid glass, efecto 3D con el cursor o con el giroscopio del móvil, QR en la cara trasera y botón para guardar el contacto (.vcf).

## Editar tus datos

Todo está en **`config.js`**: nombre, cargo, empresa, foto y contactos.

- **Foto:** guárdala como `assets/foto.jpg`, cuadrada, de unos 600×600 px y menos de 200 KB. Se incluye en el contacto que se descarga.
- **url:** la dirección pública de la tarjeta, que es la que abre el QR. Ejemplo: `https://finercarlos.github.io/card/`

## Probar en local

```bash
python3 -m http.server 5178
```

Abre http://localhost:5178

## Publicar

La tarjeta vive en la carpeta `card/` del repositorio `finercarlos.github.io`. Todo lo que se sube a la rama `main` se publica solo en https://finercarlos.github.io/card/ en uno o dos minutos.

## Icono en el iPhone

En Safari: **Compartir → Añadir a pantalla de inicio**. Aparece con el nombre **card** y el icono `assets/apple-touch-icon.png` (180×180). El nombre se cambia en `index.html` (`apple-mobile-web-app-title`) y en `manifest.webmanifest`.

## Vista previa al compartir

`assets/og-image.jpg` (1200×630) es la imagen que sale al mandar el enlace por WhatsApp, LinkedIn o correo. Si cambias tus datos, hay que volver a sacarla. WhatsApp y LinkedIn guardan la vista previa unos días; para forzar la nueva en LinkedIn usa su Post Inspector.

## Sin conexión

`sw.js` guarda la tarjeta en el móvil la primera vez que se abre. Con internet siempre se carga la última versión; sin internet se abre la copia guardada. Si añades archivos nuevos, ponlos en la lista `FILES` de `sw.js`.

## Archivos

| Archivo      | Qué hace                                                  |
|--------------|-----------------------------------------------------------|
| `config.js`  | Tus datos                                                 |
| `index.html` | Estructura de la página                                   |
| `styles.css` | Cristal, cromados, fondo y puntos                         |
| `app.js`     | Efecto 3D, giro, QR, vCard, compartir y refracción (Chrome) |
| `sw.js`      | Funcionamiento sin conexión                               |
| `vendor/`    | Generador de QR (qrcode-generator 1.4.4, licencia MIT)    |
| `assets/fonts/` | Letra Inter (licencia SIL OFL)                         |
