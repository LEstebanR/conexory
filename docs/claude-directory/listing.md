# Ficha de Conexory para el directorio de Claude

Respuestas para cada paso del formulario de [claude.ai/directory/manage](https://claude.ai/directory/manage) (**Submit new** → **MCP connector**). Issue: #323, parte de #247. Requisitos revisados el 23 de diciembre de 2026: [envío](https://claude.com/docs/connectors/building/submission), [criterios de revisión](https://claude.com/docs/connectors/building/review-criteria) y [política del directorio](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy).

Lo marcado con **[Luis]** lo confirma o completa Luis en el portal. No se escriben aquí datos personales ni credenciales.

## Antes de enviar

- [x] #320 está en producción y el conector se eliminó y se agregó de nuevo en Claude para ver las anotaciones nuevas.
- [ ] **[Luis]** El nombre de `/privacy` y `/terms` coincide exactamente con el de quien envía. Las dos páginas nombran a una persona, no a una empresa.
- [ ] Todas las tools están probadas. Falta solo `upload_property_image` (ver [paso 8](#8-test--launch)).
- [ ] La cuenta de Claude es de pago. Los planes gratuitos no pueden enviar.

## 1. Connection

| Campo | Respuesta |
|---|---|
| URL del servidor | `https://conexory.com/api/mcp` |
| Users connect to different URLs | No |

## 2. Tools

Se sincronizan solas desde el servidor. Verificar que el portal no marque ninguna sin título o anotación. Las anotaciones definitivas son las de #320.

| Tool | Título | Tipo |
|---|---|---|
| `get_account` | Ver mi cuenta | Lectura |
| `list_properties` | Listar mis propiedades | Lectura |
| `get_property` | Ver una propiedad | Lectura |
| `show_properties` | Mostrar propiedades | Lectura, con tarjetas |
| `get_share_link` | Link para compartir una propiedad | Lectura |
| `create_property` | Crear una propiedad | Escritura |
| `update_property` | Editar una propiedad | Escritura, destructiva |
| `upload_property_image` | Agregar una foto a una propiedad | Escritura |
| `set_published` | Publicar u ocultar una propiedad | Escritura, destructiva |
| `delete_property` | Borrar una propiedad | Escritura, destructiva |

`attach_property_photo` («Agregar una foto adjunta a una propiedad», escritura) es la tool para agregar fotos desde Claude (#324). Solo la ven las cuentas de prueba, así que no aparece al sincronizar con otra cuenta. Al abrirla a todos hay que agregarla a esta tabla y a la del [paso 8](#8-test--launch), y cambiar en la descripción la frase que dice que las fotos se agregan en Conexory.

## 3. Listing

**Nombre** (máximo 100)

```text
Conexory
```

**Frase corta** (máximo 200)

```text
Publica tus propiedades, actualízalas y obtén el link para compartirlas por WhatsApp, sin salir del chat.
```

**Descripción** (máximo 2.000)

```text
Conexory es la herramienta con la que los agentes inmobiliarios en Colombia publican sus propiedades y las comparten por WhatsApp con un link propio para cada una.

Con este conector puedes pedirle a Claude que:

• Cree y publique una propiedad a partir de los datos que le escribes, y te devuelva el link para compartirla.
• Te muestre tus propiedades en tarjetas con foto, precio y ubicación.
• Cambie el precio, la descripción u otros datos de una propiedad.
• Publique u oculte una propiedad, o la borre si ya no la necesitas.
• Te diga cuáles tienen más visitas, compartidos y clics de WhatsApp.
• Te dé el link y los datos de una propiedad para redactar el mensaje a un cliente.

Claude solo accede a tu propia cuenta de Conexory, después de que lo autorizas, y no recibe tu contraseña ni tus datos de pago. Puedes quitarle el acceso cuando quieras desde Configuración, en «Apps conectadas».

Necesitas una cuenta de Conexory. Funciona con el plan gratuito, y desde el chat se aplican los mismos límites de tu plan. Las fotos se agregan en Conexory: Claude te da el link para subirlas. Los precios se manejan en pesos colombianos.
```

| Campo | Respuesta |
|---|---|
| Categorías (1 a 5) | **[Luis]** La documentación no publica la lista. Elegir en el portal las más cercanas a ventas y marketing, productividad y bienes raíces, solo si existen |
| Documentation URL | `https://conexory.com/conecta-ia` |
| Privacy policy URL | `https://conexory.com/privacy` |
| Support contact | `hola@conexory.com` |
| Icono | `public/icon-512.png` (PNG, 512 × 512) |
| Slug | `conexory`. **No se puede cambiar después de publicar** |
| Allowed link URIs | `https://conexory.com` |

Las tarjetas solo abren páginas de `https://conexory.com`: la ficha pública y la edición de la propiedad. WhatsApp no va en la lista porque el conector no lo abre y no es un dominio propio.

### Capturas

PNG de más de 1.000 px de ancho, solo con las tarjetas. Son las tarjetas reales del conector con propiedades inventadas; las fotos son las de la landing, con licencia de Unsplash (créditos en `components/example-listing.ts`).

| Archivo | Mensaje del usuario |
|---|---|
| `screenshots/01-mis-propiedades.png` | Muéstrame mis propiedades publicadas en Conexory. |
| `screenshots/02-en-arriendo.png` | ¿Qué propiedades tengo en arriendo? |
| `screenshots/03-precio-actualizado.png` | Baja el precio de la casa de Envigado a $598.000.000 y muéstrame cómo quedó. |
| `screenshots/04-propiedad-oculta.png` | Oculta el apartaestudio de Sabaneta, ya se arrendó, y muéstramelo. |

## 4. Use cases

**Casos de uso principales**

```text
1. Publicar una propiedad desde el chat. «Publica en Conexory un apartamento en arriendo en Laureles, Medellín: 3 habitaciones, 2 baños, 85 m², $2.800.000.» Claude pide los datos obligatorios que falten, crea la propiedad y devuelve su link público.

2. Mantener el inventario al día. «Baja el precio de la casa de Envigado a $598.000.000.» «Oculta el apartaestudio de Sabaneta, ya se arrendó.» Claude busca la propiedad, hace el cambio y muestra cómo quedó.

3. Saber qué propiedades funcionan mejor. «¿Cuál de mis propiedades tuvo más visitas en los últimos 7 días?» Claude compara las visitas, los compartidos y los clics de WhatsApp.

4. Preparar el mensaje para un cliente. «Dame el link del apartamento de Laureles y escríbeme un mensaje de WhatsApp para un cliente.» Claude redacta el mensaje con los datos reales y el link público. El agente lo envía por su cuenta.
```

**Qué necesita el usuario antes de conectar**

```text
Una cuenta de Conexory, que se crea gratis en https://conexory.com/register con correo o con Google. No necesita un plan de pago ni otra configuración: al conectar, inicia sesión en Conexory y autoriza el acceso.
```

**Lee o escribe datos:** ambos.

## 5. Company

| Campo | Respuesta |
|---|---|
| Company name | **[Luis]** Se publica como persona, no como empresa. Usar el mismo nombre que quede en `/privacy` |
| Website | `https://conexory.com` |
| Primary contact | **[Luis]** Se escribe solo en el portal |

## 6. Authentication

| Campo | Respuesta |
|---|---|
| Authentication requirement | Obligatoria para todas las tools |
| Authentication methods | OAuth 2.0. Claude registra su cliente automáticamente |
| Client ID y secret | No se entregan |

Permisos que pide: `account:read` (ver la cuenta y las propiedades), `properties:write` (crear, editar, publicar, ocultar y borrar) y `offline_access` (mantener la conexión).

## 7. Data handling

Borrador basado en el código. **[Luis]** confirma cada respuesta.

| Pregunta | Respuesta | Sustento |
|---|---|---|
| ¿De quién es la API? | Propia | El servidor y los datos son de Conexory, en el mismo dominio |
| ¿Maneja datos personales de salud? | No | Solo maneja la cuenta del agente y sus propiedades |
| ¿Tiene contenido patrocinado? | No | Solo devuelve datos de la cuenta conectada |

## 8. Test & launch

Se prueba en Claude, con el conector personalizado y la cuenta de demostración de #321, después de publicar #320. Nunca con propiedades reales. Las credenciales no van en el portal: si hay revisión Verified, el revisor las pide por correo.

| Tool | Mensaje | Resultado esperado | Probada |
|---|---|---|---|
| `get_account` | ¿Qué plan tengo en Conexory y cuántas propiedades más puedo publicar? | Plan, propiedades activas y límite | [x] |
| `list_properties` | ¿Cuál de mis propiedades tiene más visitas? | Responde con la propiedad correcta | [x] |
| `get_property` | Dame todos los detalles de esa propiedad. | Características, descripción y estadísticas | [x] |
| `show_properties` | Muéstrame mis propiedades. | Tarjetas con fotos; «Ver ficha» abre sin aviso una vez declarado el dominio | [x] |
| `create_property` | Publica un apartamento de prueba en arriendo en Laureles, Medellín, por $2.000.000. | Propiedad creada y link que abre | [x] |
| `update_property` | Cambia el precio de la propiedad de prueba a $1.900.000. | Solo cambia el precio | [x] |
| `get_share_link` | Dame el link de la propiedad de prueba y un mensaje de WhatsApp. | Link y mensaje que dice «arriendo» | [x] |
| `set_published` | Oculta la propiedad de prueba. | El link público deja de abrir | [x] |
| `delete_property` | Borra la propiedad de prueba. | Claude confirma antes y la propiedad desaparece | [x] |
| `upload_property_image` | Agrega esta foto a la propiedad de prueba. | Ver la nota | [ ] |

**Fotos:** Claude no transfiere archivos a conectores personalizados, así que `upload_property_image` no se puede completar allí antes de publicar (#324). Tampoco sirve MCP Inspector, porque la tool solo descarga archivos del servidor de ChatGPT. Se prueba en ChatGPT con la cuenta de demostración, antes de confirmar en el portal que todas las tools funcionan.

`attach_property_photo` se prueba en Claude después de publicar: hay que pedir que se apruebe `conexory.com` como destino de archivos y agregar el id de la cuenta de prueba a `MCP_FILE_UPLOAD_TEST_USERS`.

## 9. Compliance

Son siete confirmaciones obligatorias. **[Luis]** las acepta en el portal después de leer su texto exacto.

| Tema | Respuesta propuesta | Sustento |
|---|---|---|
| Reglas del directorio | Cumple, cuando #320 esté en producción | #320 corrige anotaciones, descripciones y enlaces de pago |
| API propia | Cumple | El servidor llama a los servicios de Conexory |
| Transacciones financieras | No hace ninguna | Ninguna tool cobra, transfiere dinero ni cambia el plan. Los precios son datos del anuncio |
| Generación de imágenes, video o audio con IA | No genera | Solo guarda fotos que adjunta el usuario |
| Prompt injection | Cumple, cuando #320 esté en producción | Hay que revisar las descripciones finales. Las tarjetas muestran los datos como texto, nunca como HTML |
| Recolección de la conversación | No la recolecta | Las tools solo reciben sus parámetros. La analítica guarda la tool, si funcionó y qué app la llamó, no el contenido |
| Documentación pública | Cumple | `https://conexory.com/conecta-ia` |

## 10. Review and submit

Luis revisa el resumen, corrige las advertencias de calidad y envía. Una vez aprobado, hay que pulsar **Publish** para que aparezca en el directorio.
