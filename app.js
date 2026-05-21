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
