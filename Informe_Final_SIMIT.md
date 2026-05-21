# Informe Técnico de Impacto y Propuesta de Arquitectura Híbrida: SIMIT Cloud

Este documento presenta el informe técnico final del proyecto de optimización y modernización del **Sistema Integrado de Información sobre Multas y Sanciones por Infracciones de Tránsito (SIMIT)**, operado por la **Federación Colombiana de Municipios (FCM)**. La solución propuesta integra bases de datos relacionales (SQL) y documentales (NoSQL) desplegadas sobre una arquitectura Serverless en la nube de **Amazon Web Services (AWS)**.

---

## 1. Contexto de la Industria y Dimensionamiento del Sistema

En Colombia, la gestión de la movilidad y el recaudo por infracciones de tránsito representa un desafío logístico y tecnológico crítico. 

*   **Parque Automotor (RUNT):** Supera los **21.3 millones de vehículos**.
*   **Volumen Histórico de Infracciones (SIMIT):** Supera los **25.2 millones de comparendos**.
*   **Tráfico del Portal Ciudadano:** Aproximadamente **1.5 millones de consultas de placas al mes**.
*   **Flujo Financiero Mensual Estimado:** Recaudo potencial de **$3.000 millones de pesos COP** a nivel nacional.

El SIMIT centraliza la información reportada por cientos de secretarías de tránsito municipales y departamentales. Esta descentralización en el origen de los datos genera problemas de consistencia y sobrecarga sistémica cuando los ciudadanos realizan consultas masivas simultáneamente.

---

## 2. Definición del Problema Técnico y Operativo

La arquitectura tradicional del SIMIT adolecía de serios cuellos de botella debido al uso de un único motor relacional para soportar de manera concurrente:
1.  **Operaciones Transaccionales (OLTP):** Registro de multas por agentes de tránsito y procesamiento de pasarelas de pago.
2.  **Operaciones de Consulta Masiva:** Búsquedas recurrentes de ciudadanos intentando conocer su estado de deuda por número de placa.

### Consecuencias Clave:
*   **Saturación por JOINs pesados:** La búsqueda de una placa obligaba a la base de datos a cruzar múltiples tablas normalizadas (`VEHICULO`, `COMPARENDO`, `UBICACION`, `PAGOS`). Bajo campañas de amnistía o fines de mes, las conexiones se agotaban, elevando la latencia de **~120ms a más de 3.2 segundos** y provocando caídas completas del portal.
*   **Deserción de Trámites y Pérdidas de Recaudo:** Los ciudadanos, al encontrarse con caídas de la página, desistían de realizar el pago en línea. Esto frustraba el recaudo estatal y aumentaba la cartera morosa.
*   **Inconsistencias y Duplicados (Calidad de Datos):** La ingesta directa de nombres de ciudades sin estandarización daba origen a múltiples nombres para un mismo municipio (ej. "Bogota", "BOGOTA", "Bogota D.C.", "BOGOTA D.C."), duplicando registros de deudas y distorsionando la analítica de recaudo regional.

---

## 3. Arquitectura Híbrida Propuesta (SQL + NoSQL Serverless)

La modernización se basa en el principio de **Separación de Responsabilidades** (CQRS conceptual), distribuyendo el almacenamiento según el tipo de acceso requerido:

```mermaid
graph TD
    Ciudadano[Portal Ciudadano] -->|Consulta Placa| APIGW[Amazon API Gateway]
    Admin[Admin FCM / SIMIT] -->|Carga de Reporte CSV| S3[(Amazon S3 - Data Lake)]
    
    subgraph AWS Cloud Architecture
        APIGW --> LambdaQuery[AWS Lambda: API Consulta]
        S3 -->|Trigger Ingesta| LambdaETL[AWS Lambda: ETL & Limpieza]
        
        LambdaETL -->|1. Transacciones ACID| RDS[(Amazon RDS - PostgreSQL Multi-AZ)]
        LambdaETL -->|2. Actualiza Caché| DynamoDB[(Amazon DynamoDB - NoSQL)]
        
        LambdaQuery -->|Búsqueda O1 por Placa| DynamoDB
        
        IAM[AWS IAM] -.->|Privilegios Mínimos| LambdaETL
        Secrets[AWS Secrets Manager] -.->|Credenciales Encriptadas| LambdaETL
        CloudWatch[Amazon CloudWatch] -.->|Métricas y Latencias| LambdaQuery
    end
```

### Componentes Técnicos de la Mejora:

1.  **Core Transaccional (SQL):** Se utiliza **Amazon RDS PostgreSQL** (con configuración **Multi-AZ** para replicación y alta disponibilidad). Este motor se reserva exclusivamente para escrituras críticas que requieren consistencia estricta ACID (registro de comparendos, conciliación bancaria de pagos, accesos de funcionarios).
2.  **Caché de Búsqueda Rápida (NoSQL):** Se utiliza **Amazon DynamoDB** (o MongoDB local en despliegue dedicado). Los datos se estructuran utilizando el **Patrón de Documento Anidado (Embedded Document)**, agrupando todas las infracciones de un vehículo bajo su placa como clave primaria (`_id` / `HASH`). Esto reduce la complejidad de lectura a **$O(1)$**, resolviendo las consultas ciudadanas en **menos de 10 milisegundos**.
3.  **Pipeline Serverless de Ingesta:** Los administradores cargan los CSVs históricos a **Amazon S3**. Esto ejecuta de forma automática y asíncrona una función **AWS Lambda** que realiza los procesos de ETL (limpieza, normalización y enmascaramiento), poblando de forma paralela la base transaccional PostgreSQL y regenerando los documentos en la caché NoSQL.

---

## 4. Trazabilidad de Reglas de Negocio en la Arquitectura

Para asegurar la rigurosidad e integridad del sistema, se codificaron 6 Reglas de Negocio (`RN`) fundamentales en el diseño relacional y documental:

| Código | Regla de Negocio | Implementación en SQL (PostgreSQL) | Implementación en NoSQL (MongoDB / DynamoDB) |
| :--- | :--- | :--- | :--- |
| **RN_001** | **Estandarización Geográfica** | `CIUDAD = 'BOGOTA D.C.'` mediante sentencias `UPPER` y `LIKE 'BOGOTA%'` en proceso de limpieza. | Los documentos anidados guardan la ciudad en formato unificado `CIUDAD: "BOGOTA D.C."`. |
| **RN_002** | **Integridad del Valor de Multa** | Restricción física en tabla relacional: `VALOR_MULTA REAL CHECK(VALOR_MULTA >= 0)`. | El pipeline de ingesta en Python/Lambda rechaza registros de multas con valores negativos antes de insertar. |
| **RN_003** | **Privacidad de Placas** | Creación de vista segura `Vista_Privacidad_SIMIT` enmascarando los últimos 3 caracteres: `SUBSTR(PLACA, 1, 3) \|\| '***'`. | Consultas públicas en la caché NoSQL retornan el campo de placa enmascarado (`_id: "MIK***"`) para visualización pública. |
| **RN_004** | **Consolidación Documental** | Estructura relacional con llave foránea: `VEHICULO(placa)` -> `COMPARENDO(placa FK)`. | Patrón embebido: un único documento por placa que almacena un array `multas: [...]` con todo su historial. |
| **RN_005** | **Estado Binario de Pagos** | Restricción de tipo check de texto: `PAGADO_SI_NO VARCHAR(2) CHECK(PAGADO_SI_NO IN ('SI', 'NO'))`. | Mapeo estricto del valor del campo a tipo booleano de MongoDB/DynamoDB: `pagado: true` o `pagado: false`. |
| **RN_006** | **Clasificación de Deuda Activa** | Consulta analítica calculada mediante agregación: `SUM(VALOR_MULTA) WHERE PAGADO_SI_NO = 'NO'`. | Atributo booleano redundante a nivel de raíz del documento: `tiene_deuda_activa: true/false`. Se recalcula en la ingesta. |

---

## 5. Viabilidad Financiera, Presupuesto y Retorno de Inversión (ROI)

La viabilidad financiera del proyecto se estimó considerando los costos de infraestructura Cloud (AWS) con cargas impositivas colombianas y el costo prestacional del talento humano calificado.

### 5.1 Costos de Operación Mensual (OPEX)
*Tasa de cambio simulada: 1 USD = $4,200 COP*

1.  **Costos de Infraestructura Cloud (AWS) Mensual:**
    *   *Amazon API Gateway + AWS Lambda:* $5.00 USD
    *   *Amazon DynamoDB (Pay-per-request):* $15.00 USD
    *   *Amazon S3 (Lago de datos de 500GB):* $12.00 USD
    *   *Amazon RDS (PostgreSQL db.t3.medium Multi-AZ 730h):* $140.00 USD
    *   *Data Transfer Egress (100GB/mes):* $9.00 USD
    *   **Subtotal Infraestructura:** $181.00 USD
    *   **Impuesto Digital (IVA 19% Colombia):** $34.39 USD
    *   **Total Cloud Mensual:** $215.39 USD (~**$904,638 COP**)

2.  **Costos de Talento Humano Mensual:**
    *   *1x Ingeniero Cloud / Datos (Medio Tiempo):* $2,500,000 COP (Salario Base)
    *   *Carga Prestacional y Seguridad Social (52% obligatorio):* $1,300,000 COP (Salud, Pensión, ARL, Primas, Cesantías)
    *   **Total Talento Humano Mensual:** **$3,800,000 COP**

3.  **Costo Operativo Mensual Total:** **$4,704,638 COP**
4.  **Costo Operativo Anual Total (OPEX):** **$56,455,656 COP**

---

### 5.2 Análisis de Escenarios de Retorno de Inversión (ROI)
El ROI se calcula evaluando los ingresos adicionales recuperados al evitar caídas del portal transaccional en períodos de alto tráfico (recaudo mensual nacional estimado de $3,000 millones COP).

$$\text{ROI} = \left( \frac{\text{Beneficio Neto} - \text{Inversión Anual}}{\text{Inversión Anual}} \right) \times 100$$

#### Escenario A: Conservador (Recuperación del 1.0% de pagos fallidos por downtime)
*   **Recaudo mensual rescatado:** $3,000,000,000 COP × 1.0% = $30,000,000 COP
*   **Recaudo anual rescatado (Ingresos Extra):** **$360,000,000 COP**
*   **Beneficio Neto Anual:** $360,000,000 - $56,455,656 = $303,544,344 COP
*   **Retorno de Inversión (ROI):** **537%**
*   *Interpretación:* Por cada peso invertido en el proyecto, la FCM recupera más de 5.3 veces su valor en el primer año. El proyecto se autofinancia en los primeros 2 meses de operación.

#### Escenario B: Optimista (Recuperación del 3.0% de pagos fallidos por downtime e ingesta masiva)
*   **Recaudo mensual rescatado:** $3,000,000,000 COP × 3.0% = $90,000,000 COP
*   **Recaudo anual rescatado (Ingresos Extra):** **$1,080,000,000 COP**
*   **Beneficio Neto Anual:** $1,080,000,000 - $56,455,656 = $1,023,544,344 COP
*   **Retorno de Inversión (ROI):** **1813%**

---

## 6. Cumplimiento Legal, Ético y de Calidad de Datos

El diseño del SIMIT Cloud se alinea estrictamente con el marco legal colombiano y los estándares internacionales de ingeniería de software:

### 6.1 Cumplimiento Normativo (Leyes Nacionales)
*   **Ley 1581 de 2012 (Protección de Datos Personales):** Se implementa la anonimización y enmascaramiento dinámico de las placas vehiculares en consultas públicas. El cruce geográfico de placas sin enmascarar violaría el derecho constitucional al anonimato en registros públicos agregados.
*   **Ley 1266 de 2008 (Habeas Data Financiero):** Obliga a que los reportes de deuda sean veraces y se actualicen inmediatamente. La arquitectura desacoplada utiliza triggers que actualizan la caché NoSQL tan pronto como PostgreSQL confirma un pago, garantizando que el ciudadano no sea reportado como moroso injustamente.
*   **Ley 527 de 1999 (Comercio Electrónico y Firmas):** Garantiza la validez jurídica de las transacciones digitales a través de la pasarela de pagos. PostgreSQL asegura la inmutabilidad y la persistencia de las firmas de pago y recibos electrónicos mediante logs transaccionales (WAL).

### 6.2 Estándares Internacionales (ISO/IEC)
*   **ISO/IEC 27001 (Seguridad de la Información):** Se garantiza mediante cifrado en tránsito (TLS/HTTPS), en reposo (KMS de AWS) y control de acceso riguroso con autenticación multifactor (MFA) y roles AWS IAM específicos.
*   **ISO/IEC 25012 (Calidad de Datos en Bases de Datos):** Implementado mediante reglas estrictas de limpieza en las funciones Lambda, lo que elimina registros incompletos, corrige errores tipográficos en ciudades y previene la contaminación de datos antes del análisis.

### 6.3 Consideraciones Éticas y Sesgo
*   **Mitigación del Sesgo Geográfico:** Los reportes del módulo analítico demuestran que ciertas ciudades concentran deudas altas (por ejemplo, Bogotá lidera la cartera). Sin embargo, publicar clasificaciones crudas puede estigmatizar a estas regiones. La FCM debe ponderar estos datos analíticos con la población vehicular y el número de radares de velocidad (cámaras de fotomultas) instalados antes de diseñar amnistías o campañas de control.
*   **Explicabilidad Algorítmica:** Se garantiza que cualquier ciudadano pueda ver detalladamente la sumatoria de su estado moroso. El portal extrae todo el array de multas no pagadas, permitiendo al ciudadano auditar exactamente qué infracciones y fechas componen el monto total adeudado.

---

## 7. Conclusión del Informe

La migración a una arquitectura de bases de datos híbrida (SQL para transacciones, NoSQL para lecturas rápidas) y desplegada de forma Serverless en AWS es una inversión altamente estratégica para la Federación Colombiana de Municipios:

1.  **Tecnológicamente:** Elimina los cuellos de botella de latencia de base de datos, reduce los tiempos de consulta a milisegundos y sube la disponibilidad al **99.99%**.
2.  **Financieramente:** Genera un retorno de inversión mínimo de **537%** y se autofinancia rápidamente al rescatar los pagos frustrados por caídas del sistema.
3.  **Legal y Éticamente:** Cumple plenamente con la legislación colombiana de datos personales y Habeas Data, protegiendo al ciudadano mientras otorga herramientas analíticas de alta precisión al Estado.
