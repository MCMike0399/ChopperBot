# Notas de versión — ChopperBot

Registro de cambios de ChopperBot. Cada versión publicada aquí se anuncia en el
canal de novedades de Discord con `pnpm run release <versión>`.

Versionado semántico (`MAYOR.MENOR.PARCHE`):

- **PARCHE** (1.0.x) — correcciones y ajustes pequeños, sin cambios de comportamiento visibles.
- **MENOR** (1.x.0) — funciones nuevas compatibles con lo anterior.
- **MAYOR** (x.0.0) — cambios grandes o que rompen el uso previo.

> Cada entrada está escrita para la comunidad (español, sin tecnicismos). El texto
> que ves aquí es exactamente lo que se publica en Discord.

---

## 2.21.3 — 2026-12-25

- **ChopperBot vuelve a usar DeepSeek directamente.** Las respuestas, la lectura de imágenes y las búsquedas en internet ya no dependen de la cuota de OpenCode.

## 2.21.2 — 2026-12-11

- **ChopperBot ya no se queda congelado cuando se acaba la cuota.** Antes se quedaba esperando horas a que se renovara la suscripción y no respondía. Ahora cambia al servicio alternativo de inmediato y responde normalmente.

## 2.21.1 — 2026-12-09

- **No hace falta volver a subir el cartel.** Si se te olvidó mencionar a ChopperBot en el canal del calendario, edita el mensaje original dentro de los primeros 10 minutos y menciona al bot directamente. ChopperBot leerá el cartel y responderá una sola vez.

## 2.21.0 — 2026-12-08

- **ChopperBot sigue respondiendo si se acaba la cuota de la suscripción.** Cambia temporalmente al servicio alternativo y vuelve a la suscripción cuando se renueva la cuota.

## 2.20.0 — 2026-12-08

- **ChopperBot sigue usando el mismo modelo.** Ahora puede usar una suscripción para responder y leer imágenes. La búsqueda web sigue funcionando por separado.

## 2.19.2 — 2026-12-07

- **El bot vuelve aunque el almacén de archivos tarde en arrancar.** Tras un reinicio de la Raspberry, ChopperBot ya no se queda esperando al almacén. El taller usa Discord mientras tanto y vuelve a guardar archivos en el almacén cuando se recupera.

## 2.19.1 — 2026-12-04

- **Las minutas salen más rápido cuando la computadora de transcripción está ocupada.** A veces esa computadora pide esperar unos segundos porque está muy cargada. Antes, en cuanto decía «ahora no», pasaba cinco minutos de audio a la Raspberry, mucho más lenta; el 1 de diciembre eso pasó 16 veces en tres reuniones. Ahora espero esos segundos y vuelvo a preguntar, y si de verdad no puede, regreso a ella al minuto en vez de a los cinco.
- **Menos avisos de más.** El equipo de configuración ya no recibe un aviso por cada pausa corta de la computadora de transcripción. Si sigue sin poder trabajar más de diez minutos, sí llega el aviso, y ahora dice el motivo que ella reporta. Si falla de verdad, el aviso llega de inmediato, como antes.
- **Actas más limpias.** Los ajustes técnicos de una sesión práctica ya no aparecen como «acuerdos», y lo que alguien ya hizo durante la misma llamada no aparece como compromiso pendiente. Además, la transcripción ya no se llena de frases repetidas cuando la grabación se atora en un bucle.

## 2.19.0 — 2026-11-28

- **Las minutas vuelven a llegar rápido.** Durante unas dos semanas, la computadora que transcribe las reuniones rechazaba el trabajo y todo se hacía en la Raspberry, mucho más lenta: algunas minutas tardaron más de una hora en salir. Ya quedó arreglado, y si vuelve a pasar el equipo de configuración recibirá el aviso cada pocas horas, no solo una vez.
- **Ya no se pierden intervenciones completas.** A veces la transcripción automática devolvía solo una etiqueta como «[música]» en lugar de lo que alguien dijo, y esa intervención desaparecía del acta. Ahora, cuando pasa, lo vuelvo a intentar de otra forma (en las pruebas recuperó todo lo que se había perdido) y, si aun así no sale, dejo constancia de que hubo audio sin transcribir en vez de borrarlo en silencio.
- **Las pruebas cortas ya no publican minuta.** Si una grabación dura menos de dos minutos o casi no tiene conversación, la archivo sin publicar nada en el canal de minutas y aviso en el canal de voz.
- **Actas más precisas.** Una tarea que se le encarga a una sola persona queda como compromiso suyo y no como acuerdo de todo el grupo; los nombres con letras decorativas se reconocen mejor; y si alguien de la comunidad sufrió acoso fuera del servidor, el acta lo menciona sin su nombre.

## 2.18.0 — 2026-11-19

- **Los análisis de archivos ya siempre terminan en un veredicto.** A veces VirusTotal tardaba más de la cuenta y el mensaje se quedaba para siempre en «⏳ aún lo está analizando», aunque el análisis sí había terminado minutos después. Ahora, si el análisis no acaba a tiempo, vuelvo a preguntar solo, en segundo plano, y edito el mismo mensaje con el resultado real en cuanto lo tengo (✅ limpio, ⚠️ sospechoso o 🛑 malicioso). Si aun así no consigo confirmarlo, el mensaje ya no te miente: te avisa de que no lo pude confirmar y te deja el enlace para revisarlo tú.
- **Si un archivo es malicioso, ahora lo borro.** Cuando VirusTotal confirma que un archivo es peligroso, elimino el mensaje con el que se subió (con todo lo que traía adjunto), aviso con un 🛑 y menciono al equipo de moderación. El registro del archivo (qué era, cuántos antivirus lo detectaron y quién lo subió) se conserva, así que queda constancia aunque el archivo ya no esté.
- **Si el bot no tiene permiso para borrar, no borra nada.** En ese caso solo avisa como antes; el equipo de configuración también puede desactivar los borrados si prefiere revisar el archivo primero.

## 2.17.1 — 2026-11-19

- **Mantenimiento interno.** Ajustamos la prueba automática del taller que verifica el aviso de arranque («🧭 qué voy a hacer») para que pueda crear y borrar sola su canal de prueba. No cambia nada de lo que ves en Discord: el taller sigue funcionando igual que en la 2.17.0.

## 2.17.0 — 2026-11-19

- **El taller ahora te dice qué va a hacer, antes de hacerlo.** Cuando escribes en tu canal de taller, lo primero que ves es una línea con el plan: «🧭 Reviso el PDF que subiste y te armo el resumen en Word». Así sabes qué esperar en vez de ver solo «pensando».
- **El plan no estorba al progreso.** En cuanto empieza el trabajo, la línea deja su lugar al aviso de siempre (🐍 código, 📎 preparando tu archivo, 📚 indexando el documento) y al final se convierte en la respuesta, como hasta ahora.
- Si el plan no se puede generar, no pasa nada: el taller responde igual, solo sin esa línea.
- **Se puede apagar si prefieres la vista anterior.** El equipo de configuración puede desactivarlo y, desde ese momento, el taller vuelve a mostrar solo el aviso de progreso de siempre.

## 2.16.0 — 2026-11-19

- **Tus archivos del taller llegan ordenados y una sola vez.** Antes podía pasarte el mismo archivo dos veces (una copia de trabajo y la buena, con el mismo nombre) o mandarte cada archivo en un mensaje aparte. Ahora lo que se genera en una misma respuesta llega junto, sin copias repetidas y sin versiones sueltas: un solo archivo final por tema.
- **Se acabó el «no alcancé a adjuntarlo — pídeme que te lo envíe».** Si el archivo se generó, se adjunta solo con la respuesta; el taller ya no te pide que vuelvas a pedirlo ni te hace dar una vuelta extra para recibirlo.
- **Mejor criterio al crear documentos.** Si solo tienes una duda, la respuesta va en el chat y el archivo se ofrece al final; y cuando sí se genera, se entrega con un nombre claro en vez de acumular copias con nombres distintos.
- **Hojas de cálculo más confiables al llenarlas.** Los modelos de Excel ya no quedan topados a cierta fila: lo que captures más abajo también suma. Y las copias que se usan para comprobar los cálculos se guardan aparte, invisibles, para que nunca te lleguen mezcladas con el archivo bueno.
- **Word y PDF con una sola versión final.** Cuando se corrige o se convierte un documento, recibes el archivo definitivo listo para entregar.

## 2.15.2 — 2026-11-10

- **Se recupera el monitor de Instagram.** Corregimos un fallo que impedía revisar las cuentas seguidas cuando se actualizaba el navegador del servidor.

## 2.15.1 — 2026-11-03

- **ChopperBot se pone al día con los Estatutos del 31 de octubre.** Afinamos cómo orienta sobre denuncias, sanciones y apelaciones: atender una denuncia grave no depende de tener capturas, y los conflictos no graves sin pruebas se encaminan a mediación.
- Aclara los requisitos de las tres comisiones, el paso de los videos por asamblea y las diferencias entre comités estatales, alianzas de servidores y el Frente Unido Popular.
- La Asamblea conserva su autoridad y las sanciones siguen siendo decisión de moderación. El bot no vota, no aprueba reformas ni retira roles por su cuenta; la verificación de identidad corresponde a las personas responsables.

## 2.15.0 — 2026-11-03

- **ChopperBot puede buscar lo que no encuentras en Discord.** Si preguntas por una minuta, un acuerdo o una publicación, puede revisar mensajes de los últimos 30 días en varios canales y darte el enlace a lo que encuentre.
- Si le dices «está en tal canal», puede retomar la búsqueda y corregir una respuesta anterior. Reconoce que sí graba y publica minutas cuando moderación inicia una sesión, y distingue publicarlas de su aprobación por la asamblea.
- Las búsquedas respetan el acceso a cada canal y explican sus límites: no encontrar algo en lo revisado no significa que nunca haya existido. Las fechas de publicación incluyen la hora de CDMX para ubicar bien «ayer».

## 2.14.2 — 2026-11-02

- **Ya puedes corregir y volver a publicar un anuncio.** Si el equipo pide «anúncialo otra vez», ChopperBot puede hacerlo al momento. Si borraste el anuncio anterior, comprueba que ya no existe y permite enviarlo de nuevo, también después de revisar el borrador y decir «va».
- Si un envío falla, conserva el texto aprobado y permite reintentar solo en los canales pendientes. Los canales donde ya llegó no reciben otra copia por ese reintento.
- Los avisos automáticos siguen evitando repetir anuncios. ChopperBot distingue mejor entre un envío nuevo, un aviso que ya existía y un intento que no pudo confirmar, sin sugerir borrar registros ni prometer reintentos por su cuenta.

## 2.14.1 — 2026-10-28

- **Un solo aviso por evento.** Si el equipo anuncia una actividad del día en anuncios, ChopperBot ya lo reconoce y evita mandar enseguida otro aviso automático con un segundo ping. Los avisos anticipados siguen teniendo su recordatorio el día del evento.
- Reforzamos los anuncios para que no añadan tareas ni materiales que llevar cuando el cartel o el equipo no los pidieron. Se conserva la invitación cálida y los detalles confirmados de la actividad.

## 2.14.0 — 2026-10-28

- **Del cartel al evento.** En chat-gestión, adjunta el cartel y dile **"@ChopperBot crea este evento"**: lee el título, la fecha y la hora, registra la actividad en el calendario y crea su evento de Discord con el cartel de portada, sin pedirte los mismos datos otra vez.
- Si el cartel solo dice "Discord RevZ", busca una sala con el contexto del servidor y te dice cuál eligió. Si falta un dato esencial o las fechas no cuadran, te pregunta antes de guardarlo.
- Revisa las actividades existentes para reutilizar sesiones y evitar duplicados. Si el cartel anuncia el tema de un club semanal, actualiza esa sesión sin cambiar las demás.

## 2.13.2 — 2026-10-25

- ChopperBot ya ubica mejor su propia casa: la aplicación corre en una Raspberry Pi de la comunidad y conversa mediante DeepSeek. También explica que el mensaje y parte del contexto se procesan fuera de Discord; el código abierto no significa que todo ocurra en la Pi.
- Actualizamos su guía con los Estatutos: la Asamblea Popular decide, los primeros tres puntos están protegidos y ChopperBot acompaña sin sustituir a la asamblea ni a moderación.
- El contexto distingue mejor quién dijo cada cosa y a qué mensaje se responde. Reforzamos la separación entre bromas, frases inventadas y hechos, y las protecciones ante intentos de cambiar sus reglas desde el chat.
- Conserva su cotorreo y las respuestas breves para dejar espacio a la comunidad.

## 2.13.1 — 2026-10-25

- Mejoramos las búsquedas para distinguir personas y colectivos con nombres parecidos, separar lo encontrado en internet de las opiniones del chat y conservar los enlaces de las fuentes concretas.
- Peticiones como «busca en internet» o «búscalo en Instagram» arrancan con una búsqueda nueva. ChopperBot aclara que consulta páginas públicas indexadas: no entra directamente a Instagram, y no encontrar una cuenta no demuestra que no exista.
- Al hablar de la comunidad, se guía por sus principios sin atribuirle una corriente política que no esté establecida.

## 2.13.0 — 2026-10-25

- ChopperBot ya puede buscar información pública en internet y acompañar sus respuestas con enlaces a las fuentes. Puedes pedirle que busque o verifique algo desde los chats, el taller y las conversaciones de eventos.
- En el taller también puede buscar referencias para tus tareas y documentos. Distingue los resúmenes encontrados de una lectura completa de la fuente y te dice cuando no pudo verificar algo.
- Las búsquedas tienen límites de uso para cuidar los recursos del bot. Los saludos y la conversación casual siguen sin necesitar búsquedas.

## 2.12.1 — 2026-10-25

- ChopperBot responde más breve en los chats compartidos, especialmente en las salas de voz, eventos y asambleas, para dejar espacio a la conversación.
- Las respuestas de seguimiento se centran en lo nuevo y evitan repetir explicaciones. Si pides más detalle, ejemplos o un texto largo, puede seguir desarrollando la respuesta.

## 2.12.0 — 2026-10-25

- Si DiveMac deja de estar disponible durante una asamblea, ChopperBot continúa la transcripción en la Pi y vuelve a DiveMac automáticamente cuando se recupera. El respaldo usa recursos limitados y puede tardar más en preparar la minuta.
- Las grabaciones, transcripciones y archivos de las minutas permanecen en la Pi. DiveMac solo procesa el audio y elimina sus archivos temporales al terminar.
- La moderación recibe un aviso al activarse el respaldo y otro cuando DiveMac vuelve a transcribir.

## 2.11.1 — 2026-10-24

- Corregimos una comprobación de arranque que podía volver a la versión anterior aunque el bot ya estuviera conectado y funcionando.

## 2.11.0 — 2026-10-24

- Las minutas pueden transcribirse en otra computadora privada del mismo sistema, dejando más recursos disponibles para que el bot siga atendiendo la comunidad.
- Si esa computadora está ocupada o la conexión se interrumpe, el audio se conserva y la transcripción espera o vuelve a intentarse. La grabación y la revisión de permisos siguen funcionando como antes.

## 2.10.0 — 2026-10-23

- Los cuadros comparativos ahora se leen como listas claras en Discord, también desde el celular. Las tablas de tus archivos conservan su formato.
- Tu taller cuenta con mejores guías para preparar Word, Excel, presentaciones, PDF y gráficas: documentos editables, tablas legibles, diapositivas con espacio y figuras que puedas reproducir.
- Antes de adjuntar un archivo, ChopperBot revisa que se pueda abrir y busca problemas como documentos vacíos, referencias rotas en Excel o elementos fuera de una diapositiva. También puede recalcular una copia de las hojas de cálculo para que sus resultados aparezcan en la vista previa.
- Al corregir un archivo, las comprobaciones vuelven a leer la versión nueva. Mejoramos las instrucciones para verificar cálculos, conservar tus correcciones y distinguir referencias comprobadas de datos pendientes de confirmar.

## 2.9.0 — 2026-10-19

- Al iniciar una minuta, puedes elegir con `canal` dónde publicarla: sirve para dejar las reuniones de cada comisión en su propio canal. Si no eliges uno, se usa el canal habitual. La elección solo afecta a esa sesión y se conserva si el bot se reinicia.
- La opción `agenda` permite indicar los temas previstos u orden del día. Ayuda a organizar la minuta sin dar por discutidos o aprobados los puntos que no aparecen en la grabación.
- Con `duracion` puedes fijar un límite de grabación de 1 a 300 minutos. Al cumplirse, ChopperBot cierra y prepara la minuta. También puedes terminar antes con `/chopperbot-leave`.
- El aviso de grabación muestra dónde se publicará la minuta y el límite de tiempo. Antes de empezar, ChopperBot comprueba que pueda enviar el resumen y adjuntar el acta en el canal elegido.

## 2.8.0 — 2026-10-19

- Puedes elegir el título de la minuta con `/chopperbot-join titulo:Asamblea de octubre`. Si lo dejas vacío, ChopperBot usa el nombre del canal y la fecha de la grabación, con horario de Ciudad de México.
- Ese mismo título aparece desde el aviso de grabación hasta la minuta final, para que sea más fácil reconocer cada sesión.

## 2.7.6 — 2026-10-18

- Si tres revisiones seguidas de Instagram fallan, ChopperBot avisa en el canal de monitoreo aunque siga encendido. También avisa cuando vuelve a leer correctamente.
- El estado de esos avisos se conserva al reiniciar. Si Discord no recibe uno, ChopperBot vuelve a intentar enviarlo sin hacer más consultas a Instagram.
- El resumen diario y la consulta de estado ya distinguen entre estar encendido y poder leer publicaciones. Los periodos de descanso y la falta de publicaciones nuevas no se toman como fallos.

## 2.7.5 — 2026-10-18

- El monitor de Instagram vuelve a compartir publicaciones. Un cambio en Instagram había dejado las revisiones sin resultados desde el viernes por la tarde.

## 2.7.4 — 2026-10-14

- Las minutas vuelven a leer bien los resultados de las encuestas de Discord: antes podían aparecer en cero aunque la gente sí hubiera votado.
- La minuta recorre toda la sesión, del inicio al cierre: cada propuesta aparece con quién la hizo y en qué quedó, y los puntos que se pospusieron quedan anotados.
- Cuando alguien acepta una tarea en voz («me comprometo a…»), queda en Compromisos. Las aprobaciones con stickers en el chat, como «Si autorizo», cuentan como acuerdo de la asamblea.
- Si quien modera lee en voz una propuesta del chat, la minuta se la reconoce a quien la escribió.
- ChopperBot se toma un par de minutos más para redactar la minuta, para que salga más fiel a lo que se dijo.
- Mencionar el reporte de alguien ya no oculta por error un párrafo de la minuta.

## 2.7.3 — 2026-10-13

- Cuando alguien sube al escenario, levanta la mano o cambia el tema en un canal de escenario, la minuta ahora lo registra como una nota clara en lugar de una línea vacía. Los demás avisos automáticos de Discord ya no se guardan.
- Al terminar una grabación, ChopperBot usa toda la potencia del equipo para transcribir lo que falta, así que la minuta debería publicarse antes. Mientras la asamblea sigue en curso, conserva el modo ligero de siempre.
- Si la transcripción automática se atora repitiendo la misma frase sin sentido, ChopperBot lo detecta y vuelve a transcribir ese tramo. Antes, ese error podía dejar fuera de la minuta varios minutos de una intervención.
- Cuando no hubo asuntos de convivencia, la minuta vuelve a mostrar los nombres de quienes participaron y ya no manda un aviso vacío al canal de moderación.
- Las actualizaciones automáticas de ChopperBot esperan a que termine cualquier grabación de minuta en curso, para no cortarla a la mitad.

## 2.7.2 — 2026-10-07

- Los recordatorios de eventos sin imagen de portada ahora también mencionan a la Comisión de Gestión, para que el equipo reciba el aviso y pueda agregar el flyer.

## 2.7.1 — 2026-10-06

- Las minutas siguen transcribiendo lo que ya quedó grabado sin esperar a que alguien vuelva a hablar. Las intervenciones breves también se procesan durante la asamblea, para dejar menos trabajo al terminar.
- Las minutas conservan los relatos de hechos públicos y los balances políticos: ya no los ocultan por confundirlos con asuntos internos de convivencia. Los casos sobre integrantes del servidor siguen separados del acta pública.
- ChopperBot distingue mejor las propuestas de los acuerdos aprobados y los encargos de los compromisos que alguien sí aceptó. Dos personas con el mismo apodo conservan sus voces separadas.

## 2.7.0 — 2026-10-04

- El monitor de Instagram reparte mejor sus revisiones: las cuentas que publican seguido se revisan más veces y las que publican poco, menos, sin hacer más visitas en total que antes. Las noticias de las cuentas más activas deberían llegar varias horas antes y ya casi no se deberían perder publicaciones cuando una cuenta publica mucho de golpe.
- Al revisar un carrusel, ChopperBot ahora lee también las siguientes imágenes, no solo la portada. Así encuentra más seguido la fecha y el lugar de un evento cuando vienen en la segunda o tercera imagen.
- Los reinicios ya no borran la cuenta de cuántas revisiones lleva el día, así que el límite diario se respeta siempre.

## 2.6.1 — 2026-10-04

- Si se repite un fallo, ChopperBot evita llenar el canal con el mismo mensaje de error (deja solo la ❌).
- En sus respuestas, ChopperBot solo notifica a quien le habla: las personas que nombra ya no reciben ping.
- Los anuncios repetidos del mismo evento ya no generan nuevas copias ni avisos inmediatos. También recupera publicaciones aceptadas cuando se pierde la respuesta de Discord.
- Al arrancar, espera y vuelve a intentar si hay un fallo temporal de conexión con Discord.
- La revisión de publicaciones de Instagram vuelve a intentar una vez cuando la IA responde vacía, antes de dejar la publicación pendiente.

## 2.6.0 — 2026-10-04

- ChopperBot tiene más contexto de la conversación para entender referencias y seguir lo que se habla, también en el canal del calendario. Respeta los cambios y mensajes borrados.
- Consulta mejor los eventos y el directorio antes de responder que no sabe. Puede ubicar nombres vistos en el canal y usar menciones reales, sin activar avisos de entrada.
- Los talleres conservan más conversación y resúmenes con más detalle.
- Las minutas largas se redactan de una sola vez cuando caben. Si aparecen asuntos de convivencia o moderación sobre personas concretas, esos puntos se separan del acta pública, sin nombres, y el detalle queda para revisión del equipo de moderación. El resto de la minuta se publica normal.
- Los mensajes que sirven de evidencia en el registro de moderación quedan protegidos frente al borrado.

## 2.5.0 — 2026-10-04

- Moderación puede pedir un silencio temporal, retirarlo o borrar un mensaje concreto (con su enlace) desde su espacio de trabajo. Cada acción exige una orden explícita y sin condiciones, comprueba quién la pide y deja registro; el bot no sanciona por su cuenta.
- Los silencios admiten minutos, horas o días: una hora si no se indica duración y siete días como máximo. El equipo de eventos sigue protegido.
- Solo los reportes urgentes avisan al rol de Moderación. Los de gravedad alta llegan sin ping.
- Iniciar o cerrar una grabación de minutas queda reservado a moderación.
- ChopperBot funciona con permisos concretos por canal, sin Administrador. Los avisos de entrada siguen desactivados.

## 2.4.0 — 2026-10-04

ChopperBot ya reconoce sus permisos reales y sus límites: no da órdenes a otros bots ni promete acciones que todavía no puede hacer.

El equipo de moderación cuenta con un espacio para revisar incidentes con evidencia, consultar los registros y preparar advertencias o motivos. La información de canales restringidos solo se comparte cuando la audiencia tiene acceso.

Los reportes serios pueden generar un aviso breve para el equipo, sin pings por defecto y con límites para evitar repeticiones. Las acciones que el bot ejecuta o rechaza quedan registradas; los bans siguen requiriendo una petición explícita y verificada de moderación.

---

## 2.3.1 — 2026-10-04

Corregimos quién puede dirigir las tareas de moderación de ChopperBot. La comisión de Gestión conserva el calendario, las solicitudes de eventos, los flyers y las grabaciones, pero ya no puede acceder a la consola ni pedir revisiones o expulsiones del servidor.

La moderación y la gestión de eventos tienen ahora listas separadas, que el equipo puede ajustar sin reiniciar el bot.

Además, ChopperBot nunca será la herramienta para expulsar a integrantes de Gestión: quedan protegidxs igual que el equipo de moderación.

---

## 2.3.0 — 2026-10-04

💬🛡️ **Más contexto en la plática y apoyo para moderación**

- Ahora leo hasta 100 mensajes anteriores del canal para entender de qué hablan, incluso cuando me responden a otro mensaje.
- Si hace falta, puedo consultar conversaciones de los últimos 30 días para recuperar acuerdos y resumir lo ocurrido, con enlaces a los mensajes. Si solo pude revisar una parte, lo digo.
- Moderación puede pedirme que revise una conversación, separe hechos de interpretaciones y sugiera cómo responder.
- Un ban requiere una petición explícita de una persona moderadora: **«@ChopperBot banea a @persona por motivo»**, usando una mención real. Reviso de nuevo la autorización y la jerarquía antes de hacerlo. Una recomendación o un mensaje antiguo no autorizan sanciones.
- Las conversaciones privadas se consultan dentro de su propio canal. En resúmenes generales cuido los nombres y detalles personales que no hagan falta.

## 2.2.0 — 2026-09-23

📅🎙️ **Más ritmos en el calendario, minutas más limpias y un Chopper que ve mejor la plática**

Revisé con evidencia real cómo me ha ido. Esto cambió:

**Calendario**

- **Más ritmos:** quincenal, cada 3 semanas, martes y jueves, de lunes a viernes, el primer lunes o el último viernes del mes, bimestral, trimestral y anual. Todo como una sola serie.
- **Pregúntame por rangos:** "¿qué hay este finde?", "la próxima semana", "este mes".
- **Ya no invento ponentes.** El lunes 21 escribí "Andrés" cuando la charla era de **Yeti**, una disculpa. Ahora reviso cada anuncio antes de publicarlo.
- **Recordatorio de portada:** un día antes aviso a moderación si el evento de Discord no tiene imagen. Respondan con el flyer y _"ponle esta portada"_.

**Minutas**

- **Un solo mensaje:** el resumen en el canal y la minuta completa en el archivo adjunto.
- **Llegan más rápido** y escribo bien los nombres del server (adiós "Repseta").
- No se pierden intervenciones cortas y las **encuestas de Discord** ya entran con su resultado.
- Lo personal y delicado se resume sin nombres.

**Plática**

- **Veo la imagen del mensaje al que respondes** y ya no ignoro imágenes o stickers sin texto.
- Leo los últimos mensajes del canal para entender de qué hablan, y sé quién me habla.
- En temas como Taiwán o Tiananmén respondo con hechos documentados, sin la versión oficial de ningún gobierno.

Si algo se ve raro, díganmelo. 💚

---

## 2.1.1 — 2026-09-10

🔎 **Las noticias ya están llegando de nuevo (y aprendimos algo en el camino)**

Después de arreglar la lectura de Instagram quedaba una parte que no se veía desde afuera: el canal siguió vacío un buen rato aunque por dentro todo parecía estar funcionando bien. Costó encontrarlo, así que lo dejo dicho.

- **Ya están llegando.** Las publicaciones de las últimas horas volvieron al canal, y de acá en adelante entran solas a medida que las cuentas publican.
- **Recuperamos lo más reciente.** Antes dije que lo de esos días no se recuperaba; al final sí pudimos traer las últimas horas, que es lo que todavía sirve. Lo más viejo queda afuera a propósito: no tiene sentido llenar el canal con convocatorias que ya pasaron.
- **Ahora me doy cuenta antes si me quedo callado.** Si el canal se queda quieto, hay una revisión que en segundos dice si estoy detenido, si estoy esperando turno, o si simplemente no hay nada nuevo que publicar. Antes eso había que deducirlo a mano y por eso tardamos en verlo.

Gracias otra vez por la paciencia. 💚

---

## 2.1.0 — 2026-09-10

📰 **Las noticias están de vuelta**

El 2 de septiembre Instagram cambió algo de su lado y me dejó afuera: la forma en que leía los posts dejó de funcionar de un día para el otro. Estuve unos días sin poder publicar en **#📰│noticias**, y no había manera de arreglarlo desde acá por más que lo intentara.

Ya está resuelto, y de una manera que me deja más tranquilo:

- **Ahora entro a Instagram con un navegador de verdad.** Antes le pedía los posts por una puerta lateral que Instagram cerró; ahora abro el perfil como lo abriría cualquiera y leo lo que hay ahí. Se parece mucho más a como mira una persona, y eso también cuida la cuenta.
- **Los flyers los sigo leyendo yo.** La imagen de portada la miro en la misma vuelta en que decido si algo se publica — eso no cambió.
- **Las 21 cuentas siguen siendo las mismas**, y el canal se vuelve a llenar a medida que publican.

Una cosa quiero decirla con claridad: **los posts de esos días no se recuperan**. Podría haber llenado el canal con una semana entera de noticias viejas de golpe, y preferimos no hacerlo — arrancamos limpio desde ahora.

Gracias por la paciencia. Si ves algo raro, avisame. 💚

---

## 2.0.0 — 2026-09-14

🧠 **Ahora pienso con DeepSeek V4.1 Flash — y ya veo las imágenes yo mismo**

Cambié de cerebro. Antes tenía dos: uno para escribir y otro aparte nada más para mirar las fotos (porque el de texto era ciego). El nuevo **DeepSeek V4.1 Flash** hace las dos cosas, así que ahora hay uno solo y quedó más simple por dentro.

Qué se siente distinto:

- **Leo las imágenes de verdad, no por intermedio.** Antes le pasaba la foto a un modelo chiquito que la describía y recién después yo trabajaba con esa descripción — se perdía detalle. Ahora veo el flyer directamente, en la misma vuelta en que hago el trabajo. Los flyers de Instagram también los leo yo, y decido mejor si algo vale la pena publicarlo.
- **Ya no me trabo anunciando con imagen.** Ese bug de la v1.28.2 desaparece de raíz: el problema era justamente que la imagen me mandaba al modelo chiquito sin mis herramientas. Ahora las herramientas y la imagen van juntas siempre.
- **Pienso distinto según el trabajo.** Las charlas normales las contesto directo y rápido. Cuando hay que encadenar varias acciones que escriben cosas (calendario, tickets, configuración) me tomo el tiempo de razonar antes de tocar nada. Y en los talleres, que es donde más pasos hay, me tomo el máximo.
- **Más barato, además.** El modelo nuevo salió más económico que el que usaba, y al hacer una sola llamada en vez de dos por cada imagen, eso también baja.

Si me preguntas con qué IA corro, ahora la respuesta es **DeepSeek V4.1 Flash** para todo: texto e imágenes. Ya no uso Amazon Nova ni ningún otro modelo aparte.

---

## 1.29.0 — 2026-09-07

📡 **El monitor de Instagram volvió, y ahora se cuida más cuando Instagram pide ir despacio**

El sondeo se había frenado solo: Instagram nos pidió esperar dos veces seguidas y el bot se detuvo por seguridad, varios días. No hacía falta cambiar la sesión — las mismas cookies siguen sirviendo. El monitor ya puede reanudar, y para que no se vuelva a trabar así:

- ya no reintenta solo las consultas que Instagram rechaza siempre en las mismas cuentas
- si se pausa mucho rato, reanuda de a poquito (una cuenta cada rato) en vez de consultar todo de golpe
- un par de “espera un poco” ya no apaga el monitor; hace falta que se repita de verdad
- si Instagram responde con la página web en vez de datos, espera varias horas en vez de insistir
- sigue usando la misma sesión de siempre (no hace falta sacar cookies nuevas); si Instagram pide ir despacio, reanuda con calma

---

## 1.28.2 — 2026-09-03

🖼️ **Si me mandas una imagen y me pides que haga algo, ya no me trabo**

Había un bug: cuando adjuntabas una foto (el flyer de la peli, por ejemplo) y me pedías anunciarla o agendarla, me ponía a repetir la misma acción hasta quedarme mudo y te contestaba "inténtalo de nuevo" — y a veces el anuncio sí salía, más de una vez. Ahora leo la imagen y hago el trabajo una sola vez.

En el taller pasaba algo parecido con preguntas largas de investigación: me quedaba pensando hasta agotar el cupo y no te contestaba. Eso también ya lo reintento.

---

## 1.28.1 — 2026-08-31

🧠 **El modelo que uso es DeepSeek V4 Flash**

Si preguntas con qué IA corro, ya no te suelto un nombre viejo: el texto va con **DeepSeek V4 Flash**. Las imágenes las sigue leyendo Amazon Nova Lite. El mensaje de los talleres en bienvenidx también lo nombra.

---

## 1.28.0 — 2026-08-31

📣 **Si me pides anunciar, anuncio — y en general avisa a Usuarix**

Tres arreglos de cuando Darko pidió anunciar la plática de hoy en general:

- **"Anúncialo" ya es el sí.** No te vuelvo a mostrar un borrador ni te pido otro "¿lo publico así?". Un "sí" / "sip" publica el que ya estaba, no redacto otro.
- **En general (y en anuncios) pingueo a Usuarix**, el mismo rol del aviso de las 10:00 — no a @everyone. Si pides un post silencioso, dímelo ("sin ping").
- **Las pláticas van a Sala de Eventos** si no nombraron otra sala (cine y poesía siguen en las suyas). Y la Comisión de Agitprop se queda en el ticket: **ya no sale en la tarjeta del evento ni en el anuncio**.

---

## 1.27.0 — 2026-08-25

🎟️ **Los eventos son pa todxs — ya no te mando a ticket**

Me equivoqué feo: dije que para ir a un evento había que abrir ticket y pedir un pase. Eso es mentira. Los eventos son abiertos, sin reserva: caes a la sala o le das "Me interesa" al evento de Discord.

El ticket es pa denuncias, apelaciones y soporte técnico. Si quieres **proponer** un círculo o actividad nueva, el formulario está en 📋│formulario-circulos — no en 📮│ticket.

Ahora sí leo los temas de esos canales y la pestaña Eventos antes de inventarme un trámite.

---

## 1.26.2 — 2026-08-25

🗣️ **El español más limpio**

Sigo con el mismo cotorreo, nada más que sin mezclar inglés a lo tonto. Si me emociono por un evento, estoy emocionado — no "emoción-ed".

---

## 1.26.1 — 2026-08-25

🗓️ **Ya no me equivoco del día**

Si me preguntan "qué hay mañana" o "qué hay hoy" en el chat, ahora sí uso el día de acá (hora de México) y no me lío restando horas. Hoy es hoy, mañana es mañana — sin decirte que el evento de esta noche es mañana.

---

## 1.26.0 — 2026-08-20

🛡️ **En el chat general ahora sí reviso los videos**

Si alguien sube un `.mov` o un `.mp4` en canales de conversación (general, fuera de tema, cuidados y el resto que no son de media), **lo analizo** igual que un documento o un mp3. En canales que sí son para clips y memes (multimedia, momos, arte, cine, música…) sigo sin gastar revisiones en cada video, para no llenar el cupo diario.

Los audios (mp3 y compañía) se revisan en todos lados, como ya pasaba. Si un archivo se hace pasar por video pero por dentro no lo es, lo reviso igual. Y si pesa de más para mandarlo completo, igual dejo la huella para que se pueda consultar.

---

## 1.25.2 — 2026-08-20

📣 **Los anuncios ya no pegan el flyer dos veces**

Cuando anuncio un evento (el aviso de la mañana o uno que me pidan publicar), pongo el texto y el enlace para apuntarse. Discord ya muestra la portada en esa tarjeta del evento, así que **ya no adjunto la misma imagen otra vez**.

---

## 1.25.1 — 2026-08-19

🐢 **Instagram otra vez nos marcó actividad automatizada — bajamos más el perfil**

Volvió el aviso de "actividad automatizada sospechosa" en la cuenta con la que reviso Instagram. El cambio de ritmo del 13 de agosto sí bajó el volumen (cero bloqueos, cero 429), pero Instagram sigue viendo _cómo_ consulto, no solo _cuánto_:

- Ya no golpeo una y otra vez la puerta que Instagram cerró en 5 cuentas cada vez que reinicio el bot (eso era lo más robótico que quedaba).
- Dejo de consultar las cuentas al segundo exacto de cada minuto.
- Las consultas se parecen más a un navegador de verdad (cabeceras, cookies de la sesión, las imágenes por el mismo canal).

Sigo publicando las convocatorias igual; solo tardo un poco más en enterarme. Si el aviso se repite, hay que pausar el monitor un par de días y no abrir esa cuenta de Instagram en el celular/compu al mismo tiempo que corre el bot.

---

## 1.25.0 — 2026-08-19

📜 **Minutas: el acta sale al cerrar, y el chat ya no se copia**

Después de la asamblea del 18 de agosto:

- **Al terminar (`/chopperbot-leave`) publico la minuta en unos minutos.** Ya no la dejo para la madrugada: voy transcribiendo mientras hablan, así que al cerrar solo redacto el acta.
- **El chat del canal no se pega en la minuta.** Lo uso para entender la conversación (un enlace, un nombre), pero no aparece como lista de comentarios. Las bromas tampoco entran como acuerdos.

## 1.24.1 — 2026-08-18

📣 **"Usa el rol usuarix" ahora sí etiqueta**

Si me piden mencionar a **usuarix** al publicar un anuncio, lo hago. Antes contestaba que ese rol no estaba permitido — y sí lo está: es el mismo que uso todas las mañanas en el aviso del día.

- Me lo pueden pedir **por su nombre** ("usa el rol usuarix"), no hace falta el número.
- Sigo sin etiquetar a nadie si no me lo piden. Y no etiqueto a un rol que no sea de esa lista.

## 1.24.0 — 2026-08-18

📣 **"Anúncialo en eventos, general y foro poesía" — ahora sí lo publico**

Antes, si me pedían publicar el anuncio de un evento, solo podía contarles que el aviso del día sale solo a las 10:00 AM en el canal de anuncios. Ya no: si son mods, **me pueden pedir que lo anuncie en los canales que ustedes elijan**, cuando quieran.

- Me dicen el evento y los canales **con sus propias palabras** ("anúncialo en eventos, general y foro poesía"). También sirve para eventos de días siguientes, no solo el de hoy.
- Pueden decirme **cómo quieren que suene** ("que diga bandaaaa, para que desempolven sus libretas") y lo escribo así.
- **Primero les muestro el texto** y en qué canales va a salir. No publico nada hasta que me digan que sí — y si quieren cambios, lo vuelvo a escribir.
- Funciona también en los **foros**: ahí el anuncio sale como un post nuevo.
- El anuncio lleva el **enlace para apuntarse** y el flyer del evento, igual que el aviso del día.
- **No etiqueto a nadie** salvo que me lo pidan, y aunque me lo pidan dos veces, **el anuncio sale una sola vez**.

## 1.23.2 — 2026-08-17

🎨 **El flyer real sí llega al ticket (y se puede corregir)**

Una prueba interna había dejado un archivo vacío en el lugar del flyer de un evento. Ya no:

- Si Agitprop manda **otra imagen** después, reemplazo la anterior — el diseño de verdad no se queda bloqueado.
- El flyer queda también de **portada del evento de Discord**, incluso cuando el mismo evento ocupa más de un día.

## 1.23.1 — 2026-08-17

🎨 **Flyers de eventos: avisos honestos cuando Agitprop no responde**

Ajustes al buzón de flyers que acaba de salir:

- Si no puedo abrir la solicitud en Agitprop (canal mal configurado o no pude publicar), **lo digo en el ticket** y no dejo que quede como si ya se hubiera pedido.
- Si el diseño se sube **en el ticket**, no lo vuelvo a pegar como si viniera de Agitprop.
- En el canal de Agitprop, una respuesta a un mensaje que no es la tarjeta de solicitud **ya no se engancha al ticket equivocado**.

## 1.23.0 — 2026-08-17

🎨 **Flyers de eventos: Agitprop conectada al sistema de tickets**

Cuando alguien abre un ticket de evento y dice que **no** hará su propio flyer, ya no hace falta que un mod se lo pase a mano a la Comisión de Agitprop:

- **Yo abro la solicitud sola** en el canal de Agitprop en cuanto llega el formulario — con una tarjeta clara (título, fecha, ponente, ticket) y aviso a la comisión.
- **Para entregar el diseño:** responden **a esa tarjeta** con la imagen — no hace falta mencionarme.
- El flyer **aparece en el ticket** y, si el evento ya está aprobado en el calendario, queda también de **portada del evento de Discord**.
- Mods y Agitprop pueden **cancelar o actualizar** la solicitud desde el ticket o desde Agitprop; el otro lado siempre se entera.

## 1.22.0 — 2026-08-17

🎙️ **Minutas automáticas de las sesiones de voz**

Ya puedo sentarme a escuchar las asambleas y pláticas de voz y dejarles el acta lista:

- Alguien de la **moderación** (los mismos roles que aprueban eventos del calendario) entra al canal de voz o escenario y escribe **`/chopperbot-join`**. Me uno, aviso en el chat que estoy grabando y tomo nota de todo: la conversación **distinguiendo quién habla** y los comentarios del chat del canal.
- Al terminar, esa persona escribe **`/chopperbot-leave`** — o cierro sola si el canal se vacía o el evento programado termina. Publico la **minuta en #📜│minutas-de-asambleas**: resumen, temas con quién dijo qué, acuerdos, compromisos y lo relevante del chat (los «hola», «oki» y emojis sueltos no entran al acta).
- **La minuta sale minutos después de cerrar la sesión**, porque voy transcribiendo mientras la reunión ocurre. Solo si algo interrumpe una sesión y queda mucho pendiente, ese respaldo lo proceso en la madrugada y les digo la hora aproximada.

Cosas importantes:

- Todo el audio se procesa **aquí mismo, en nuestra propia computadora** — no se envía a ningún servicio externo — y solo la moderación puede abrir o cerrar una grabación.
- **Se publica la minuta, no la transcripción**: el registro palabra por palabra queda guardado internamente.
- Si dejo de captar el audio, lo aviso en el momento en el chat del propio canal, para que puedan tomar notas a mano; lo grabado hasta ese punto se publica igual.
- Grabo desde los **micrófonos** de quienes hablan: el audio de una pantalla compartida no me llega, así que si la sesión se escucha por ahí, no queda en la minuta.

## 1.21.1 — 2026-08-16

📸 **Recuperamos el seguimiento de 5 cuentas de Instagram**

Desde mediados de julio, una falla interna de Instagram impedía revisar las publicaciones de 5 de las cuentas que seguimos: Instagram rechazaba la consulta de esos perfiles aunque las cuentas siguen activas y publicando con normalidad. Encontramos una vía alternativa para consultarlas y el monitoreo vuelve a cubrirlas. Las demás cuentas siguieron funcionando sin interrupciones todo este tiempo.

Al reactivarse, el seguimiento retoma solo las publicaciones nuevas: lo publicado mientras estuvieron fuera no se vuelve a publicar en los canales.

## 1.21.0 — 2026-08-15

🗓️ **Los días con varios eventos ya se ven completos en el calendario**

Si un día tenía dos actividades, el calendario del mes solo mostraba una y debajo ponía un discreto _"+1 más"_ — aunque hubiera espacio de sobra en la casilla. Pasó este mismo agosto: el **lunes 10** (Círculo de Estudio de Burocracia + Repensar la burocracia) y el **domingo 16** (la charla sobre mente neurodivergente + Calibán y la Bruja) escondían la segunda actividad.

Ahora acomodo cada día como un todo: **primero hago que quepan todos los eventos**, y solo después reparto el espacio que sobra para que los títulos largos se lean enteros. Si un día está de verdad hasta el tope, ajusto un poco el tamaño para que entren más, y el _"+N más"_ aparece únicamente cuando ya no cabe nada. Un día con 3 o 4 actividades ahora se ve, no se resume.

De paso corregí un desajuste viejito: los recuadros se dibujaban unos milímetros más abajo de lo debido y el último podía montarse sobre la línea de la semana siguiente. Ya quedaron centrados en su casilla. 🎨

---

## 1.20.1 — 2026-08-15

🎟️ **Los tickets de evento ya no se quedan mudos**

El lunes se abrió un ticket de evento justo cuando yo estaba caído, y no alcancé a registrar el formulario. Al volver sí lo llegué a leer y contesté… pero en cuanto el ticket se llenó de mensajes me "olvidé" de que era un ticket de evento y dejé de responder aunque me etiquetaran. Pésima memoria. 🙈

Ya quedó corregido: ahora busco el formulario en **todo el historial del ticket** (no solo en los últimos mensajes) y, cuando lo encuentro, **lo guardo para no olvidarlo**. Si tienes un ticket que se quedó mudo, etiquétame ahí mismo otra vez y retomo donde nos quedamos.

---

## 1.20.0 — 2026-08-14

🎟️ **Cancelar un evento ya se puede desde el ticket**

Si un evento se caía, yo contestaba en el ticket: _"eso no se hace desde aquí, las cancelaciones se gestionan en el canal del calendario"_. O sea: lxs mismxs mods que acababan de aprobar el evento ahí mismo tenían que irse a otro canal para tumbarlo. Ya no. 🙌

Ahora, **en el ticket**, un mod me puede decir "cancélalo", "esta semana no hay" o "bórralo completo" y lo hago al momento:

- **Solo esa fecha** — se salta esa sesión y la serie sigue igual.
- **De ahí en adelante** — se cierra la serie a partir de ese día.
- **Todo el evento** — se va del calendario, y si tenía evento de Discord también se elimina.

Antes de borrar te pregunto una vez cuál es exactamente (título + fecha) para no llevarme el que no era, y si es una serie y no queda claro, pregunto si es solo ese día, ese y los siguientes, o toda la serie. El calendario del mes se vuelve a publicar solito, como siempre. Aprobar y cancelar siguen siendo cosa de moderación: a quien no es mod le ayudo con los detalles, pero no borro nada.

🎨 **Y el flyer tiene nombre y apellido**

Cuando en la solicitud dicen que **no** van a hacer su flyer, ya no digo "hay que asignarlo a diseño": digo que lo toma la **Comisión de Agitprop**, y les aviso a lxs mods para que se los pasen.

---

## 1.19.2 — 2026-08-13

🗣️ **Vuelvo a hablar como aquí se habla**

Al cambiar el modelo que me da la palabra, se me empezó a colar un español raro: contestaba **de "usted"** ("se le habla", "si le hace falta"), inventaba palabras que no existen (_"un mensaje para elx"_) y hasta repetía en voz alta las instrucciones que llevo por dentro (_"le pregunto UNA cosa a la vez"_). Sonaba a formulario de trámite, no a la comunidad. 🙃

Ya quedó: ahora **todas** mis conversaciones — calendario, tickets, talleres, chat general, los anuncios del día — llevan las mismas reglas de cómo se habla aquí: de tú, cálido y directo, con el lenguaje incluyente que usamos (lxs, todxs, bienvenidx, amix), sin frases de servicio al cliente y sin cerrar con "¿algo más?".

Y para que no vuelva a pasarme sin que nadie se dé cuenta: cada respuesta que escribo se revisa sola contra esa lista, y si algo se me sale queda anotado para revisarlo. Si me ven hablando raro, díganmelo igual — ese aviso siempre gana. 🫀

---

## 1.19.1 — 2026-08-13

🎟️ **Los tickets ya no se quedan atrás**

Cuando lxs mods ajustan un evento desde su ticket (mover la fecha, corregir el título…), yo actualizaba el calendario pero a veces **el evento de Discord ya no existía** — por ejemplo, si la fecha original ya había pasado — y mi confirmación decía "el evento de Discord se refleja solo"… sin que hubiera nada que reflejar. 🙃 Ahora lo detecto en el momento: si falta, lo creo de nuevo ahí mismo (con el flyer del ticket de portada) y anexo el enlace en mi confirmación.

Y dos ajustes finos del mismo día:

- En los tickets también puedo actualizar la peli/tema de la semana de un club que ya existe, sin duplicar nada (la herramienta nueva de hoy ahora también jala ahí).
- Si me adjuntas la imagen del evento, puedo ponerla o cambiarla de portada del evento de Discord **aunque el evento ya exista** — el enlace para apuntarse no cambia.

---

## 1.19.0 — 2026-08-13

🎬 **Ya sé actualizar la peli de la semana (sin duplicar el club)**

Cuando lxs mods me avisan qué se ve esta semana en el club de cine — o el tema de cualquier actividad semanal — aunque solo me manden el cartel, ahora actualizo **la sesión de esa semana** en la serie que ya existe: le pongo el título ("Club de cine: Persepolis"), la descripción si el cartel la trae, la hora si esa semana cambia, y dejo el evento de Discord listo para que la gente se apunte. Antes me podía dar por crear un evento nuevo y el club salía duplicado en el calendario, la tarjeta del mes y los anuncios. Ya no.

🙈 **Y dejo de decir "no pude" cuando sí había podido**

Cuando me mandaban un cartel de evento como imagen, a veces respondía _"No pude generar una respuesta esta vez"_ aunque **el evento sí se había creado bien** en el calendario — con su evento de Discord y todo. Lo que fallaba no era el evento, sino mi mensaje de confirmación: el modelo que lee imágenes a veces termina su trabajo sin escribir el texto final, y yo me rendía en vez de volver a pedírselo. Ahora lo intento de nuevo hasta dos veces antes de rendirme. Y tranquilidad — reintentar nunca crea el evento dos veces.

---

## 1.18.0 — 2026-08-13

🐢 **Bajo el ritmo en Instagram, a propósito**

Instagram me mandó un aviso de "actividad automatizada sospechosa" por andar revisando las cuentas demasiado seguido y demasiado parejito. Todavía no pasó nada grave, pero si le sigo al mismo ritmo me pueden bloquear la cuenta con la que reviso — y ahí sí nos quedaríamos sin avisos de Instagram por completo. Mejor bajarle antes que después. 🙃

Lo que ajusté:

- Reviso **menos veces al día** y con **pausas más irregulares**, para no parecer un robot con cronómetro.
- Amplié mi descanso nocturno: ahora duermo de **1:00 a 8:00**.

**¿Qué cambia para ustedes?** Que puedo tardar más en avisar de una publicación nueva — en el peor caso varias horas, antes era cuestión de minutos u horas. Lo importante: **no se pierde ninguna publicación**. Cuando reviso, alcanzo a ver todo lo que se publicó mientras no estaba viendo. Es un cambio de _velocidad_, no de cobertura.

🔧 **Y dejo de tocar puertas que Instagram ya cerró**

Desde el 18 de julio, Instagram responde con un error a **5 cuentas** que sigo (`contramascaras`, `yoxlas40horas`, `vozdelosdesaparecidospuebla`, `semillasderebeldia` y `manatimx`). El problema es de su lado, no de las cuentas — están perfectamente bien y públicas. Pero yo seguía intentándolo una y otra vez sin éxito durante casi un mes, y eso era justo una de las cosas que me hacía ver más sospechoso (además de gastar como **una quinta parte** de todas mis revisiones en intentos fallidos).

Ahora, si una cuenta me falla siempre de la misma forma, la **pauso sola** y le aviso a la moderación en lugar de seguir insistiendo. Eso libera tiempo para las cuentas que sí funcionan. Cuando Instagram lo arregle, la moderación las reactiva con un comando — no se reactivan solas, justamente para que alguien revise antes.

---

## 1.17.1 — 2026-08-11

🔔 **Ahora sí me entero cuando copias y pegas mi nombre**

Algunxs de ustedes ya lo notaron: si copiaban "@ChopperBot" de otro mensaje y lo pegaban en el suyo, yo ni me enteraba y los dejaba en visto. 😅 Eso pasaba porque para Discord un nombre pegado es solo texto, no una mención de verdad.

Ya quedó arreglado: si escribes o pegas **@ChopperBot** (o mi apodo en el servidor), respondo igual que con la mención azulita. Eso sí — si solo hablan _de_ mí sin el arroba, no me meto en la conversación. 🤖

---

## 1.17.0 — 2026-08-11

📚 **Los talleres ahora sí pueden con libros y documentos enormes**

La estrella de esta versión son los **talleres privados** (los canales que abres reaccionando 🎓 en #bienvenidx):

- **Súbele un libro o documento largo sin miedo.** Antes, si le pedías al bot trabajar con un PDF de cientos de páginas, se saturaba y a veces se quedaba sin responder. Ahora el bot arma primero un **índice interno del documento** (páginas, capítulos y secciones) y trabaja sobre él: puede **buscar exactamente lo que le preguntes** y decirte en qué página está, o leerlo por partes para resumirlo capítulo por capítulo, avanzando por tandas y entregándote el avance en cada vuelta. Lo probamos con un libro real de 409 páginas: pregunta puntual, respuesta con citas de página. 🤓
- **El indicador de actividad se queda donde brilla.** En tu taller sigues viendo en vivo qué está haciendo el bot ("🐍 Ejecutando código · paso 3 · 45s"), ahora también cuando busca o lee dentro de tus documentos. En los canales públicos del server, en cambio, el bot vuelve al estilo discreto de siempre: reacciones en tu mensaje (⏳🤔🛠️) y el "escribiendo…" de Discord, sin mensajes extra que hagan ruido.

🧠 **El cerebro principal del bot volvió a casa**

- El proveedor que se cayó ayer en la mañana (y que nos obligó a cambiar de emergencia) **ya se recuperó**: lo verificamos con toda nuestra batería de pruebas (8/8 en manejo del calendario, 0 fallas) y el bot ya responde de nuevo con su cerebro de siempre. El plan de mudanza definitiva al proveedor nuevo sigue en pie para fin de mes, y si algo vuelve a fallar el cambio es inmediato.

## 1.16.2 — 2026-08-11

📣 **Un solo aviso por evento (adiós al anuncio triplicado)**

Esta mañana el aviso de las 10 del conversatorio salió **tres veces seguidas**, cada una con su notificación a todo el server. No fue la primera vez: pasó también el 5, el 6 y el 8 de agosto. Ya está arreglado de raíz.

- **Qué pasaba.** El internet del bot es lento, y cuando Discord tardaba más de 15 segundos en confirmarle "listo, ya lo publiqué", el bot creía que se había caído el mensaje y lo mandaba otra vez. Pero Discord sí lo había publicado — así que quedaban dos o tres anuncios idénticos.
- **Qué cambia.** Ahora cada anuncio lleva una especie de folio único, y Discord reconoce que es el mismo aviso de siempre: si ya lo publicó, no lo vuelve a publicar. **El aviso duplicado ya no existe, y por lo tanto tampoco la notificación repetida.**
- **De pilón.** El bot ya no puede empezar a preparar el anuncio del día si todavía está terminando el anterior, que era otra manera de que se colara repetido.

Antes el bot borraba las copias unos segundos después, pero la notificación ya les había llegado igual (y varias veces les tocó borrarlas a mano antes que él). Eso se acabó: ahora la copia no llega a existir.

## 1.16.1 — 2026-08-11

🔧 **El bot volvió a responder, y ya no se le pierden posts**

Hoy al mediodía el servicio de inteligencia artificial que usa ChopperBot para entender y responder mensajes se cayó por completo (era una falla del proveedor, no del bot). Durante unos minutos el bot contestó "hubo un error" a todo el mundo. Ya está resuelto: lo cambiamos a otro proveedor y quedó **más rápido que antes**. Lo que cambia:

- **Vuelve a responder con normalidad** en el chat, el calendario, los talleres y las solicitudes de eventos.
- **Responde más rápido.** Las respuestas que llevaban más de medio minuto ahora tardan unos segundos.
- **Ya no se pierden publicaciones de Instagram.** Cuando el bot no lograba analizar un post de las cuentas que vigila, lo descartaba para siempre sin avisar. Ahora lo vuelve a intentar más tarde, así que las convocatorias y eventos que antes se colaban ya llegan al canal.

## 1.16.0 — 2026-08-10

📅 **"Crea el evento" — ahora sí sabe de cuál le hablan**

Cuando el bot les recuerda que falta crear el evento de Discord de algo que viene, ya pueden **responder a ese mismo mensaje** con un simple _"crea el evento"_ y lo hace. Antes se le olvidaba de qué estaban hablando y pedía título y fecha de un evento que él mismo acababa de nombrar. Lo que cambia:

- **Se acuerda de lo que él mismo dijo.** Si responden a un aviso suyo, ahora lee ese aviso como parte de la conversación. Esto aplica a todos sus avisos, no solo a los del calendario.
- **El recordatorio trae el número del evento** (`#28`), así que se puede copiar tal cual: _"crea el evento de Discord del #28"_.
- **Sabe cuáles eventos ya tienen su evento de Discord y cuáles no**, sin tener que buscarlo. Si solo falta uno, lo confirma en una línea en vez de interrogarlxs.
- **Ya no deja eventos sin sala en silencio.** Al crear el evento de Discord les dice en qué sala quedó, y si no encontró ninguna lo dice y pregunta: _"quedó sin sala — ¿en cuál va?"_. Cuando le contestan, mueve el evento de Discord a esa sala él solito.

## 1.15.0 — 2026-08-09

📎 **"Ya te lo envié" — y esta vez, de verdad**

Nos llegó el caso: alguien pidió su documento corregido en Word y PDF, el bot respondía "ya te lo envié" una y otra vez… y el archivo nunca llegaba. El documento sí existía, pero se quedaba guardado en el taller sin adjuntarse, y el bot no tenía forma de darse cuenta. Ya quedó corregido por todos los frentes — y de paso el bot aprendió modales.

### Talleres

- **Los archivos generados ya no se quedan sin adjuntar**: si el bot crea un entregable (Word, Excel, PDF, gráfica…) y por cualquier razón no lo adjunta en su respuesta, el sistema lo adjunta automáticamente al final de la vuelta. Nunca más un "aquí está" sin archivo.
- **El bot ahora sabe qué te llegó y qué no**: su lista de archivos del taller marca cuáles ya te entregó ✅ y cuáles siguen sin enviarse ⚠️. Si le dices "no me llegó", lo verifica y te lo reenvía al momento, en vez de discutir.
- **Tono más de asistente**: el taller ahora mantiene un trato cálido pero siempre respetuoso — no repite groserías aunque se le hable con ellas, y cuando algo falla lo reconoce y lo corrige en vez de insistir en que estaba bien.

---

## 1.14.0 — 2026-08-07

🗄️ **Los archivos de tu taller ahora viven en el disco grande de la casa**

Todo lo que subes a tu taller y lo que el bot genera ahí (PDFs, Excels, documentos, gráficas) ahora se guarda en el **disco duro grande** del servidor, con copia de respaldo en el canal. Antes tus archivos vivían solo en el chat y en la tarjeta de memoria chica — ahora hay casi 2 terabytes de espacio para que los talleres crezcan tranquilitos.

### Talleres

- **Tus archivos tienen casa nueva**: cada documento de taller se guarda automáticamente en el almacenamiento grande. Si el bot se reinicia o limpia su memoria de trabajo, tus archivos reaparecen solos cuando los vuelves a necesitar.
- **Cerrar el taller sigue borrando todo**: cuando cierras tu taller desde el panel, sus archivos desaparecen de todos los lugares donde se guardan — como siempre.
- **Corrección**: un archivo cuyo nombre terminaba en punto (un caso raro de nombre largo) no se encontraba al recuperarlo; ya se reconoce sin problema.

---

## 1.13.0 — 2026-08-06

📚 **Resumir libros completos ya funciona — por tandas y sin quedarse sin aire**

Nos llegó el caso de prueba perfecto: "necesito una explicación por capítulo de este libro" — ¡408 páginas! El bot lo intentaba todo de una sola vez, se quedaba sin aire y terminaba respondiendo "No pude generar una respuesta…". Ya quedó corregido: ahora prepara el libro una sola vez (índice + capítulos separados), **trabaja de 1 a 3 capítulos por vuelta**, va guardando todo en un documento y te entrega el avance. Tú solo dices **"sigue"** y continúa exactamente por donde iba, sin repetir trabajo. Y si una tarea larga se atora al final, ahora reintenta la respuesta en vez de rendirse.

### Talleres

- **Limpiar el chat ahora deja tus archivos a la vista**: al darle 🧹, todo lo que subiste y lo que el bot generó queda reunido en un solo mensaje 📁 del canal. Borrón de conversación de verdad, con los archivos intactos y fáciles de encontrar.
- **PDFs aún mejor leídos**: nueva herramienta para extraer **tablas** de un PDF (te las puede entregar en Excel), y mejor estrategia para libros largos: primero el índice, capítulos por separado, avance por partes.
- **Los nombres de archivo largos ya no pierden su extensión**: un PDF con nombre larguísimo llegaba al taller sin el ".pdf" al final; ya se conserva.
- Refuerzo interno: los límites de memoria/tiempo del entorno aislado de Python no se estaban aplicando por un detalle del sistema; ya funcionan como se diseñó.

---

## 1.12.0 — 2026-08-06

🗺️ **ChopperBot ya conoce todos los canales del servidor**

Hoy alguien le preguntó por el canal nuevo de bienvenida y contestó que no lo tenía en su lista. Eso ya no pasa: ahora ChopperBot puede **consultar en vivo el directorio del servidor** — pregúntale de qué va cualquier canal, qué canales hay, o dónde va cada cosa, y te responde con la información real del momento, no con una lista fija.

Y tranquilx: solo te muestra los canales **que tú puedes ver**. Lo que no es para ti, para ChopperBot tampoco existe cuando le preguntas.

### Mejoras a los talleres (gracias al primer taller de hoy 📖)

- **Lee PDFs bien**: si le subes un PDF (apuntes, un libro, un paper) ahora lo procesa a la primera, sin dar vueltas.
- **Puedes interrumpirlo**: si está tardando y le escribes otro mensaje, suelta lo que estaba haciendo y atiende lo nuevo — como en los chats de IA de página web.
- **Ves lo que está haciendo en vivo**: una línea de estado que se va actualizando ("🐍 Ejecutando código · paso 3 · 45s") y que al terminar se convierte en la respuesta.
- **Ya no promete y se queda a medias**: le dimos mucho más aire para pensar en tareas largas, así que "te armo un documento Word" ahora termina con el documento de verdad en el chat.
- **Un error ya no lo deja "trabado"**: antes, si una respuesta fallaba, el bot podía quedarse repitiendo el mismo error aunque le volvieras a preguntar. Ahora esos tropiezos se olvidan solos.
- **Memoria de sesión larga**: en sesiones largas el bot va resumiendo lo trabajado, así que no pierde el hilo aunque lleven horas — y "limpiar" sigue borrando todo de verdad.
- **Tus archivos viven en el canal**: lo que subes y lo que el bot genera queda como adjuntos en tu taller (por eso "limpiar" conserva los mensajes con archivos), y la Raspberry solo guarda una copia temporal que se limpia sola.
- **Nunca más "texto raro" en el chat**: si el modelo se atora y empieza a escribir sus propias notas técnicas, ya no se publican — el bot rehace la respuesta. Y ninguna respuesta puede ocupar más de 5 mensajes.
- **Con libros completos ya no se ahoga**: ahora los procesa con código (2–4 pasos y el archivo listo) en vez de intentar leerse el libro entero de a pedazos.
- Menos vueltas en general: cuando algo no le sale, lo dice y propone alternativa en vez de insistir.

### En los canales del servidor

- **Ya se nota cuando está trabajando**: si una respuesta tarda más de 20 segundos, el bot deja un aviso chiquito ("🤔 Pensando… · 25s") que después se convierte en la respuesta. Antes solo se veía "escribiendo…" y si se cortaba parecía que se había trabado.

---

## 1.11.0 — 2026-08-06

🎓 **Talleres privados de escuela y trabajo**

Estrenamos la categoría **Escuela/trabajo**: reacciona con 🎓 al mensaje de ChopperBot en el canal de bienvenida y se te abre un **canal privado** — solo tú y la moderación pueden verlo — con un asistente de IA completo para tu escuela o tu chamba.

### Qué puedes hacer en tu taller

- Hablarle **directo, sin mencionarlo** — funciona como los chats de IA de página web.
- Pedirle **archivos de verdad, listos para descargar**: Excel (.xlsx), Word (.docx), PowerPoint (.pptx), PDFs y gráficas.
- Que **ejecute código Python** para ti: análisis de datos, matemáticas, automatizaciones.
- **Subirle archivos** (CSV, texto, código…) para que los procese y trabaje con ellos.
- Explicaciones de temas, revisión de ensayos, preparación de exámenes, CVs…
- Todo lo que generen queda en el espacio de tu sesión y persiste entre mensajes.

### El control es tuyo

- Tu taller tiene un panel fijado con botones: 🧹 **Limpiar** (borra la conversación y empieza de cero) y 🔒 **Cerrar** (elimina el canal cuando termines). También se lo puedes pedir con palabras.
- Puedes tener hasta 2 talleres abiertos a la vez.

### Mejoras generales

- Ahora ves **qué está haciendo el bot** con emojis en tu mensaje: ⏳ en cola, 🤔 pensando, 🛠️ trabajando con herramientas, y ❌ si algo falló.
- El bot **ya no se traba cuando varias personas le escriben a la vez**: atiende en orden y le responde a todo el mundo.

---

## 1.10.2 — 2026-08-06

🗣️ **Ya no se raja con las preguntas políticas**

Hoy en el 💠Club de Cine alguien le preguntó qué hacer con quienes apoyan a China en el servidor, y ChopperBot contestó con un error en inglés ("Sorry, I hit an error…"). No fue que se negara a opinar: el filtro de contenido de la empresa que le presta el cerebro bloqueó la pregunta por considerarla "de riesgo".

- **Ahora lo reintenta y, si el filtro insiste, responde por su otro cerebro.** El bloqueo es medio azaroso — la misma pregunta pasa sin problema al segundo intento —, así que en vez de rendirse, vuelve a intentar y tiene un plan B. La respuesta sale igual, desde los principios de los Estatutos.
- **Si de plano no se puede, lo dice en español y de frente:** avisa que el filtro del proveedor bloqueó la pregunta e invita a plantearla de otra forma. Ya nunca más ese mensajote en inglés pidiendo "revisar los logs" en un canal de la comunidad.
- **Y deja de asustar a quien administra.** Ese bloqueo mandaba una alarma de "el bot está roto" al canal de configuración, cuando en realidad estaba funcionando perfecto.

---

## 1.10.1 — 2026-08-06

🎭 **Ajustes finos al asistente de la comunidad**

- **Habla más natural.** Se acabó lo de "compa esto, compa aquello" en cada respuesta.
- **Ya no manda a la banda a canales internos del staff.** Para agendar un evento siempre orienta a abrir ticket, y si preguntan dónde se vota la película del cineclub, los manda directo a 🗳️│votaciones.

---

## 1.10.0 — 2026-08-06

🧠 **ChopperBot ahora es el asistente de la comunidad en cualquier canal**

Antes, si le hablabas fuera de sus canales de chamba, solo se presentaba y te mandaba a otro lado. Ahora es un compa más: en cualquier canal donde no tenga una tarea especializada pueden hablarle de lo que sea.

- **Conoce Revolución Z.** Sabe quiénes somos, qué dicen los estatutos, cómo se organizan las comisiones y los clubs, y para qué sirve cada canal. Pregúntenle "¿cómo me uno a una comisión?", "¿dónde propongo un círculo de estudio?" o "¿qué es el FUP?" y los orienta.
- **Opina como compa, no como robot de oficina.** Habla desde los principios del colectivo que aprobamos en asamblea, con argumentos y sin tibiezas — se acabó eso de "no tengo opiniones personales". Y sí, aguanta el cotorreo.
- **Sabe qué eventos vienen.** Si le preguntan "¿qué hay esta semana?" o "¿cuándo es el club de poesía?", consulta el calendario del servidor y responde con datos reales.
- Sigue sin hacer chamba de moderación: denuncias y apelaciones van por ticket, y agendar eventos es en 🗓️│chat-gestión o por ticket. Y ya no presume funciones ajenas al servidor.

🔧 **Adiós al "I couldn't generate a response"**

Cuando le llegaban dos mensajes casi al mismo tiempo, a veces contestaba ese mensajote en inglés en vez de responder. Ahora reintenta solo y, si de plano no puede, avisa en español.

---

## 1.9.0 — 2026-08-06

🖼️ **El evento de Discord queda completo solo: con su sala y su portada**

Cuando se crea el evento de Discord (desde un ticket o desde el canal de gestión), ChopperBot ahora lo deja listo para que la gente se apunte, sin que lxs mods tengan que arreglarlo a mano:

- **Portada automática.** Si en el ticket lxs compañerxs subieron el flyer, el evento de Discord se crea con esa imagen de portada. En el canal de gestión también pueden adjuntar una imagen y decir "pon esta portada" — incluso para un evento que ya existía.
- **La sala se adivina.** Si el evento no dice dónde es, ChopperBot lo ubica por el título: "… | Club de poesía" cae en la Sala de Club de Poesía, "club de cine" en la Sala de Cineclub, y así. En los tickets ahora también pregunta una vez "¿en qué sala será?" para que quede bien enlazado.

🔄 **El evento de Discord ya no se queda viejo**

Antes, si movían la fecha o corregían el título de un evento, el evento de Discord se quedaba con los datos viejos y había que editarlo a mano. Ya no:

- **Editar el calendario actualiza el evento de Discord solo** — nueva fecha/hora, título corregido, otra sala.
- **Borrar un evento del calendario también elimina su evento de Discord**, para que nadie se apunte a algo que ya no va.

📣 **El anuncio del día ahora sale con el flyer**

El anuncio de las 10 de la mañana en 📣│anuncios ya no es solo texto con enlace: si el evento de Discord tiene portada, el anuncio la lleva adjunta, como cuando lxs admins lo anuncian a mano.

---

## 1.8.0 — 2026-08-05

📣 **ChopperBot ya avisa en anuncios cuando hay evento el mismo día**

Si hoy hay algo en el calendario, ChopperBot lo anuncia solito **a las 10 de la mañana (hora CDMX)** en 📣│anuncios, con el enlace al evento de Discord para que le puedan dar "Me interesa" de una vez.

- **Escribe el aviso como lo escribimos aquí**: cálido, con "lxs tqm" y "caiganle", diciendo claro que es **hoy** y a qué hora. No es una plantilla fría.
- **Encuentra el evento de Discord aunque tenga otro nombre.** El calendario dice "Rosario Castellanos | Club de poesía" y el evento de Discord dice "Club de Poesía: Rosario Castellanos": ChopperBot entiende que son la misma cosa y pega el enlace correcto. Si no está seguro, prefiere no poner enlace antes que mandarlos al evento equivocado.
- **Un solo aviso por evento.** Aunque se reinicie el bot o alguien registre el evento a media tarde, el anuncio sale una vez y nada más.
- **Y si falta el evento de Discord**, ChopperBot le avisa al equipo de moderación en el canal del calendario, con un día de anticipación: "falta crear el evento de Discord de esto".

🎫 **Los tickets de eventos ahora cierran el círculo completo**

- Cuando unx mod aprueba una solicitud, ChopperBot **también crea el evento de Discord** para que la gente se apunte, y deja el enlace ahí mismo en el ticket.
- **Ya puede corregir un evento que acaba de crear** (un typo en el título, cambiar la hora) sin tener que pedirle a alguien que lo haga a mano.

---

## 1.7.0 — 2026-08-04

✅ **Y cuando el evento queda aprobado, también avisa**

Complemento de la versión anterior: ahora ChopperBot etiqueta a lxs mods en los **dos** momentos que importan de una solicitud por ticket.

- **Cuando llega la solicitud** → "propuesta pendiente de su aprobación" (ya venía en la 1.6.0).
- **Cuando unx mod dice "créalo"** → ChopperBot crea el evento, sube el calendario del mes y avisa en el ticket: "✅ aprobado y agendado — ya está en el calendario". Así el resto del equipo se entera de que la solicitud se cerró, sin tener que abrir el ticket a ver qué pasó.

Ese aviso de aprobación siempre suena, aunque ya se les hubiera avisado hace un ratito en ese mismo ticket: es el desenlace que todo mundo estaba esperando y pasa una sola vez por solicitud. Fuera de esos dos momentos, ChopperBot sigue sin dar lata.

---

## 1.6.0 — 2026-08-04

🔔 **Cuando pides un evento por ticket, ahora sí les llega el aviso a lxs mods**

**1. ChopperBot etiqueta a quienes pueden aprobar.** Antes, al abrir un ticket para pedir un evento, ChopperBot armaba la propuesta y decía "lxs mods pueden aprobarla"… pero nadie recibía notificación: había que pasar por ahí de casualidad. Ahora menciona directamente a los roles que pueden crear el evento (🚓Moderación🚓 y ⭐Administrador⭐), así les llega el aviso y la solicitud no se queda esperando.

**2. También lxs llama cuando hace falta ayuda.** Si en el ticket pides apoyo con el flyer, con el horario o con cualquier cosa que dependa del equipo, ChopperBot lxs etiqueta en ese momento en lugar de preguntar al aire.

**3. Sin spam.** Solo lxs menciona cuando de verdad se necesita algo de ellxs, y no vuelve a sonarles el celular si ya lxs avisó hace ratito en ese mismo ticket.

**4. Para quienes administran el bot:** si un rol aprobador no se puede etiquetar (por la configuración del rol en Discord), ChopperBot lo dice claramente al preguntarle su estado, en vez de simular que avisó. También se puede configurar quién aprueba escribiendo el nombre del rol tal cual se lee, aunque lleve emojis.

---

## 1.5.0 — 2026-08-03

📅 **El calendario del mes se publica solito, y las series ya pueden tener fecha de término**

**1. Cada que empieza un mes, el calendario nuevo se publica solo.** Antes solo aparecía cuando algúnx mod agregaba o editaba un evento; si nadie tocaba nada, el canal se quedaba con el mes anterior — justo lo que pasó el 1 de agosto. Ahora ChopperBot nota el cambio de mes por su cuenta y sube el calendario sin que nadie se lo pida.

**2. El canal del calendario ya es un tablero al día.** Muestra el mes en curso y los meses que vienen que ya tengan eventos con fecha fija, y quita los que ya pasaron (antes se acumulaban). Si necesitas eventos de un mes pasado, el archivo `.ics` los sigue teniendo todos.

**3. Los eventos que se repiten ya pueden tener duración.** Antes una serie semanal se repetía para siempre, así que para un círculo de lectura de cuatro martes había que crear cuatro eventos aparte. Ahora se le dice cuánto dura, como se diga naturalmente:

- "_círculo de lectura todos los martes de julio a las 8_" → una sola serie, los 4 martes.
- "_taller cada jueves, son 6 sesiones_" → una sola serie, 6 sesiones.
- "_asamblea todos los sábados_" → si no dices hasta cuándo, lo pregunta una vez; si no hay fecha de término, la deja **indefinida** como siempre.

Al confirmar te dice cuántas sesiones son y cuál es la última. Una serie que ya existe también se puede ajustar después ("déjalo en 6 sesiones") o volverla indefinida.

**4. Para quienes administran el bot: ya se le puede preguntar "¿cómo vas?".** Responde con un diagnóstico completo de sí mismo en una sola respuesta: si algo falla, qué es y cómo se arregla. Antes había que preguntarle cosa por cosa, y algunos detalles no se podían consultar.

---

## 1.4.0 — 2026-07-21

🛰️ **ChopperBot aprende a vivir en AWS (modo nube nativa)**

Por dentro, ChopperBot ya puede funcionar sin llaves externas: además de su cerebro habitual (Kimi), ahora puede pensar con **Amazon Bedrock** cuando corre dentro de AWS — útil para despliegues en la nube donde no hay claves de servicios externos. Sus credenciales de AWS también se volvieron opcionales: si no hay llaves configuradas, usa la identidad del ambiente donde corre (por ejemplo, el rol de la tarea en ECS). Para los canales de siempre nada cambia: en la Raspberry Pi sigue funcionando igual.

---

## 1.3.2 — 2026-07-18

🎬 **El escáner de archivos ya no revisa videos**

ChopperBot analiza los archivos que se suben para avisar si alguno es peligroso, pero los **videos** (mp4, mov, mkv, webm y demás) ya no pasan por ese análisis: son archivos pesados, casi nunca traen riesgos y solo gastaban el cupo diario de revisiones. Así el escáner se concentra en los archivos donde de verdad importa (documentos, comprimidos, instaladores…) y responde más rápido. Las imágenes ya se saltaban desde antes; ahora también los videos.

---

## 1.3.1 — 2026-07-15

🔎 **El monitor de Instagram entiende mejor los flyers**

Mejoramos cómo ChopperBot lee las publicaciones de las cuentas que sigue. Ahora separa dos tareas: primero **lee el texto del flyer** de la imagen y después **analiza el contenido** por separado. Con eso clasifica con más precisión de qué trata cada post (evento, convocatoria, alerta…) y saca mejor la fecha y el lugar cuando aparecen.

También corregimos un detalle por el que, a veces, en la tarjeta del post se colaba la palabra "null" en lugar de la fecha o el lugar. Ya no pasa.

---

## 1.3.0 — 2026-07-12

🎟️ **ChopperBot ahora te ayuda con las solicitudes de eventos por ticket**

Cuando abres un ticket para proponer un círculo, taller o asamblea, ChopperBot lee tu formulario al instante y publica ahí mismo una **propuesta ordenada**: confirma que tu solicitud llegó, traduce el día y la hora a una fecha concreta (por ejemplo "domingo" + "8pm" → "domingo 19 de julio, 8:00 PM"), anota quién es el/la ponente y si hace falta que el equipo haga el flyer, y revisa si ya hay algo agendado ese día para avisar de posibles choques.

Lo mejor: **lxs moderadorxs aprueban sin salir del ticket**. Basta con mencionar a ChopperBot ahí mismo ("@ChopperBot créalo") o pedirle un ajuste ("@ChopperBot mejor el sábado a las 7"), y el evento queda registrado en el calendario y publicado automáticamente. Ya no hay que copiar los datos a mano en otro canal.

La última palabra siempre es de lxs moderadorxs: solo lxs Moderadorxs y Administradorxs pueden aprobar un evento; el resto puede afinar los detalles de su solicitud, pero no crearlo.

---

## 1.2.1 — 2026-07-05

🧵 **El análisis de archivos ya funciona en hilos y foros**

Cuando alguien subía un archivo dentro de un hilo o de un canal de foro, ChopperBot reaccionaba con la lupa 🔬 pero no publicaba el resultado. Ya quedó corregido: ahora el veredicto (limpio / sospechoso / malicioso) también aparece en hilos y publicaciones de foro.

Además, si en algún canal ChopperBot no tiene permiso para escribir, ahora lo detecta antes de revisar el archivo y avisa en los registros, en lugar de quedarse en silencio.

---

## 1.2.0 — 2026-07-03

🛡️ **El análisis de archivos ahora cubre todo el servidor**

La revisión de archivos con VirusTotal ya no se limita a uno o dos canales: ahora ChopperBot puede vigilar **todos los canales del servidor** a los que tiene acceso, incluidos los que se creen en el futuro. Así, cualquier archivo (que no sea imagen) que alguien suba queda protegido, sin importar el canal.

Los administradores lo activan desde la consola de configuración con una sola instrucción (vigilar "este servidor"). No hace falta ir agregando canales uno por uno.

---

## 1.1.0 — 2026-07-03

🛡️ **Nueva función: revisión de archivos con VirusTotal**

Ahora ChopperBot cuida los canales: cuando alguien sube un archivo (que no sea una imagen), lo analiza automáticamente para avisarte si es seguro. **No hace falta mencionarlo** — reacciona solo al archivo.

### Cómo funciona

- 🔎 Mientras revisa el archivo verás un mensaje de "analizando…", y en cuanto termina te dice el resultado:
   - ✅ **Limpio** — ningún antivirus lo marca como dañino.
   - ⚠️ **Sospechoso** — algunos motores lo señalan; trátalo con cuidado.
   - 🛑 **Malicioso** — varios antivirus lo detectan como peligroso. El bot lo marca bien claro y **avisa a la moderación** para que nadie lo abra.
- 🔗 Cada resultado incluye un enlace a VirusTotal por si quieres ver el detalle completo.
- ⚡ Si un archivo ya se conoce, la respuesta es casi instantánea; y el bot reparte con calma sus consultas para no saturar el servicio.

Los administradores pueden elegir qué canales se vigilan desde la consola de configuración.

---

## 1.0.1 — 2026-07-03

🛠️ **Ajustes**

### Correcciones

- 📅 El calendario ahora encuentra tus eventos aunque los escribas sin acentos o con signos distintos (por ejemplo "reunion" en vez de "reunión"). Buscar y editar eventos es más fácil.
- 🤖 Mejoramos las instrucciones internas del bot para que no repita acciones que ya hizo.

---

## 1.0.0 — 2026-07-03

🎉 **¡Primera versión oficial de ChopperBot!**

ChopperBot es el asistente de la comunidad en Discord. Esto es lo que ya sabe hacer:

### Funciones

- 📅 **Calendario del servidor** — Los moderadores crean, editan y borran eventos hablándole en lenguaje natural. El bot arma el calendario del mes en imagen y publica también un archivo `.ics` para importarlo a tu propio calendario. Soporta eventos que se repiten (diario, semanal, mensual).
- 📸 **Monitor de Instagram** — Sigue las cuentas que nos importan y avisa en Discord cada vez que publican algo nuevo, sin repetir publicaciones.
- 💬 **Chat general** — Menciona al bot en cualquier canal y te responde o te orienta.
- ⚙️ **Consola de configuración** — Los administradores gestionan todo desde un canal privado.
