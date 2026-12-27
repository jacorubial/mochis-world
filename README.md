# Mochi's World

Agenda personal en español rioplatense. Se instala desde el navegador y funciona sin internet.

- **Los datos no están en este repositorio.** Cada persona los guarda solo en su propio aparato.
- No tiene servidor, cuentas ni seguimiento.

## Instalarla en el iPhone
1. Abrir la página en **Safari**, con internet.
2. Tocar **Compartir** y después **Agregar a inicio**.
3. Abrirla desde el ícono nuevo y recién ahí cargar las cosas.

## Archivos
- `index.html`: la app.
- `local.js`: guardado en el aparato, copias de seguridad y el que ordena el texto.
- `sw.js`: hace que abra sin internet. Al cambiar algo, subir el número de `VERSION`.
- `musica.mp3`: melodía original hecha para esta app.
- `fonts/`: Instrument Sans y Libre Caslon Display, con licencia SIL OFL.

## Sonidos para meditar
Grabaciones tomadas del programa [Blanket](https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md), recortadas, niveladas y preparadas para repetirse.

| Archivo | Autor | Licencia |
|---|---|---|
| olas | [Luftrum](https://freesound.org/people/Luftrum/sounds/48412/), edición de Porrumentzio | CC BY |
| lluvia | [alex36917](https://freesound.org/people/alex36917/sounds/524605/), edición de Porrumentzio | CC BY |
| tormenta | [Digifish music](https://freesound.org/people/digifishmusic/sounds/41739/), edición de Porrumentzio | CC BY |
| arroyo | [gluckose](https://freesound.org/people/gluckose/sounds/333987/) | CC0 |
| viento | [felix.blume](https://freesound.org/people/felix.blume/sounds/217506/), edición de Porrumentzio | CC0 |
| pajaros | [kvgarlic](https://freesound.org/people/kvgarlic/sounds/156826/), edición de Porrumentzio | CC0 |
| fogata | [ezwa](https://soundbible.com/1543-Fireplace.html) | Dominio público |
| noche | [Lisa Redfern](https://soundbible.com/2083-Crickets-Chirping-At-Night.html) | Dominio público |

Los cuencos, las ondas y los ruidos los genera la app.

## Avisos
Una app web cerrada no puede avisar sola: alguien tiene que mandarle el aviso. `avisos.js` usa [ntfy.sh](https://ntfy.sh), gratuito y de código abierto.
El texto se cifra en el aparato (AES-GCM) y la clave no sale de ahí. ntfy ve la hora del aviso, la dirección IP y la suscripción del navegador, no el contenido.
Programa hasta 3 días por adelantado y se renueva cada vez que se abre la app. En el iPhone hace falta iOS 16.4 o más nuevo y tenerla agregada a inicio.
