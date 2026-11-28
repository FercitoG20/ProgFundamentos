document.addEventListener('DOMContentLoaded', () => {

    if (typeof chartData === 'undefined' || chartData.nombresJuegos.length === 0) {
        return;
    }
    // Chart.js llega por CDN: sin conexión y sin copia local, el resto de la página sigue funcionando.
    if (typeof Chart === 'undefined') {
        document.querySelectorAll('.line-wrapper, .doughnut-wrapper').forEach((caja) => {
            caja.textContent = 'Las gráficas necesitan conexión la primera vez.';
        });
        return;
    }

    const variable = (nombre) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();
    const paleta = () => ({
        texto: variable('--text-secondary'),
        rejilla: variable('--glass-border'),
        linea: variable('--accent-text'),
        relleno: variable('--accent-soft'),
        punto: variable('--bg-solid'),
        sectores: ['--accent-text', '--primary', '--success', '--warning', '--danger', '--code-keyword'].map(variable),
    });
    const graficas = [];
    let c = paleta();

    Chart.defaults.color = c.texto;
    Chart.defaults.font.family = variable('--font-ui');

    const ctxLine = document.getElementById('lineChart');
    if (ctxLine) {
        graficas.push(new Chart(ctxLine, {
            type: 'line',
            data: {
                labels: chartData.nombresJuegos,
                datasets: [{
                    label: 'Intentos por Misión',
                    data: chartData.intentosJuegos,
                    borderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    fill: true,
                    tension: 0.3
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, suggestedMax: 5, grid: {}, ticks: { stepSize: 1 } },
                    x: { grid: { display: false }, ticks: {} }
                }
            }
        }));
    }

    // 2. GRÁFICA DE DONA
    const ctxDoughnut = document.getElementById('doughnutChart');
    if (ctxDoughnut) {
        graficas.push(new Chart(ctxDoughnut, {
            type: 'doughnut',
            data: {
                labels: chartData.nombresIslas,
                datasets: [{ data: chartData.conteoIslas, borderWidth: 0, hoverOffset: 4 }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '70%',
                plugins: { legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true } } }
            }
        }));
    }

    function pintar() {
        c = paleta();
        graficas.forEach((g) => {
            const datos = g.data.datasets[0];
            if (g.config.type === 'line') {
                Object.assign(datos, { borderColor: c.linea, backgroundColor: c.relleno,
                    pointBackgroundColor: c.punto, pointBorderColor: c.linea });
                g.options.scales.y.grid.color = c.rejilla;
                g.options.scales.y.ticks.color = c.texto;
                g.options.scales.x.ticks.color = c.texto;
            } else {
                datos.backgroundColor = c.sectores;
                g.options.plugins.legend.labels.color = c.texto;
            }
            g.update();
        });
    }
    pintar();
    window.addEventListener('pf:tema', pintar);
});
