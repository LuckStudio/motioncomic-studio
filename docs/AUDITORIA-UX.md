# Auditoría de la experiencia de uso (0.32)

Revisión hecha con el programa abierto, en 1440×900, 1180×820 (tableta) y 390×844 (teléfono), en los modos por pistas, por planos, página y webtoon. Pantallas: inicio, proyecto nuevo, montaje, efectos y audio, exportar, preferencias y ayuda.

## Arreglado

| Dónde | Qué pasaba | Ahora |
|---|---|---|
| Parallax | Había que entender y crear capas agrupadas, y al hacerlo la cámara quedaba quieta | Automático: la pista es la profundidad |
| Importar | Cada botón colocaba las imágenes de una manera; por defecto en la pista más alta | Todos hacen lo mismo y el fondo va a V1 |
| Importar PSD por pistas | Las capas acababan en un plano oculto y no aparecían | Cada capa es un clip en su pista y en su sitio |
| Visor | Al pulsar el personaje se movía la hierba: la zona transparente de un recorte robaba el clic | Se elige lo que se ve bajo el puntero |
| Agrupar y desagrupar | Se perdían posición, tamaño y aspecto | Se conservan |
| Proyecto nuevo | «Crear» quedaba fuera de la pantalla; la marca tapaba el nombre de la opción | Botones siempre visibles; marca a la derecha |
| Proyecto nuevo | «Por planos» era la opción por defecto | «Por pistas · recomendada» |
| Cabeceras de pista | Siete botones diminutos sin nombre | Un «+» con menú y el ojo |
| Barra de la línea de tiempo | El tiempo y el zoom se salían; botones que no servían en ese modo; varios iconos en blanco | Tiempo a la izquierda, lo secundario en «Más herramientas», iconos dibujados |
| Pestañas | Viñetas, Cámara y Rack focus salían por pistas sin servir para nada | Solo cuando hay algo a lo que aplicarlas |
| Propiedades | Sin nada elegido enseñaban un «Plano 1» interno | Enseñan el resumen |
| Recursos | Decía «0 imágenes» con cuatro en el proyecto | Cuenta todas |
| Ayuda y sonidos | Los botones «Empezar» y «Añadir» salían cortados | Se leen enteros |
| Simulador | Al salir de Exportar se quedaba puesto encima del vídeo | Se quita solo |
| Exportar | «Solo el plano actual» por pistas, donde no hay planos; se perdían las tildes en el nombre del archivo | Quitado; se conservan |
| Quitar pista | Podía borrar una pista con textos o grupos y descolocar el resto | Solo si está vacía |
| Clips | Nombres poco legibles | Sobre fondo oscuro |
| Teléfono | «Exportar» cortado; sin nombres de pista | Caben |

## Arreglado en la 0.33

Barra del visor en el teléfono, propiedades del clip demasiado largas, panel Capas repetido por pistas, vistas del inicio, transiciones en el corte y descargas dentro del enlace de Claude.

## Hecho en la 0.34

Las siete propuestas que quedaban: plantillas de escena, efectos en un clip suelto, cortes a la música por pistas, copiar y pegar, curva y pausa del movimiento, congelar un fotograma y una sola pestaña «Proyecto y estilo». Además, toda la biblioteca de sonidos rehecha y tratamiento de sonido por clip.

## Qué conviene mirar después

| Orden | Propuesta | Qué aporta |
|---|---|---|
| 1 | **Escuchar la biblioteca** y apuntar qué sonidos no convencen | Aquí solo se han podido medir, no oír |
| 2 | **Animar el volumen** de un clip con puntos en la línea de tiempo | Subidas y bajadas de música sin cortar |
| 3 | **Velocidad variable** en vídeo (cámara lenta con curva) | Muy usado en CapCut junto a congelar |
| 4 | **Miniatura** en las plantillas de escena | Reconocerlas de un vistazo |
