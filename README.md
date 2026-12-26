# Bacon Player 2 🥓

Proyecto de compañero Bacon para una experiencia propia de Roblox o para integraciones autorizadas.

## Qué incluye

- `BaconBot.server.lua`: NPC de servidor que sigue al jugador en una experiencia propia.
- `BaconBotSetup.md`: instrucciones para instalar el NPC con Roblox Studio.
- `api/`: API REST protegida para encolar comandos y consultar el estado del bot.
- `render.yaml`: configuración opcional de despliegue en Render.

## API

Configura la variable de entorno `BACON_API_TOKEN` con un secreto largo antes de exponer el servicio. Las rutas excepto `GET /health` requieren `Authorization: Bearer <token>`.

- `GET /health`: comprobación pública de disponibilidad.
- `GET /v1/bot/state`: consulta el estado y la cantidad de comandos pendientes.
- `POST /v1/bot/commands`: encola `follow`, `stop`, `assist` o `collect_request`.
- `GET /v1/bot/commands/next`: entrega el primer comando pendiente sin eliminarlo.
- `POST /v1/bot/commands/:id/ack`: confirma la recepción y elimina el comando de la cola.
- `POST /v1/bot/state`: actualiza el estado desde una integración autorizada.

La cola vive en memoria: se vacía al reiniciar el proceso y no sustituye una base de datos persistente. La API solo transporta comandos; no ejecuta acciones dentro de Roblox por sí sola.

## Pruebas

Requiere Node.js 20 o superior:

```sh
cd api
npm test
```

## Límites importantes

Este repositorio no incluye un exploit para Delta ni un script universal para modificar 99 Noches en el Bosque. Un script de cliente no puede crear un NPC de servidor en una experiencia ajena. Para probar el NPC se necesita una experiencia propia y Roblox Studio.
