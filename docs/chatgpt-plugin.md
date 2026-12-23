# Plugin de Conexory para ChatGPT

El plugin es un ZIP con la ficha, la conexión al MCP y los casos de prueba. OpenAI lo revisa antes de mostrarlo en su directorio. Referencia: [envío de plugins](https://developers.openai.com/plugins/deploy/submission).

| Archivo | Contenido |
| --- | --- |
| `plugins/chatgpt/plugin.json` | Ficha en inglés y español, casos de prueba y notas de la versión |
| `plugins/chatgpt/mcp.json` | Dirección del MCP y URL de OAuth con registro dinámico |
| `plugins/chatgpt/assets/` | Logo e íconos |

## Generar el ZIP

```bash
bun run plugin:chatgpt
```

El script valida los límites del directorio, rechaza campos y archivos que no conoce, y deja el ZIP en `build/conexory-chatgpt-plugin.zip`. También avisa qué falta para enviarlo.

**Las credenciales de la cuenta de demostración nunca van en el ZIP ni en el repo.** Se escriben solo en el formulario privado del portal.

## Datos que necesita la cuenta de demostración

Los casos de prueba suponen que la cuenta tiene:

- Una sola casa en Envigado, en venta, publicada y con un precio distinto de $620.000.000.
- Un solo apartamento en Chapinero, Bogotá, publicado.
- Al menos una propiedad oculta.
- Fotos en las propiedades publicadas.
- Una propiedad con más visitas que las demás en los últimos 7 días.
- Espacio para crear propiedades: cada revisión agrega un apartamento en Laureles.

Hay que restaurar los datos antes de cada envío, porque los casos 3 y 4 los cambian. Las visitas de los últimos 7 días también vencen.

## Antes de enviar

1. Probar los 8 casos en ChatGPT con la cuenta de demostración.
2. Comprobar que el sitio, el soporte, la privacidad y los términos nombran al mismo responsable que publica. El portal reemplaza `developerName` por la identidad verificada.
3. Grabar el video y poner su link en `extensions.com.openai.review.demo_recording_url`.
4. Generar el ZIP y subirlo en [platform.openai.com/plugins](https://platform.openai.com/plugins).
5. Verificar el dominio con el código que da el portal, conectar el MCP y revisar el escaneo de las tools.
6. Escribir las credenciales de prueba en «Review details» y enviar.

El plugin solo estará disponible en Colombia (`publication.countries`).

Para una versión nueva, sube `version` y cambia `release_notes`. Si solo cambian las tools del MCP, no hace falta otro ZIP: OpenAI las vuelve a escanear.

## Guion del video

Dura unos 4 minutos. Se graba con la cuenta de demostración, recién restaurada, con la interfaz de ChatGPT en inglés. No deben verse contraseñas, correos personales, otras pestañas ni otros chats. El link debe abrir sin pedir permiso.

| # | En pantalla | Texto o prompt |
| --- | --- | --- |
| 1 | Página de inicio de Conexory | "Conexory helps real estate agents in Colombia publish their properties and share them on WhatsApp." |
| 2 | Conectar el plugin: inicio de sesión, permisos y «Permitir acceso». Cortar la grabación al escribir la contraseña | "The agent signs in to Conexory and reviews the permissions." |
| 3 | Caso 1: tarjetas de las propiedades | `Show me my published properties in Conexory.` |
| 4 | Caso 2: estadísticas | `Which of my Conexory properties got the most visits in the last 7 days?` |
| 5 | Caso 3: crear, con la confirmación de ChatGPT. Abrir el link público | `Create a listing in Conexory: apartment for rent in Laureles, Medellín, Antioquia, 3 bedrooms, 2 bathrooms, 85 m², 2,800,000 COP per month. Title: Apartamento con balcón en Laureles.` |
| 6 | Adjuntar una foto propia o con licencia | `Add this photo to my apartment in Laureles and make it the cover.` |
| 7 | Caso 4: cambiar el precio | `Change the price of my house in Envigado to 620,000,000 COP.` |
| 8 | Caso 5: link y mensaje. Abrir el link en una ventana sin sesión | `Give me the link to my apartment in Chapinero and write a short WhatsApp message in Spanish for a client.` |
| 9 | Ocultar y mostrar que el link ya no abre | `Hide my apartment in Laureles.` |
| 10 | Borrar, con la confirmación | `Delete my apartment in Laureles permanently.` |
| 11 | Los tres casos negativos | Los prompts de `review.test_cases.negative` |
| 12 | Repetir el caso 1 en la app de ChatGPT para celular | `Show me my published properties in Conexory.` |
| 13 | Conexory, Configuración, «Apps conectadas» | "The agent can revoke access at any time." |
