# Bacon Player 2 REST API

API REST independiente para intercambiar órdenes y estado con una futura integración autorizada de BOT.

## Límite importante
Esta API no se conecta por sí sola a 99 Noches en el Bosque, no controla clientes Roblox y no descubre funciones internas del juego. Solo recibe y entrega mensajes. Para ejecutar acciones dentro de una experiencia se necesita una integración permitida por sus desarrolladores.

## Requisitos y arranque
- Node.js 20 o superior.
- Define la variable de entorno `BACON_API_TOKEN` con un secreto largo y aleatorio.
- Ejecuta `npm start` dentro de esta carpeta.
- El servicio escucha en el puerto indicado por `PORT` (3000 por defecto).

No publiques el token en GitHub ni lo incluyas en una app cliente. Usa HTTPS al desplegar.

## Autenticación
Todas las rutas excepto `/health` requieren `Authorization: Bearer TU_TOKEN`.

## Rutas
| Método | Ruta | Función |
|---|---|---|
| GET | `/health` | Comprueba que la API responde. |
| GET | `/v1/bot/state` | Consulta estado y cantidad de órdenes pendientes. |
| POST | `/v1/bot/commands` | Encola una orden permitida. |
| GET | `/v1/bot/commands/next` | Retira y entrega la siguiente orden. |
| POST | `/v1/bot/state` | Actualiza el estado informado por una integración. |

Órdenes permitidas: `follow`, `stop`, `assist`, `collect_request`. Son solicitudes en cola, no acciones ejecutadas automáticamente en Roblox.

## Ejemplo de solicitud
```sh
curl -X POST https://TU-DOMINIO/v1/bot/commands \
  -H 'Authorization: Bearer TU_TOKEN' \
  -H 'Content-Type: application/json' \
  -d '{"command":"follow"}'
```

## Limitaciones actuales
- La cola y el estado viven en memoria: se reinician al reiniciar el servicio.
- No hay integración oficial verificada con 99 Noches.
- No incluye exploits, automatización del cliente ni evasión de protecciones.

## Despliegue en Render

El repositorio incluye `../render.yaml` como Blueprint. Para desplegarlo, inicia sesión en Render, crea un **New + → Blueprint**, conecta este repositorio y confirma la creación del servicio. Render generará `BACON_API_TOKEN` automáticamente a partir de la configuración. No compartas ese token.

El despliegue no puede completarse desde este repositorio por sí solo: Render requiere que el propietario inicie sesión y autorice la creación del servicio. Después del despliegue, usa la URL pública asignada por Render y comprueba `/health`.
