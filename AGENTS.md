# AGENTS.md

# MyFlorida QA Automation

## Propósito

Este repositorio pertenece a la automatización QA independiente del ecosistema MyFlorida. Su objetivo es validar flujos E2E, campañas, email, formularios, firma, dominios y controles de pago sin depender del proyecto externo `sendemails`.

## Regla principal: independencia

El proyecto `sendemails` es externo y no debe modificarse ni reutilizarse funcionalmente.

Está prohibido:

- alterar `sendemails`
- tocar `sendemails/node_project`
- editar `sendemails/package.json`
- editar `sendemails/app.js`
- instalar dependencias dentro de `sendemails`
- importar código directo desde `sendemails`
- copiar credenciales, lógica o configuración desde `sendemails`
- crear enlaces simbólicos entre proyectos
- asumir que comparten runtime, base de datos, configuración o credenciales

La automatización debe interactuar con el sistema bajo prueba como un usuario, navegador o cliente externo.

## Principios clave

- La automatización prueba el sistema; no forma parte del sistema bajo prueba.
- No se inventa información del sistema real.
- No se asume ningún URL, endpoint, selector, token, dominio, valor de formulario, campaña o regla de negocio sin evidencia.
- Si falta información crítica, se señala qué falta, por qué hace falta y se solicita al usuario.
- Todo cambio debe ser incremental, pequeño y verificable.
- No se avanza a la siguiente fase sin validar la actual.

## Antes de modificar archivos

Antes de crear o cambiar código:

- revisar la estructura actual
- leer el archivo relevante antes de tocarlo
- revisar `package.json`
- comprobar dependencias y scripts existentes
- explicar el cambio mínimo necesario
- evitar sobrescrituras innecesarias

## Arquitectura base

La estructura mínima esperada es:

myflorida-qa-automation/
├── AGENTS.md
├── package.json
├── playwright.config.js
├── .env
├── .env.example
├── .gitignore
├── config/
│   ├── environment.js
│   ├── campaigns.js
│   ├── domains.js
│   └── selectors.js
├── src/
│   ├── auth/
│   ├── campaigns/
│   ├── blasts/
│   ├── email/
│   ├── forms/
│   ├── domains/
│   ├── payment/
│   ├── evidence/
│   ├── reporting/
│   └── utils/
├── tests/
│   ├── smoke/
│   ├── authentication/
│   ├── campaigns/
│   ├── email/
│   ├── forms/
│   ├── domains/
│   └── payment/
├── test-data/
├── evidence/
├── reports/
└── docs/

No se crean todos los directorios a la vez si aún no son necesarios.

## Calidad y diseño

- cada módulo debe tener una responsabilidad clara
- evitar archivos gigantes o funciones con demasiadas responsabilidades
- evitar lógica duplicada y magic strings
- usar Page Objects solo cuando aporten valor real
- separar datos de prueba del código
- preferir locators robustos de Playwright: `getByRole`, `getByLabel`, `getByText`, `getByPlaceholder`, `getByTestId`
- evitar XPath salvo que sea imprescindible

## Entornos, seguridad y configuración

- soportar ambientes: local, development, staging y production
- nunca asumir producción por defecto
- no ejecutar pruebas destructivas contra producción sin autorización explícita
- manejar datos sensibles en `.env`
- `.env` no debe versionarse
- `.env.example` debe existir con nombres de variables pero sin secretos reales
- nunca guardar credenciales, tokens, cookies, tarjetas, CVV ni datos bancarios en código
- no imprimir secretos en logs ni reportes
- no incluir secretos en screenshots ni evidencias
- ignorar al menos: `.env`, `node_modules/`, `playwright-report/`, `test-results/`, `evidence/`, `reports/generated/`

## Playwright y pruebas

La configuración centralizada debe incluir:

- baseURL
- Chromium
- headless/headed
- timeout
- retries limitados
- screenshots
- traces
- videos
- HTML report
- JSON report

Los retries solo se usan para errores transitorios y deben quedar registrados. Un error consistente termina como `FAILED`.

## Smoke test inicial

La primera prueba debe comprobar únicamente:

1. que Playwright funciona
2. que Chromium puede iniciarse
3. que una página puede abrirse
4. que la prueba puede ejecutarse
5. que el reporte puede generarse

Si no existe una URL autorizada de testing, se usa una estrategia local segura o se solicita la URL al usuario.

## Roadmap inicial

Fase 1: base del proyecto + Playwright
Fase 2: environment + configuración
Fase 3: authentication
Fase 4: campaigns
Fase 5: blasts
Fase 6: email validation
Fase 7: forms
Fase 8: signature validation
Fase 9: domain validation
Fase 10: payment gate
Fase 11: evidence management
Fase 12: reporting
Fase 13: QA dashboard
Fase 14: integración de resultados / API

No se avanza automáticamente a la siguiente fase sin validar la actual.

## Flujos funcionales esperados

Los flujos principales que se automatizarán son:

- campaña
- blast
- recepción de email
- validación del CTA
- apertura del formulario
- validación del formulario
- firma
- validación de firma
- llegada a payment
- validación del payment page
- stop antes del pago real
- validación de dominios
- evidencias
- reporte

## Payment gate

La automatización no debe realizar pagos reales. Debe detenerse antes de:

- introducir número de tarjeta
- introducir CVV
- enviar pago
- confirmar una transacción real

Estado principal: `PAYMENT_READY_FOR_MANUAL_VALIDATION`

## Estados de prueba

Usar estados consistentes:

- PENDING
- RUNNING
- PASSED
- FAILED
- BLOCKED
- SKIPPED
- NOT_APPLICABLE
- PAYMENT_READY_FOR_MANUAL_VALIDATION

## Evidencias y reporting

Las pruebas deben generar evidencia útil:

- screenshots
- traces
- videos
- logs
- JSON results

Las evidencias deben permitir responder:

- qué ocurrió
- cuándo ocurrió
- qué test falló
- dónde falló
- en qué ambiente
- cuál era la campaña
- cuál fue el error

Reporte inicial recomendado:

- Playwright HTML report
- JSON report

## Manejo de errores

Los errores deben incluir contexto útil:

- mensaje
- test
- paso
- evidencia cuando corresponda

Ejemplo:

Expected: Payment page visible
Actual: Payment page was not detected
Evidence: screenshot path

## Documentación

Las decisiones importantes deben mantenerse en `docs/` y no duplicarse innecesariamente entre `AGENTS.md`, `README.md` y `docs/`.

## Definición de hecho

Una tarea se considera terminada solo cuando:

1. el código está implementado
2. el código puede ejecutarse
3. el test correspondiente funciona
4. los errores fueron corregidos
5. la estructura es coherente
6. no hay secretos expuestos
7. el usuario puede reproducir el resultado

## Regla final

- El proyecto es `myflorida-qa-automation`.
- `sendemails` es externo y no debe tocarse.
- No se inventa ni se asume información del sistema real.
- Todo se hace de manera modular, segura, verificable y mantenible.
- La prioridad inicial es construir una base sólida de Playwright antes de automatizar campañas, emails, formularios, firmas o pagos.
