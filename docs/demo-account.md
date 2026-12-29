# Cuenta de demostración para los revisores

OpenAI y Anthropic revisan el conector MCP con una cuenta de prueba. `scripts/seed-demo-account.ts` carga sus datos de ejemplo y los restaura cuando un revisor los cambia.

Las credenciales van solo en el formulario privado de cada directorio, nunca en el repo, los issues ni el ZIP del plugin.

## Qué deja el script

- Cinco propiedades de ejemplo (tres publicadas y dos ocultas), con fotos y visitas, definidas en `lib/demo-account.ts`.
- El correo verificado y el plan Pro sin suscripción, para que el revisor entre directo y pueda crear más propiedades.
- El rol `demo`, que la excluye de `/propiedades`, "Propiedades disponibles" del dashboard, las destacadas, el sitemap y las métricas del panel de admin. Sus fichas abren con el link, pero con `noindex`.

PostHog no conoce el rol: para excluirla de los embudos, agrega el id del usuario al filtro de usuarios internos y de prueba del proyecto.

## Crear la cuenta (una vez)

1. Regístrala en `/register` con correo y contraseña, no con Google. Usa un buzón al que tengas acceso: sirve para recuperar la contraseña.
2. Corre el script como se explica abajo. No hace falta abrir el correo de verificación.
3. Entra en una ventana privada y confirma que llegas al dashboard sin ningún paso extra.

## Cargar o restaurar los datos

El script usa `DATABASE_URL` y `BLOB_READ_WRITE_TOKEN` del entorno. Sin `--apply` solo muestra la base de datos y lo que haría:

```bash
DEMO_ACCOUNT_EMAIL="<correo>" bun scripts/seed-demo-account.ts
DEMO_ACCOUNT_EMAIL="<correo>" bun scripts/seed-demo-account.ts --apply
```

Se puede repetir: borra todas las propiedades de la cuenta y vuelve a crear las de ejemplo, con los mismos links. Si falla la subida de una foto, no toca las propiedades y basta con repetirlo.

En producción lo corre solo Luis, con las variables de producción en esa terminal. Antes de `--apply`, revisa que la base de datos que muestra sea la correcta.

Después de restaurar en producción, oculta y vuelve a publicar una propiedad desde el dashboard: eso limpia la caché de las fichas públicas, que el script no puede limpiar y dura hasta 24 horas.

## Visitas de ejemplo

El cron diario `/api/cron/lifecycle` reemplaza las visitas de las propiedades de ejemplo por otras recientes (`lib/demo-visits.ts`), para que «las más visitadas esta semana» siempre tenga respuesta. No cambia nada más: si un revisor edita o borra una propiedad, hay que correr el script.

## Cuándo se niega

- La cuenta no existe o no tiene contraseña.
- Tiene una suscripción.
- Tiene otro rol, como `admin`.
- No está marcada como `demo` y ya tiene propiedades.

Si un revisor borra la cuenta, repite todos los pasos con el mismo correo. Si cambia la contraseña, recupérala desde `/login`.
