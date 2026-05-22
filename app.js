// SIMIT Web Application - Core Controller

// Global state
let currentPlatesDb = DEMO_PLATES; // Fallback to demo plates
let activeCodeFile = 'sql';
let charts = {};
let privacyMode = true; // True = Masked, False = Full

// Try to fetch the full sample plates JSON (2.5MB) to expand the search capabilities
fetch('sample_plates.json')
    .then(response => response.json())
    .then(data => {
        currentPlatesDb = data;
        console.log(`Loaded full SIMIT sample plate database: ${Object.keys(data).length} plates available.`);
        document.getElementById('db-status-text').innerText = 'Base Datos: Local Completa';
    })
    .catch(err => {
        console.log("Using pre-packaged demo plates database (offline mode).");
        document.getElementById('db-status-text').innerText = 'Base Datos: Demo Desconectado';
    });

document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initPortalSearch();
    initAnalytics();
    initRoiCalculator();
    initArchitectureViewer();
    initRepositoryViewer();
    initPresentation();
});

// 1. Navigation Panel
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const targetTab = item.getAttribute('data-tab');

            // Toggle active menu item
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Toggle active content view
            tabContents.forEach(content => {
                content.classList.remove('active');
                if (content.id === targetTab) {
                    content.classList.add('active');
                }
            });

            // Re-render charts when switching to analytics tab to avoid sizing glitches
            if (targetTab === 'analitica') {
                setTimeout(updateAnalyticsCharts, 100);
            }
            if (targetTab === 'calculadora') {
                setTimeout(updateRoiCalculations, 100);
            }
        });
    });
}

// 2. Citizen Portal & Plates Search Simulation
function initPortalSearch() {
    const searchInput = document.getElementById('plate-input');
    const searchBtn = document.getElementById('search-btn');
    const quickTags = document.querySelectorAll('.plate-tag');
    const privacyToggle = document.getElementById('privacy-toggle');

    // Search trigger
    const triggerSearch = () => {
        const plateVal = searchInput.value.trim().toUpperCase();
        if (plateVal) {
            searchPlate(plateVal);
        }
    };

    searchBtn.addEventListener('click', triggerSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') triggerSearch();
    });

    // Quick plates tags clicks
    quickTags.forEach(tag => {
        tag.addEventListener('click', () => {
            const plate = tag.innerText;
            searchInput.value = plate;
            searchPlate(plate);
        });
    });

    // Privacy Masking toggle
    privacyToggle.addEventListener('change', (e) => {
        privacyMode = e.target.checked;
        // Re-execute current search if there is one
        const plateVal = searchInput.value.trim().toUpperCase();
        if (plateVal) {
            searchPlate(plateVal);
        }
    });

    // Initial search on load for MIK715
    searchPlate('MIK715');
}

function maskPlate(plate) {
    if (!plate || plate.length < 3) return plate;
    return plate.substring(0, 3) + '***';
}

function searchPlate(plate) {
    const resultsContainer = document.getElementById('portal-results-wrapper');
    const notFoundContainer = document.getElementById('portal-not-found');
    const statusBanner = document.getElementById('debt-status-banner');
    
    // Simulate latency for NoSQL vs SQL
    const sqlSpeed = Math.floor(Math.random() * 80) + 120; // 120ms - 200ms simulated
    const nosqlSpeed = (Math.random() * 4 + 2).toFixed(1); // 2ms - 6ms simulated

    const record = currentPlatesDb[plate];

    if (!record) {
        // Show not found
        resultsContainer.style.display = 'none';
        notFoundContainer.style.display = 'block';
        notFoundContainer.querySelector('.plate-name').innerText = plate;
        return;
    }

    // Record found
    notFoundContainer.style.display = 'none';
    resultsContainer.style.display = 'grid';

    const plateDisplay = privacyMode ? maskPlate(plate) : plate;

    // Set Status Banner
    if (record.tiene_deuda_activa) {
        statusBanner.className = 'debt-status-banner moroso';
        statusBanner.innerHTML = `
            <span>⚠️ VEHÍCULO CON DEUDAS ACTIVAS (ESTADO: MOROSO)</span>
            <span style="font-size: 1.25rem;">$ ${record.total_deuda.toLocaleString('es-CO', {minimumFractionDigits: 0})} COP</span>
        `;
    } else {
        statusBanner.className = 'debt-status-banner clean';
        statusBanner.innerHTML = `
            <span>✅ VEHÍCULO AL DÍA (ESTADO: PAZ Y SALVO)</span>
            <span style="font-size: 1.25rem;">$ 0 COP</span>
        `;
    }

    // Populate NoSQL JSON View
    const nosqlDoc = {
        "_id": plateDisplay,
        "placa": plateDisplay,
        "tiene_deuda_activa": record.tiene_deuda_activa,
        "total_deuda": record.total_deuda,
        "multas": record.multas.map(m => ({
            "vigencia": m.vigencia,
            "fecha_multa": m.fecha_multa,
            "valor_multa": m.valor_multa,
            "departamento": m.departamento,
            "ciudad": m.ciudad,
            "pagado": m.pagado
        })),
        "ultima_actualizacion": new Date().toISOString().substring(0, 10) + "T10:00:00Z"
    };

    document.getElementById('nosql-json-view').innerText = JSON.stringify(nosqlDoc, null, 2);

    // Populate SQL Relational Table View
    const sqlTableBody = document.getElementById('sql-table-body');
    sqlTableBody.innerHTML = '';
    
    record.multas.forEach((m, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-family: var(--font-mono);">${idx + 1}</td>
            <td style="font-family: var(--font-mono); font-weight: 600;">${plateDisplay}</td>
            <td style="font-family: var(--font-mono);">${m.vigencia}</td>
            <td>${m.fecha_multa}</td>
            <td style="font-family: var(--font-mono); font-weight: 600;">$ ${m.valor_multa.toLocaleString('es-CO', {minimumFractionDigits: 0})}</td>
            <td>${m.departamento}</td>
            <td>${m.ciudad}</td>
            <td><span class="paid-badge ${m.pagado ? 'si' : 'no'}">${m.pagado ? 'SI' : 'NO'}</span></td>
        `;
        sqlTableBody.appendChild(tr);
    });

    // Update performance display
    document.getElementById('sql-latency-text').innerText = `${sqlSpeed} ms`;
    document.getElementById('nosql-latency-text').innerText = `${nosqlSpeed} ms`;
    
    const factor = Math.round(sqlSpeed / parseFloat(nosqlSpeed));
    document.getElementById('latency-factor-val').innerText = `${factor}x`;

    const barSql = document.getElementById('perf-bar-sql');
    const barNoSql = document.getElementById('perf-bar-nosql');
    
    // Animate bars
    barSql.style.width = '100%';
    const pct = Math.max(2, (parseFloat(nosqlSpeed) / sqlSpeed) * 100);
    barNoSql.style.width = `${pct}%`;
}

// 3. Analytics Dashboard
function initAnalytics() {
    const normToggle = document.getElementById('norm-toggle');
    normToggle.addEventListener('change', () => {
        updateAnalyticsCharts();
    });
}

function updateAnalyticsCharts() {
    const isNormalized = document.getElementById('norm-toggle').checked;
    
    // Top Cities Chart Data
    let cityData = [];
    let cityLabels = [];
    if (isNormalized) {
        cityLabels = SUMMARY_STATS.top_cities_normalized.map(c => c[0]);
        cityData = SUMMARY_STATS.top_cities_normalized.map(c => c[1]);
        document.getElementById('analytics-sql-code').innerText = 
`-- NORMALIZACIÓN ACTIVA (ISO/IEC 25012)
-- Consolidación correcta de nombres. Ej: 'BOGOTA D.C.'
SELECT CIUDAD, DEPARTAMENTO, SUM(VALOR_MULTA) AS DEUDA_TOTAL
FROM Historial_de_Multas_reportados_en_el_SIMIT
WHERE PAGADO_SI_NO = 'NO'
GROUP BY CIUDAD, DEPARTAMENTO
ORDER BY DEUDA_TOTAL DESC LIMIT 10;`;
    } else {
        cityLabels = SUMMARY_STATS.top_cities_raw.map(c => c[0]);
        cityData = SUMMARY_STATS.top_cities_raw.map(c => c[1]);
        document.getElementById('analytics-sql-code').innerText = 
`-- ERROR DE CALIDAD: NORMALIZACIÓN INACTIVA
-- Variaciones de nombres no consolidadas ('Bogota', 'BOGOTA', etc.)
SELECT CIUDAD, DEPARTAMENTO, SUM(VALOR_MULTA) AS DEUDA_TOTAL
FROM Historial_de_Multas_reportados_en_el_SIMIT
WHERE PAGADO_SI_NO = 'NO'
GROUP BY CIUDAD, DEPARTAMENTO
ORDER BY DEUDA_TOTAL DESC LIMIT 10;`;
    }

    // 1. Top Cities Chart
    if (charts.cities) charts.cities.destroy();
    const ctxCities = document.getElementById('chart-cities').getContext('2d');
    charts.cities = new Chart(ctxCities, {
        type: 'bar',
        data: {
            labels: cityLabels.slice(0, 8),
            datasets: [{
                label: 'Deuda Activa (COP)',
                data: cityData.slice(0, 8),
                backgroundColor: 'rgba(59, 130, 246, 0.65)',
                borderColor: '#3b82f6',
                borderWidth: 1.5,
                borderRadius: 4
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: {
                        color: '#94a3b8',
                        callback: function(value) { return '$' + (value / 1e6).toFixed(0) + 'M'; }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#f8fafc', font: { weight: '600' } }
                }
            }
        }
    });

    // 2. Top Departments Chart
    if (charts.depts) charts.depts.destroy();
    const ctxDepts = document.getElementById('chart-depts').getContext('2d');
    charts.depts = new Chart(ctxDepts, {
        type: 'bar',
        data: {
            labels: SUMMARY_STATS.top_departments.map(d => d[0]).slice(0, 8),
            datasets: [{
                label: 'Deuda por Departamento (COP)',
                data: SUMMARY_STATS.top_departments.map(d => d[1]).slice(0, 8),
                backgroundColor: 'rgba(139, 92, 246, 0.65)',
                borderColor: '#8b5cf6',
                borderWidth: 1.5,
                borderRadius: 4
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: {
                        color: '#94a3b8',
                        callback: function(value) { return '$' + (value / 1e6).toFixed(0) + 'M'; }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#f8fafc', font: { weight: '600' } }
                }
            }
        }
    });

    // 3. Yearly Trend Chart
    if (charts.years) charts.years.destroy();
    const ctxYears = document.getElementById('chart-years').getContext('2d');
    charts.years = new Chart(ctxYears, {
        type: 'bar',
        data: {
            labels: SUMMARY_STATS.years.map(y => y[0]),
            datasets: [{
                label: 'Infracciones Reportadas',
                data: SUMMARY_STATS.years.map(y => y[1]),
                backgroundColor: 'rgba(16, 185, 129, 0.65)',
                borderColor: '#10b981',
                borderWidth: 1.5,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#f8fafc', font: { weight: '600' } }
                },
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                }
            }
        }
    });
}

// 4. ROI & Cost Cloud Calculator
function initRoiCalculator() {
    const sliders = [
        'queries-range', 'exchange-range', 'salary-range',
        'prestaciones-range', 'recaudo-range', 'recovery-range'
    ];

    sliders.forEach(id => {
        const element = document.getElementById(id);
        element.addEventListener('input', () => {
            updateSliderLabel(id, element.value);
            updateRoiCalculations();
        });
    });

    // Setup Presets
    document.getElementById('preset-conservador').addEventListener('click', () => {
        applyCalculatorPreset(1.0); // 1.0% Recovery Rate
        setPresetActive('preset-conservador');
    });
    
    document.getElementById('preset-optimista').addEventListener('click', () => {
        applyCalculatorPreset(3.0); // 3.0% Recovery Rate
        setPresetActive('preset-optimista');
    });

    // Initial run
    applyCalculatorPreset(1.0);
    setPresetActive('preset-conservador');
}

function setPresetActive(activeId) {
    document.querySelectorAll('.preset-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.getElementById(activeId).classList.add('active');
}

function updateSliderLabel(sliderId, value) {
    const valDisplay = document.getElementById(`${sliderId}-val`);
    if (sliderId === 'queries-range') {
        valDisplay.innerText = `${(value / 1e6).toFixed(1)} M`;
    } else if (sliderId === 'exchange-range') {
        valDisplay.innerText = `$ ${parseInt(value).toLocaleString('es-CO')} COP`;
    } else if (sliderId === 'salary-range') {
        valDisplay.innerText = `$ ${(value / 1e6).toFixed(1)} M COP`;
    } else if (sliderId === 'prestaciones-range') {
        valDisplay.innerText = `${value} %`;
    } else if (sliderId === 'recaudo-range') {
        valDisplay.innerText = `$ ${(value / 1e9).toFixed(1)} MM COP`;
    } else if (sliderId === 'recovery-range') {
        valDisplay.innerText = `${parseFloat(value).toFixed(1)} %`;
    }
}

function applyCalculatorPreset(recoveryRate) {
    document.getElementById('queries-range').value = 1500000;
    updateSliderLabel('queries-range', 1500000);
    
    document.getElementById('exchange-range').value = 4200;
    updateSliderLabel('exchange-range', 4200);
    
    document.getElementById('salary-range').value = 2500000;
    updateSliderLabel('salary-range', 2500000);
    
    document.getElementById('prestaciones-range').value = 52;
    updateSliderLabel('prestaciones-range', 52);
    
    document.getElementById('recaudo-range').value = 3000000000;
    updateSliderLabel('recaudo-range', 3000000000);
    
    document.getElementById('recovery-range').value = recoveryRate;
    updateSliderLabel('recovery-range', recoveryRate);

    updateRoiCalculations();
}

function updateRoiCalculations() {
    // Read input values
    const queries = parseFloat(document.getElementById('queries-range').value);
    const usdRate = parseFloat(document.getElementById('exchange-range').value);
    const salary = parseFloat(document.getElementById('salary-range').value);
    const prestPct = parseFloat(document.getElementById('prestaciones-range').value) / 100.0;
    const monthlyRecaudo = parseFloat(document.getElementById('recaudo-range').value);
    const recoveryPct = parseFloat(document.getElementById('recovery-range').value) / 100.0;

    // AWS Cloud costs simulation (base rates scale slightly with queries)
    const scaleFactor = queries / 1500000.0;
    const apiLambdaCostUsd = 5.0 * scaleFactor;
    const dynamoDbCostUsd = 15.0 * scaleFactor;
    const s3CostUsd = 12.0; // historical files, flat 500GB
    const rdsPostgresUsd = 140.0; // medium multi-AZ instance flat hourly
    const dataEgressUsd = 9.0 * scaleFactor;

    const subtotalCloudUsd = apiLambdaCostUsd + dynamoDbCostUsd + s3CostUsd + rdsPostgresUsd + dataEgressUsd;
    const digitalIvaUsd = subtotalCloudUsd * 0.19; // 19% IVA services
    const totalCloudUsd = subtotalCloudUsd + digitalIvaUsd;
    const totalCloudCop = totalCloudUsd * usdRate;

    // Human resources cost
    const salaryPrest = salary * prestPct;
    const totalTalentCop = salary + salaryPrest;

    // OPEX calculations
    const monthlyOpexCop = totalCloudCop + totalTalentCop;
    const annualOpexCop = monthlyOpexCop * 12.0;

    // Benefits calculations
    const monthlyRecoveredCop = monthlyRecaudo * recoveryPct;
    const annualRecoveredCop = monthlyRecoveredCop * 12.0;
    const annualNetBenefitCop = annualRecoveredCop - annualOpexCop;
    const roiPercentage = (annualNetBenefitCop / annualOpexCop) * 100.0;

    // Update UI numbers
    document.getElementById('calc-monthly-cloud').innerText = `$ ${Math.round(totalCloudCop).toLocaleString('es-CO')} COP`;
    document.getElementById('calc-monthly-talent').innerText = `$ ${Math.round(totalTalentCop).toLocaleString('es-CO')} COP`;
    document.getElementById('calc-monthly-opex').innerText = `$ ${Math.round(monthlyOpexCop).toLocaleString('es-CO')} COP`;
    
    document.getElementById('calc-annual-opex').innerText = `$ ${Math.round(annualOpexCop).toLocaleString('es-CO')} COP`;
    document.getElementById('calc-annual-recovery').innerText = `$ ${Math.round(annualRecoveredCop).toLocaleString('es-CO')} COP`;
    
    const benefitEl = document.getElementById('calc-annual-net');
    benefitEl.innerText = `$ ${Math.round(annualNetBenefitCop).toLocaleString('es-CO')} COP`;
    if (annualNetBenefitCop < 0) {
        benefitEl.style.color = 'var(--color-red)';
    } else {
        benefitEl.style.color = 'var(--color-green)';
    }

    // Update ROI Gauge
    const roiPercentEl = document.getElementById('calc-roi-percent');
    roiPercentEl.innerText = `${Math.round(roiPercentage)}%`;
    if (roiPercentage < 0) {
        roiPercentEl.style.backgroundImage = 'var(--gradient-red)';
    } else {
        roiPercentEl.style.backgroundImage = 'var(--gradient-purple)';
    }

    // SVG Circle Dashoffset animation (circle radius = 70, circumference = 2 * PI * 70 = 439.8 ≈ 440)
    const circleBar = document.getElementById('roi-circle-bar');
    // Scale ROI % to dashoffset. 0% = 440 offset, 500% = 0 offset (or cap at 500% for full circle)
    const maxGraphRoi = 537.0; // benchmark conservador
    const cappedRoi = Math.max(0, Math.min(maxGraphRoi, roiPercentage));
    const offset = 440 - (cappedRoi / maxGraphRoi) * 440;
    circleBar.style.strokeDashoffset = offset;

    // Render Doughnut Chart
    updateCostDoughnutChart(totalCloudCop, salary, salaryPrest);
}

function updateCostDoughnutChart(cloud, baseSalary, prestaciones) {
    if (charts.costDoughnut) charts.costDoughnut.destroy();
    
    const ctx = document.getElementById('chart-cost-breakdown').getContext('2d');
    charts.costDoughnut = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Nube AWS (Cloud)', 'Salario Base Ing.', 'Seguridad Social / Prest.'],
            datasets: [{
                data: [cloud, baseSalary, prestaciones],
                backgroundColor: [
                    '#3b82f6', // AWS Blue
                    '#a78bfa', // Purple
                    '#10b981'  // Emerald Green
                ],
                borderWidth: 1,
                borderColor: 'rgba(255, 255, 255, 0.05)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        color: '#94a3b8',
                        font: { family: 'Outfit', size: 11 },
                        padding: 15
                    }
                }
            },
            cutout: '70%'
        }
    });
}

// 5. Cloud Architecture Diagram Interactions
function initArchitectureViewer() {
    const nodes = document.querySelectorAll('.arch-node');
    const descriptions = document.querySelectorAll('.arch-node-desc');

    nodes.forEach(node => {
        node.addEventListener('click', () => {
            const nodeId = node.getAttribute('id');
            
            // Toggle description
            descriptions.forEach(desc => {
                desc.classList.remove('active');
                if (desc.getAttribute('data-node') === nodeId) {
                    desc.classList.add('active');
                }
            });
        });
    });
}

// 6. Project Code Repository Viewer
function initRepositoryViewer() {
    const repoItems = document.querySelectorAll('.repo-item');
    const codeDisplay = document.getElementById('repo-code-block');
    const fileTitle = document.getElementById('repo-file-title-text');
    const fileDesc = document.getElementById('repo-file-desc-text');
    const copyBtn = document.getElementById('copy-code-btn');

    const fileMap = {
        'sql': {
            title: 'Consultas_SQL.txt',
            desc: 'Sentencias DDL y DML para limpieza, normalización e informes analíticos en PostgreSQL.',
            content: CODE_SQL,
            lang: 'sql'
        },
        'nosql': {
            title: 'Script_NoSQL_SIMIT.json',
            desc: 'Estructuras documentales en formato JSON y pipelines de agregación analítica en MongoDB.',
            content: CODE_NOSQL,
            lang: 'json'
        },
        'rules': {
            title: 'Reglas_de_Negocio.csv',
            desc: 'Matriz de trazabilidad y mapeo de las 6 reglas de negocio clave (RN_001 a RN_006).',
            content: CODE_RULES,
            lang: 'csv'
        },
        'resumen': {
            title: 'Resumen_NoSQL.md',
            desc: 'Justificación arquitectónica, modelamiento conceptual, costeo inicial y comandos de despliegue en AWS CLI.',
            content: CODE_RESUMEN,
            lang: 'markdown'
        }
    };

    const loadFile = (fileKey) => {
        const fileInfo = fileMap[fileKey];
        if (!fileInfo) return;

        activeCodeFile = fileKey;
        fileTitle.innerText = fileInfo.title;
        fileDesc.innerText = fileInfo.desc;
        
        // Remove code highlighting tags
        codeDisplay.className = `language-${fileInfo.lang}`;
        codeDisplay.textContent = fileInfo.content;
        
        // Remove other active items
        repoItems.forEach(item => item.classList.remove('active'));
        document.querySelector(`.repo-item[data-file="${fileKey}"]`).classList.add('active');
    };

    repoItems.forEach(item => {
        item.addEventListener('click', () => {
            loadFile(item.getAttribute('data-file'));
        });
    });

    // Copy to clipboard
    copyBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(codeDisplay.textContent)
            .then(() => {
                const origText = copyBtn.innerHTML;
                copyBtn.innerHTML = '✨ ¡Copiado!';
                setTimeout(() => {
                    copyBtn.innerHTML = origText;
                }, 2000);
            })
            .catch(err => {
                console.error('Error copying code: ', err);
            });
    });

    // Load SQL by default
    loadFile('sql');
}

// 7. Pitch Presentation Slideshow
function initPresentation() {
    const SLIDES = [
        {
            number: 1,
            tag: 'Diapositiva 1',
            title: 'Portada y Título — Contexto y Frase Gancho',
            time: '0:00 – 0:45',
            metrics: [
                { value: '> 21.3M', label: 'Vehículos (RUNT)', color: 'blue' },
                { value: '> 25.2M', label: 'Multas Históricas', color: 'purple' },
                { value: '$3.000M', label: 'Recaudo Mensual COP', color: 'green' },
                { value: '1.5M', label: 'Consultas Mensuales', color: 'orange' }
            ],
            body: `<p>El sistema SIMIT centraliza toda la información de multas e infracciones de tránsito a nivel nacional en Colombia, administrado por la Federación Colombiana de Municipios.</p>
<p>Con un parque automotor que supera los <strong>21.3 millones de vehículos</strong> y un histórico de más de <strong>25.2 millones de multas</strong>, el portal mueve aproximadamente <strong>$3.000 millones de pesos al mes</strong> en recaudo.</p>
<p>A pesar de su importancia crítica, el sistema colapsaba constantemente. Hoy presentamos cómo rediseñamos y migramos el SIMIT a una <strong>arquitectura híbrida serverless en la nube</strong>, erradicando este cuello de botella técnico.</p>`,
            links: [],
            script: `"Buenos días. Imaginen esto: un ciudadano ingresa al portal del SIMIT el último día del mes para pagar su multa de tránsito, con la urgencia de renovar su licencia. En el momento en que va a dar clic en el botón de pago, la página se congela y colapsa. El ciudadano desiste y el Estado pierde liquidez inmediata.\n\nEn Colombia, el parque automotor supera los 21.3 millones de vehículos en el RUNT, y el SIMIT centraliza un histórico de más de 25.2 millones de multas, moviendo unos $3.000 millones de pesos al mes en recaudo. A pesar de su importancia crítica, el sistema colapsaba constantemente.\n\nHoy venimos a presentar cómo rediseñamos y migramos el SIMIT a una arquitectura híbrida serverless en la nube, erradicando este cuello de botella técnico y convirtiéndolo en un motor de rentabilidad pública."`
        },
        {
            number: 2,
            tag: 'Diapositiva 2',
            title: 'El Problema en Cifras',
            time: '0:45 – 1:45',
            metrics: [
                { value: '> 3.2s', label: 'Latencia JOINs SQL', color: 'red' },
                { value: '1.5M', label: 'Consultas/mes Bloqueando', color: 'orange' },
                { value: '3+', label: 'Variantes "Bogotá"', color: 'purple' }
            ],
            body: `<p>El problema radica en que el SIMIT tradicional operaba sobre un <strong>único motor relacional</strong> expuesto tanto a la carga transaccional como a las consultas ciudadanas masivas.</p>
<ul class="slide-points">
    <li><span class="point-icon">🐌</span> <strong>JOINs lentos:</strong> Consultar una placa implicaba cruzar pesadas tablas de vehículos, multas y geografía. En fechas límite, la concurrencia saturaba las conexiones.</li>
    <li><span class="point-icon">💸</span> <strong>Caídas del sistema de pagos:</strong> Las consultas masivas bloqueaban el sistema de pagos, traduciéndose en una fuga directa de recaudo para el Estado.</li>
    <li><span class="point-icon">📊</span> <strong>Duplicados geográficos:</strong> Aparecían variaciones como 'Bogota', 'BOGOTA' o 'Bogota D.C.', arruinando la analítica y generando cobros erróneos.</li>
</ul>`,
            links: [],
            script: `"El problema radica en que el SIMIT tradicional operaba sobre un único motor relacional expuesto tanto a la carga transaccional de los agentes de tránsito como a las 1.5 millones de consultas ciudadanas mensuales. Esto generaba tres fallas críticas de negocio:\n\nPrimero, JOINs lentos ya que consultar una placa implicaba cruzar pesadas tablas de vehículos, multas y geografía. En fechas límite, la concurrencia saturaba las conexiones de la base de datos central.\n\nSegundo: Las consultas masivas bloqueaban el sistema de pagos y se caía, traduciéndose en una fuga directa de recaudo para el Estado.\n\nY tercero, al consolidar información de cientos de municipios sin estándares estrictos, aparecían duplicados del tipo 'Bogota', 'BOGOTA' o 'Bogota D.C.'. Esto arruinaba la analítica y cobraba multas de forma errónea, violando la confianza ciudadana."`
        },
        {
            number: 3,
            tag: 'Diapositiva 3',
            title: 'Nuestra Propuesta Técnica — Solución Híbrida',
            time: '1:45 – 2:30',
            metrics: [
                { value: 'SQL', label: 'Core Transaccional (PostgreSQL)', color: 'blue' },
                { value: 'NoSQL', label: 'Caché Rápida (DynamoDB)', color: 'green' },
                { value: '< 10ms', label: 'Latencia de Consulta', color: 'cyan' },
                { value: 'Async', label: 'Sincronización Automática', color: 'purple' }
            ],
            body: `<p>Nuestra solución rompe el paradigma a través de una <strong>base de datos híbrida con separación de responsabilidades</strong>:</p>
<ul class="slide-points">
    <li><span class="point-icon">🐘</span> <strong>Core Transaccional (SQL):</strong> Las operaciones de pago y registros de infracciones permanecen en PostgreSQL, garantizando robustez y consistencia ACID.</li>
    <li><span class="point-icon">⚡</span> <strong>Caché de Lectura Rápida (NoSQL):</strong> Migramos los históricos de infracciones a un modelo documental en MongoDB / DynamoDB usando el patrón de Documento Anidado.</li>
    <li><span class="point-icon">🔄</span> <strong>Sincronización Asíncrona:</strong> Si hay un pago en PostgreSQL, este actualiza la caché de manera asíncrona. La ciudadanía consulta a velocidad récord sin tocar el motor de pagos.</li>
</ul>`,
            links: [
                { text: 'Ver Arquitectura Interactiva', icon: 'fa-network-wired', tab: 'inicio', color: '' }
            ],
            script: `"Nuestra solución rompe este paradigma a través de una base de datos híbrida con separación de responsabilidades:\n\nEl Core Transaccional (SQL): Donde las operaciones de pago y registros de infracciones permanecen en PostgreSQL, garantizando la robustez y consistencia de las propiedades ACID.\n\nLa Caché de Lectura Rápida (NoSQL): donde migramos los históricos de infracciones a un modelo documental en MongoDB / DynamoDB usando el patrón de Documento Anidado.\n\nAl consultar una placa, el portal web ya no cruza tablas en el motor SQL. Accede de forma directa a la caché NoSQL. Si hay un registro nuevo o un pago en PostgreSQL, este actualiza la caché de manera asíncrona. Así, la ciudadanía consulta a velocidad récord sin tocar el motor de pagos."`
        },
        {
            number: 4,
            tag: 'Diapositiva 4',
            title: 'Modelado SQL y Calidad de Datos',
            time: '2:30 – 3:30',
            metrics: [
                { value: 'ISO 25012', label: 'Estándar de Calidad', color: 'blue' },
                { value: 'Ley 1581', label: 'Enmascaramiento (MIK***)', color: 'orange' },
                { value: '$3.47M', label: 'Mora Bogotá (muestra)', color: 'red' },
                { value: 'RANK()', label: 'Función Ventana SQL', color: 'purple' }
            ],
            body: `<p>Para la ejecución, primero estructuramos el modelo relacional en PostgreSQL bajo <strong>Reglas de Negocio</strong>:</p>
<ul class="slide-points">
    <li><span class="point-icon">🧪</span> <strong>Calidad de Datos (ISO/IEC 25012):</strong> Scripts DML que estandarizan geográficamente los municipios con sentencias UPDATE, convirtiendo nombres a mayúsculas y eliminando duplicados.</li>
    <li><span class="point-icon">🔒</span> <strong>Privacidad (Ley 1581):</strong> Enmascaramos la información sensible mediante la Vista_Privacidad_SIMIT, ocultando los últimos tres caracteres de la placa (ej. 'MIK***').</li>
    <li><span class="point-icon">📈</span> <strong>Toma de Decisiones:</strong> Consulta analítica avanzada con RANK() OVER para rankear las ciudades con mayor cartera morosa, descubriendo que <strong>Bogotá lidera con $3.47 millones en la muestra</strong>.</li>
</ul>`,
            links: [
                { text: 'Abrir Portal Ciudadano', icon: 'fa-magnifying-glass', tab: 'portal', color: 'green' },
                { text: 'Ver Módulo Analítico', icon: 'fa-chart-column', tab: 'analitica', color: 'purple' }
            ],
            script: `"Para la ejecución, primero estructuramos el modelo relacional en PostgreSQL bajo Reglas de Negocio:\n\nPrimero Garantizamos Calidad de Datos (ISO/IEC 25012): Implementando scripts DML que estandarizan geográficamente los municipios. Con sentencias UPDATE, convertimos los nombres a mayúsculas y unificamos cualquier variación, eliminando duplicados.\n\nTambién Protegemos la Privacidad (Ley 1581): Enmascaramos la información sensible mediante la Vista_Privacidad_SIMIT, aplicando un operador para ocultar los últimos tres caracteres de la placa de los infractores (ej. 'ABC***'). Esto permite procesar estadísticas geográficas sin revelar la identidad de los ciudadanos.\n\nY Para la toma de decisiones: Diseñamos una consulta analítica avanzada usando la función de ventana RANK() OVER. Esto nos permitió rankear las ciudades con mayor cartera morosa, descubriendo que Bogotá lidera el ranking con $3.47 millones en la muestra, identificando exactamente dónde priorizar las amnistías de cobro."`
        },
        {
            number: 5,
            tag: 'Diapositiva 5',
            title: 'Modelado NoSQL y Pipelines de Agregación',
            time: '3:30 – 4:15',
            metrics: [
                { value: '_id: placa', label: 'Documento Anidado', color: 'green' },
                { value: '$unwind', label: 'Descomponer Array', color: 'cyan' },
                { value: '$match', label: 'Filtrar No Pagadas', color: 'orange' },
                { value: '$group', label: 'Agrupar por Depto.', color: 'purple' }
            ],
            body: `<p>En el módulo NoSQL, transformamos la estructura plana relacional en un diseño de <strong>Documentos Anidados en MongoDB</strong>, donde la placa es el identificador único (<code>_id</code>).</p>
<p>Cada documento almacena los datos globales del vehículo, un booleano de deuda activa y un array con el historial de sus multas.</p>
<ul class="slide-points">
    <li><span class="point-icon">📦</span> Pipeline de agregación: <strong>$unwind</strong> para descomponer el array de multas.</li>
    <li><span class="point-icon">🔍</span> <strong>$match</strong> para filtrar las no pagadas.</li>
    <li><span class="point-icon">📊</span> <strong>$group</strong> para sumar el valor adeudado por cada departamento.</li>
</ul>
<p>El resultado es un cálculo inmediato de la cartera por cobrar nacional con un <strong>impacto mínimo en infraestructura</strong>.</p>`,
            links: [
                { text: 'Ver Scripts NoSQL', icon: 'fa-folder-open', tab: 'repositorio', color: 'purple' }
            ],
            script: `"En el módulo NoSQL, transformamos la estructura plana relacional en un diseño de Documentos Anidados en MongoDB, donde la placa es el identificador único (_id). Cada documento almacena los datos globales del vehículo, un booleano de deuda activa y un array con el historial de sus multas.\n\nPara la analítica financiera del negocio ya no necesitamos hacer cruces de tablas, sino que ejecutamos un pipeline de agregación aplicando $unwind para descomponer el array de multas, filtramos las no pagadas con $match, y agrupamos con $group para sumar el valor adeudado por cada departamento.\n\nEl resultado es un cálculo inmediato de la cartera por cobrar nacional con un impacto mínimo en infraestructura."`
        },
        {
            number: 6,
            tag: 'Diapositiva 6',
            title: 'Arquitectura de Nube en AWS',
            time: '4:15 – 5:00',
            metrics: [
                { value: 'S3', label: 'Data Lake Histórico', color: 'blue' },
                { value: 'Lambda', label: 'ETL + Consultas', color: 'orange' },
                { value: 'RDS', label: 'PostgreSQL Multi-AZ', color: 'blue' },
                { value: 'DynamoDB', label: 'Caché NoSQL', color: 'green' },
                { value: 'API GW', label: 'Enrutador Seguro', color: 'purple' },
                { value: 'IAM', label: 'Privilegios Mínimos', color: 'cyan' }
            ],
            body: `<p>Desplegamos esta solución en una arquitectura <strong>100% Serverless sobre AWS</strong>:</p>
<ul class="slide-points">
    <li><span class="point-icon">📁</span> El administrador de la FCM carga los reportes CSV en <strong>Amazon S3</strong>.</li>
    <li><span class="point-icon">⚙️</span> Esto activa automáticamente una función <strong>AWS Lambda</strong> que limpia los datos, registrando las transacciones en <strong>RDS PostgreSQL Multi-AZ</strong> y poblando la caché analítica en <strong>Amazon DynamoDB</strong>.</li>
    <li><span class="point-icon">🌐</span> Cuando el ciudadano consulta su placa, la petición pasa por <strong>Amazon API Gateway</strong> hacia una Lambda de consulta que extrae el registro de DynamoDB.</li>
    <li><span class="point-icon">🛡️</span> Seguridad administrada con <strong>AWS IAM</strong> (privilegios mínimos), <strong>Secrets Manager</strong> (contraseñas encriptadas) y <strong>CloudWatch</strong> (monitoreo en tiempo real).</li>
</ul>`,
            links: [
                { text: 'Ver Diagrama Interactivo', icon: 'fa-network-wired', tab: 'inicio', color: '' }
            ],
            script: `"Desplegamos esta solución en una arquitectura 100% Serverless sobre AWS.\n\nEl administrador de la FCM carga los reportes CSV de las secretarías de tránsito en Amazon S3. Esto activa de forma automática una función AWS Lambda que limpia los datos, registrando las transacciones en RDS PostgreSQL Multi-AZ y poblando la caché analítica en Amazon DynamoDB.\n\nCuando el ciudadano consulta su placa, la petición pasa por Amazon API Gateway hacia una Lambda de consulta que extrae el registro de DynamoDB.\n\nToda la seguridad se administra mediante roles estrictos de AWS IAM con privilegios mínimos, y las contraseñas críticas se encriptan con AWS Secrets Manager, monitoreando todo en tiempo real con Amazon CloudWatch."`
        },
        {
            number: 7,
            tag: 'Diapositiva 7',
            title: 'Marco Legal, Ética y Calidad',
            time: '5:00 – 6:00',
            metrics: [
                { value: 'Ley 1581', label: 'Protección Datos', color: 'blue' },
                { value: 'Ley 1266', label: 'Habeas Data', color: 'purple' },
                { value: 'ISO 27001', label: 'Seguridad Info.', color: 'green' },
                { value: 'ISO 25012', label: 'Calidad Datos', color: 'orange' }
            ],
            body: `<ul class="slide-points">
    <li><span class="point-icon">⚖️</span> <strong>Ley 1581 de 2012:</strong> Cumplimiento estricto de Protección de Datos Personales, minimizando el riesgo de reidentificación indirecta con el enmascaramiento de placas.</li>
    <li><span class="point-icon">📋</span> <strong>Ley 1266 Habeas Data:</strong> La información financiera y de deudas es veraz, exacta y actualizada inmediatamente tras un pago.</li>
    <li><span class="point-icon">🛡️</span> Estándares <strong>ISO/IEC 27001</strong> para seguridad de la información y <strong>ISO/IEC 25012</strong> para calidad de datos.</li>
    <li><span class="point-icon">⚠️</span> <strong>Reto Ético:</strong> Mitigamos el sesgo geográfico. El modelo exige cruzar cifras de mora con densidad poblacional e infraestructura vial para evitar estigmatizar municipios.</li>
    <li><span class="point-icon">🔍</span> <strong>Explicabilidad Algorítmica:</strong> Todo ciudadano tiene derecho a conocer exactamente qué multas componen su deuda consolidada.</li>
</ul>`,
            links: [
                { text: 'Explorar Marco Legal', icon: 'fa-scale-balanced', tab: 'legal', color: 'purple' }
            ],
            script: `"A nivel Legal: Damos estricto cumplimiento a la Ley 1581 de 2012 de Protección de Datos Personales, minimizando el riesgo de reidentificación indirecta con el enmascaramiento de placas. Asimismo, cumplimos con la Ley 1266 de Habeas Data, garantizando que la información financiera y de deudas sea veraz, exacta y actualizada inmediatamente tras un pago.\n\nNos basamos en ISO/IEC 27001 para seguridad de la información y en ISO/IEC 25012 para calidad de datos.\n\nEl Reto Ético: Mitigamos el sesgo geográfico. La analítica cruda puede estigmatizar a ciertos municipios como 'altamente morosos'. Nuestro modelo exige cruzar estas cifras con la densidad poblacional y la infraestructura de control vial para evitar sesgos discriminatorios.\n\nAdemás, garantizamos la Explicabilidad Algorítmica: todo ciudadano tiene derecho a conocer exactamente qué multas componen su deuda consolidada."`
        },
        {
            number: 8,
            tag: 'Diapositiva 8',
            title: 'Costeo Cloud y Análisis de ROI',
            time: '6:00 – 6:40',
            metrics: [
                { value: '$56.4M', label: 'OPEX Anual COP', color: 'blue' },
                { value: '52%', label: 'Carga Prestacional', color: 'purple' },
                { value: '$360M', label: 'Recaudo Rescatado/Año', color: 'green' },
                { value: '537%', label: 'ROI Conservador', color: 'orange' }
            ],
            body: `<p><strong>¿Es esto viable financieramente? La respuesta es un rotundo sí.</strong></p>
<p>El <strong>OPEX Anual es de $56.4 millones de pesos COP</strong>. Esto incluye la infraestructura de AWS (con el 19% de IVA de servicios digitales en Colombia) y el talento humano de un Ingeniero Cloud de medio tiempo (con toda su carga prestacional y seguridad social obligatoria del 52%).</p>
<p>El Retorno de Inversión es excepcional: Con un recaudo nacional de <strong>$3.000 millones de pesos al mes</strong>, si nuestro portal de alta disponibilidad evita caídas y rescata apenas el <strong>1% de los pagos</strong> que antes se frustraban por downtime, ingresaremos <strong>$360 millones al año adicionales</strong>, lo que representa un <strong>ROI del 537%</strong> en el escenario más conservador.</p>`,
            links: [
                { text: 'Abrir Calculadora Interactiva', icon: 'fa-calculator', tab: 'calculadora', color: 'green' }
            ],
            script: `"Pero, ¿es esto viable financieramente? La respuesta es un rotundo sí.\n\nEl OPEX Anual es de $56.4 millones de pesos COP. Esto incluye la infraestructura de AWS (con el 19% de IVA de servicios digitales en Colombia) y el talento humano de un Ingeniero Cloud de medio tiempo (con toda su carga prestacional y seguridad social obligatoria del 52%).\n\nEl Retorno de Inversión es excepcional: Con un recaudo nacional de $3.000 millones de pesos al mes, si nuestro portal de alta disponibilidad evita caídas y rescata apenas el 1% de los pagos que antes se frustraban por downtime, ingresaremos $360 millones al año adicionales, lo que representa un ROI del 537% en el escenario más conservador."`
        },
        {
            number: 9,
            tag: 'Diapositiva 9',
            title: 'Roadmap y Conclusión — Cierre',
            time: '6:40 – 7:00',
            metrics: [
                { value: 'SQL ✓', label: 'Modelado Relacional', color: 'blue' },
                { value: 'NoSQL ✓', label: 'Escalabilidad Documental', color: 'green' },
                { value: 'AWS ✓', label: 'Nube Serverless', color: 'orange' },
                { value: '537%', label: 'ROI Comprobado', color: 'purple' }
            ],
            body: `<p>En conclusión, logramos integrar <strong>todos los conocimientos de bases de datos del semestre</strong> en una solución real de impacto nacional:</p>
<ul class="slide-points">
    <li><span class="point-icon">✅</span> Desde el <strong>modelado conceptual</strong> y la normalización SQL de calidad.</li>
    <li><span class="point-icon">✅</span> Pasando por la <strong>escalabilidad NoSQL</strong> con documentos anidados.</li>
    <li><span class="point-icon">✅</span> Hasta una <strong>nube serverless</strong>, legalmente impecable y financieramente ganadora.</li>
</ul>
<p style="margin-top: 1rem; font-size: 1.05rem; color: var(--text-primary); font-weight: 600; font-style: italic;">"La tecnología no solo debe almacenar datos; debe generar valor social y eficiencia pública. Nuestra arquitectura está lista para transformar el SIMIT."</p>
<p style="margin-top: 0.75rem; color: var(--text-secondary);">Muchísimas gracias. Quedamos abiertos a sus preguntas de negocio y técnicas. 🎤</p>`,
            links: [
                { text: 'Ver Visión General', icon: 'fa-house', tab: 'inicio', color: '' },
                { text: 'Explorar Portal', icon: 'fa-magnifying-glass', tab: 'portal', color: 'green' },
                { text: 'Ver Calculadora ROI', icon: 'fa-calculator', tab: 'calculadora', color: 'purple' }
            ],
            script: `"En conclusión, logramos integrar todos los conocimientos de bases de datos del semestre en una solución real de impacto nacional: desde el modelado conceptual y la normalización SQL de calidad, pasando por la escalabilidad NoSQL, hasta una nube serverless, legalmente impecable y financieramente ganadora.\n\nLa tecnología no solo debe almacenar datos; debe generar valor social y eficiencia pública. Nuestra arquitectura está lista para transformar el SIMIT.\n\nMuchísimas gracias. Quedamos abiertos a sus preguntas de negocio y técnicas."`
        }
    ];

    let currentSlide = 0;
    const totalSlides = SLIDES.length;

    const slideCard = document.getElementById('slide-card');
    const slideCounter = document.getElementById('slide-counter');
    const progressFill = document.getElementById('slide-progress-fill');
    const prevBtn = document.getElementById('slide-prev');
    const nextBtn = document.getElementById('slide-next');
    const dotsContainer = document.getElementById('slide-dots');
    const scriptText = document.getElementById('speaker-script-text');
    const scriptPanel = document.getElementById('speaker-script');
    const scriptToggle = document.getElementById('speaker-script-toggle');

    // Build dots
    for (let i = 0; i < totalSlides; i++) {
        const dot = document.createElement('button');
        dot.className = 'slide-dot' + (i === 0 ? ' active' : '');
        dot.setAttribute('aria-label', `Ir a diapositiva ${i + 1}`);
        dot.addEventListener('click', () => goToSlide(i));
        dotsContainer.appendChild(dot);
    }

    // Toggle speaker script
    scriptToggle.addEventListener('click', () => {
        scriptPanel.classList.toggle('open');
    });

    // Navigation buttons
    prevBtn.addEventListener('click', () => goToSlide(currentSlide - 1));
    nextBtn.addEventListener('click', () => goToSlide(currentSlide + 1));

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        const presTab = document.getElementById('presentacion');
        if (!presTab || !presTab.classList.contains('active')) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            if (currentSlide < totalSlides - 1) goToSlide(currentSlide + 1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (currentSlide > 0) goToSlide(currentSlide - 1);
        }
    });

    function goToSlide(index) {
        if (index < 0 || index >= totalSlides) return;
        currentSlide = index;
        renderSlide();
    }

    function renderSlide() {
        const s = SLIDES[currentSlide];

        // Update counter & progress
        slideCounter.textContent = `Diapositiva ${currentSlide + 1} de ${totalSlides}`;
        progressFill.style.width = `${((currentSlide + 1) / totalSlides) * 100}%`;

        // Update dots
        dotsContainer.querySelectorAll('.slide-dot').forEach((dot, i) => {
            dot.classList.toggle('active', i === currentSlide);
        });

        // Update nav buttons
        prevBtn.disabled = currentSlide === 0;
        nextBtn.disabled = currentSlide === totalSlides - 1;
        nextBtn.innerHTML = currentSlide === totalSlides - 1
            ? '🎤 Fin <i class="fa-solid fa-check"></i>'
            : 'Siguiente <i class="fa-solid fa-chevron-right"></i>';

        // Build metrics HTML
        let metricsHtml = '';
        if (s.metrics && s.metrics.length > 0) {
            metricsHtml = '<div class="slide-metrics">';
            s.metrics.forEach(m => {
                metricsHtml += `
                    <div class="slide-metric">
                        <div class="metric-value ${m.color}">${m.value}</div>
                        <div class="metric-label">${m.label}</div>
                    </div>`;
            });
            metricsHtml += '</div>';
        }

        // Build links HTML
        let linksHtml = '';
        if (s.links && s.links.length > 0) {
            linksHtml = '<div style="margin-top: 1rem;">';
            s.links.forEach(l => {
                linksHtml += `<button class="slide-link-btn ${l.color}" data-goto-tab="${l.tab}">
                    <i class="fa-solid ${l.icon}"></i> ${l.text}
                </button>`;
            });
            linksHtml += '</div>';
        }

        // Render slide
        slideCard.innerHTML = `
            <div class="slide-header">
                <div class="slide-number">${s.tag}</div>
                <div class="slide-title">${s.title}</div>
                <div class="slide-time"><i class="fa-regular fa-clock"></i> ${s.time}</div>
            </div>
            ${metricsHtml}
            <div class="slide-body">
                ${s.body}
                ${linksHtml}
            </div>
        `;

        // Bind cross-tab link buttons
        slideCard.querySelectorAll('[data-goto-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetTab = btn.getAttribute('data-goto-tab');
                switchToTab(targetTab);
            });
        });

        // Update speaker script
        scriptText.textContent = s.script;

        // Re-trigger card animation
        slideCard.style.animation = 'none';
        slideCard.offsetHeight; // reflow
        slideCard.style.animation = 'fadeIn 0.35s ease-out';
    }

    function switchToTab(tabName) {
        const navItems = document.querySelectorAll('.nav-item');
        const tabContents = document.querySelectorAll('.tab-content');

        navItems.forEach(nav => {
            nav.classList.remove('active');
            if (nav.getAttribute('data-tab') === tabName) {
                nav.classList.add('active');
            }
        });

        tabContents.forEach(content => {
            content.classList.remove('active');
            if (content.id === tabName) {
                content.classList.add('active');
            }
        });

        // Trigger chart re-renders if needed
        if (tabName === 'analitica') setTimeout(updateAnalyticsCharts, 100);
        if (tabName === 'calculadora') setTimeout(updateRoiCalculations, 100);

        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Initial render
    renderSlide();
    // Open script panel by default
    scriptPanel.classList.add('open');
}
