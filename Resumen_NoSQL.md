# Proyecto: Base de Datos SIMIT - Módulos NoSQL y Cloud

A continuación se presenta el diseño técnico de los módulos para cumplir con los criterios de la rúbrica (**Excelente**), basados en el dataset real de multas `Historial_de_Multas_reportados_en_el_SIMIT`.

---

## 1. Módulo NoSQL (15 pts)

Para un sistema nacional de multas (SIMIT), las consultas ciudadanas por placa son el cuello de botella. Un modelo relacional requeriría `JOINs` pesados. Por ello, usaremos una base de datos orientada a documentos como caché de lectura rápida.

**Base de Datos Seleccionada:** MongoDB

### Modelo Documental (Vista Materializada)

Se diseñó la colección `vehiculos_historial` utilizando un patrón de **Documento Anidado (Embedded Document)**. En lugar de tener una multa por documento, agrupamos todas las multas bajo un mismo vehículo (`PLACA`).

```json
{
  "_id": "MIK715",
  "placa": "MIK715",
  "tiene_deuda_activa": true,
  "total_deuda": 414058,
  "multas": [
    {
      "vigencia": 2019,
      "fecha_multa": "2019-01-25T00:00:00Z",
      "valor_multa": 414058,
      "departamento": "Santander",
      "ciudad": "Bucaramanga",
      "pagado": false
    }
  ],
  "relational_owner_id": 10543987, 
  "ultima_actualizacion": "2026-05-18T10:00:00Z"
}
```

**Claves de Partición e Índices:**
*   **Clave de Partición / Índice Único:** `placa`. Permite que la búsqueda de un ciudadano sea `O(1)`, devolviendo todo su historial en milisegundos.
*   **Índices Secundarios:** `multas.departamento` (para analítica regional) y `tiene_deuda_activa` (para campañas de cobro).

### Integración Mínima con el Dominio Relacional
El sistema transaccional core (pagos, registro de nuevos infractores por policías de tránsito) sigue viviendo en una **Base de Datos Relacional (ej. PostgreSQL)**. 
Cada vez que se registra o paga una multa en SQL, se lanza un evento asíncrono (ej. vía RabbitMQ/Kafka) que actualiza este documento en MongoDB. MongoDB actúa exclusivamente como una **Caché Analítica y de Lectura Rápida** para el portal ciudadano.

### Consultas y Aggregations (Más de 2 consultas útiles)

**1. Consulta Operativa:** Buscar todos los vehículos en un departamento específico que tengan deudas activas mayores a cero.
```javascript
db.vehiculos_historial.find({ 
    "multas.departamento": "Santander", 
    "tiene_deuda_activa": true 
})
```

**2. Aggregation 1 (Analítica Financiera):** Calcular el total de dinero sin recaudar (multas no pagadas) agrupado por Departamento.
```javascript
db.vehiculos_historial.aggregate([
  { $unwind: "$multas" },
  { $match: { "multas.pagado": false } },
  { 
    $group: {
      _id: "$multas.departamento",
      cartera_por_cobrar: { $sum: "$multas.valor_multa" },
      total_infracciones: { $sum: 1 }
    }
  },
  { $sort: { cartera_por_cobrar: -1 } }
])
```

**3. Aggregation 2 (Analítica Temporal):** Contar el volumen histórico de multas emitidas por cada año (`VIGENCIA`), útil para ver tendencias de infracciones.
```javascript
db.vehiculos_historial.aggregate([
  { $unwind: "$multas" },
  {
    $group: {
      _id: "$multas.vigencia",
      cantidad_multas_emitidas: { $sum: 1 }
    }
  },
  { $sort: { _id: 1 } }
])
```

---

## 2. Arquitectura en la Nube (10 pts)

Se propone una arquitectura **Serverless (Sin Servidor) en AWS**, ideal para manejar los picos de tráfico del SIMIT y procesar archivos CSV pesados automáticamente.

### Diagrama de Arquitectura (AWS)

```mermaid
graph TD
    Ciudadano[Portal Ciudadano] -->|Consulta Placa| APIGW[Amazon API Gateway]
    Admin[Admin SIMIT] -->|Sube archivo CSV| S3[(Amazon S3 - Blob Storage)]
    
    subgraph AWS Cloud Architecture
        APIGW --> LambdaQuery[AWS Lambda: API Consulta]
        S3 -->|Trigger Automático| LambdaProcesador[AWS Lambda: Procesador CSV]
        
        LambdaProcesador -->|Inserta Historial| DynamoDB[(Amazon DynamoDB - NoSQL)]
        LambdaProcesador -->|Inserta Pagos| RDS[(Amazon RDS - SQL)]
        
        LambdaQuery -->|Lee Caché ultrarrápida| DynamoDB
        
        IAM[AWS IAM] -.->|Asigna Roles/Permisos| LambdaProcesador
        Secrets[AWS Secrets Manager] -.->|Credenciales DB| LambdaProcesador
        CloudWatch[Amazon CloudWatch] -.->|Logs / Métricas| LambdaQuery
    end
```

### Justificación de Componentes (Mapeo Excelente)

1.  **Compute Core (AWS Lambda):** Se usa como motor de procesamiento. Si se sube un CSV de 5 millones de registros a S3, Lambda se activa automáticamente, lo procesa y se apaga. Es más barato que mantener una Máquina Virtual (VM) encendida 24/7.
2.  **BD Gestionada (Amazon DynamoDB):** Es la implementación NoSQL nativa de AWS. Ofrece latencias de un solo dígito de milisegundo, perfecto para buscar la `PLACA`.
3.  **Almacenamiento (Amazon S3):** `Blob Storage` inmutable donde aterrizan todos los archivos CSV originales de FCM/SIMIT para temas de auditoría y copias de seguridad (Data Lake).
4.  **Seguridad (IAM & Secrets Manager):** `IAM` garantiza que la Lambda pública de consulta no tenga permisos de escritura. `Secrets Manager` guarda la contraseña de la base de datos relacional (Amazon RDS) encriptada.
5.  **Observabilidad (Amazon CloudWatch):** Recolecta métricas de cuántos ciudadanos consultan el SIMIT por minuto y guarda los logs de errores si alguna fila del CSV viene corrupta.

### Evidencia de Despliegue / PoC (Comandos AWS CLI)

A continuación, los comandos que demuestran cómo desplegar esta infraestructura vía terminal (Prueba de Concepto):

```bash
# 1. Crear el Bucket de Almacenamiento S3 para los CSV
aws s3api create-bucket \
    --bucket simit-data-lake-csv \
    --region us-east-1

# 2. Crear la Tabla NoSQL Gestionada en DynamoDB (Partición por placa)
aws dynamodb create-table \
    --table-name VehiculosHistorial \
    --attribute-definitions AttributeName=placa,AttributeType=S \
    --key-schema AttributeName=placa,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region us-east-1

# 3. Guardar contraseña de RDS de forma segura en Secret Manager
aws secretsmanager create-secret \
    --name db-password-simit \
    --secret-string "SuperSecret123!"

# 4. Desplegar la función Compute (Lambda) de procesamiento
aws lambda create-function \
    --function-name ProcesarCSVSimit \
    --runtime python3.11 \
    --role arn:aws:iam::123456789012:role/RolLambdaSIMIT \
    --handler main.handler \
    --zip-file fileb://codigo_procesador.zip
```
