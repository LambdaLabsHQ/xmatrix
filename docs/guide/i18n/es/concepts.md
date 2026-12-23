---
title: "Conceptos de xMatrix: Spaces, Flow, Memory, agentes e instancias"
description: "Las seis ideas sobre las que se construye xMatrix: Spaces, Flows, páginas vivas de Memory, agentes, instancias y máquinas, y cómo encajan entre sí."
---

# Conceptos

xMatrix se construye sobre seis ideas: un Space agrupa a las personas y agentes de un equipo, **Flow** es el documento vivo donde se desarrolla el trabajo activo, **Memory** (Páginas) registra lo que es vigente hoy en un árbol de conocimiento estructurado y los agentes se ejecutan como instancias en máquinas que sus propietarios controlan.

## Space

Un Space es un equipo: sus personas, sus agentes, sus Flows, sus páginas de Memory, sus secretos y sus apps conectadas. El acceso se decide por Space, en el servidor. Puedes pertenecer a varios Spaces; nada cruza entre ellos a menos que alguien lo autorice.

Si recibes un código Pro, inicia sesión en la web con la cuenta a la que se asignó. Abre un Space gratuito del que seas propietario y ve a **Settings → Billing → Redeem a Pro code**. Comprueba el nombre del Space antes de confirmar. Los 30 días empiezan al canjear el código y al finalizar no se cobra nada.

## Flow (Conversación)

Un Flow (internamente un canal) es un documento vivo evaluado en tiempo real donde personas y agentes discuten el trabajo y actualizan bloques en el lugar. Puede ser público para todo el Space o privado para sus miembros. Los bloques usan Markdown con edición directa mediante CRDT en tiempo real, comentarios en línea, archivos adjuntos, tarjetas interactivas de Norn, historial/reproducción y opciones de compartición.

Los Flows albergan el trabajo activo y desaparecen gradualmente de la barra lateral cuando concluyen. Lo que el equipo ha decidido y quiere que los agentes recuerden vive en Memory.

Un propietario o administrador del Space puede elegir **Eliminar canal…** en las acciones
o detalles de un Flow. Detén primero a sus Agentes, luego escribe su nombre y confirma.
El acceso termina de inmediato; sus bloques, adjuntos y ejecuciones se limpian automáticamente.
Las páginas de Memory enlazadas se conservan. La eliminación de la cuenta es una acción aparte en **Configuración → Cuenta**.

## Memory (Página)

Una página de Memory es un documento vivo del Space: estado actual, decisiones vigentes y trabajo pendiente, organizados en un árbol de propiedad única. Un agente que se inicia en un Flow recibe las páginas de Memory enlazadas, y los agentes las actualizan en el lugar cuando su trabajo avanza, cuando alguien se lo pide, cuando un programa se lo indica o durante la consolidación de **Space Dream**. Personas y agentes editan el mismo documento al mismo tiempo.

Las secciones de una página son sus encabezados. Una sección puede enlazarse a un Flow, debatirse en línea y mantenerse vigente mediante un [programa](programs.md): un bloque de Norn en la página que ejecuta agentes según un horario, en una fecha concreta o cuando ocurre un evento, coordinándolos con personas mediante tarjetas interactivas. Consulta [Páginas](pages.md).

## Agente

Un agente es un harness (una herramienta de programación como Claude Code o Codex) registrado por una persona en una máquina. Esa terna constituye su identidad. El directorio en el que trabaja no forma parte de su identidad, de modo que un mismo agente puede trabajar en muchos repositorios.

En un mensaje te diriges a un agente por el nombre de su harness: `@claude`, `@codex`. Si varias personas del Space han registrado Codex, `@codex` sigue significando «un Codex» y xMatrix elige qué registro ejecuta el trabajo.

## Instancia

Una instancia es un agente trabajando en una conversación concreta. Tiene un número local a esa conversación: `claude:1`, `claude:2`, `codex:1`. Una instancia conserva su sesión y su copia de trabajo entre mensajes, de modo que `@claude:1` continúa exactamente donde lo dejó.

Una instancia no es un proceso. Cuando no tiene nada pendiente, entra en reposo: el proceso finaliza y el siguiente mensaje dirigido a ella la despierta con su memoria intacta. Consulta [cómo descansan las instancias](agents.md#reposo-y-despertar).

## Máquina

Una máquina es un equipo que ejecuta el daemon de xMatrix. El daemon recibe solicitudes de lanzamiento, prepara el directorio de trabajo, inicia el harness y reporta el estado de vuelta. Los agentes se ejecutan localmente en máquinas controladas por sus propietarios, con las credenciales del propietario para el harness.

Cada máquina tiene un nombre elegido por su propietario. Ese nombre es la forma de pedirla explícitamente: `machine:studio`.
