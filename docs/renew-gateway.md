# Prueba RENEW – Hasta la pasarela de pago

Esta prueba valida una campaña **RENEW** (login, filtrado, blast y recepción del email), completa los campos autorizados de QA, dibuja la firma y envía el formulario para mostrar la pasarela. Se detiene en la pasarela, antes de introducir datos de tarjeta o realizar un pago.

## Cómo ejecutarla

```bash
npm run test:renew:complete:visual
```

If the blast has already been started and its context is saved, resume without creating another blast:

```bash
npm run test:renew:resume:visual
```

## Propósito

- Garantizar que la campaña se crea y el email llega correctamente.
- Crear el blast con `quantity=10` usando la fuente `blast_clean_v2`.
- Confirmar que el enlace del correo abre el formulario RENEW.
- Abrir el diálogo de firma, dibujarla y guardarla para mostrar la pasarela.
- Asegurar que la pasarela y su botón de pago están visibles, sin ingresar datos de tarjeta ni pulsar el botón de pago.

**Importante:** Esta prueba sí envía el formulario del registro de QA para revelar la pasarela. No se introducen datos de tarjeta, no se pulsa el botón de pago y no se realiza ningún cargo.

## Detalles técnicos

- **Archivo de test:** `tests/e2e/renew-complete.spec.js`
- **Script npm:** `test:renew:complete:visual`
- **Variables de entorno requeridas:** `BASE_URL`, `QA_USERNAME`, `QA_PASSWORD`, `MAILBOX_*`, `FORM_TEST_*`.
- **Filtro de asunto:** usa `RENEW_EXPECTED_SUBJECT` si está definido; de lo contrario busca `Annual Report`, `Renew` o `Postmark`. No hereda `EMAIL_EXPECTED_SUBJECT`, que puede pertenecer a otra campaña.
- **CTA del correo:** reconoce también enlaces con el texto `File Your [year] Annual Report`.
- **Timeout total:** 240 s.
- **Pausas visuales:** `FORM_VISUAL_PAUSE_MS=1000`, `PAYMENT_GATE_VISUAL_PAUSE_MS=10000`.

## Registro de ejecución

Al finalizar la prueba, el log incluye la siguiente línea para identificar el estado:

```
RENEW_PAYMENT_GATEWAY_READY_FOR_MANUAL_VALIDATION
```

Esta marca permite a los equipos de QA saber que la prueba llegó a la pasarela de pago y está lista para una validación manual si fuera necesario.
