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

## Qué conviene mejorar o ampliar después

| Orden | Propuesta | Qué aporta |
|---|---|---|
| 1 | **Plantillas de escena**: guardar una escena (pistas, movimiento, transición, textos) y rellenarla con otras ilustraciones | Montar un capítulo repitiendo tu forma de trabajar |
| 2 | **Efectos directamente sobre un clip suelto** por pistas; hoy hay que agruparlo o usar una capa de ajuste | Un paso menos en algo muy habitual |
| 3 | **Ajustar los cortes a la música**: llevar los cortes a los pulsos que ya se marcan con B | Ritmo sin mover clips uno a uno |
| 4 | **Copiar y pegar clips** (Ctrl+C, Ctrl+V), también entre proyectos | Reutilizar escenas; hoy solo se duplica |
| 5 | **Curva y pausa del movimiento** de la escena: arrancar suave o quedarse quieta un momento | Más control del parallax sin fotogramas clave |
| 6 | **Congelar un fotograma** de un vídeo y ponerlo como imagen | Muy usado en CapCut para remarcar un momento |
| 7 | **Unir Estilo, Aspecto y Proyecto** en una sola pestaña | Menos sitios donde buscar un ajuste general |
