/**
 * Consolidate all experiment results into a single file for UI + LLM analysis
 * Run: node consolidate_results.js
 */

const fs = require('fs');
const path = require('path');

const RESULTS_DIR = __dirname;
const OUTPUT_FILE = path.join(__dirname, 'all_experiments.json');
const FRONTEND_FILE = path.join(__dirname, '../smart-parking-project/frontend-dashboard/public/experiments.json');

// Expected result files
const EXPERIMENT_FILES = [
    'results_small_fast.json',
    'results_small_slow.json', 
    'results_medium_medium.json',
    'results_large_slow.json'
];

function loadResults() {
    const experiments = [];
    
    for (const file of EXPERIMENT_FILES) {
        const filePath = path.join(RESULTS_DIR, file);
        if (fs.existsSync(filePath)) {
            try {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                
                // Transform to format expected by UI/LLM
                const experiment = {
                    id: data.config,
                    name: data.configDetails?.description || data.config,
                    blockSize: data.configDetails?.maxMessageCount || 0,
                    blockInterval: data.configDetails?.batchTimeout || 'N/A',
                    blockIntervalMs: parseTimeout(data.configDetails?.batchTimeout),
                    tps: data.metrics?.overall?.tps || 0,
                    writeTps: data.metrics?.write?.tps || 0,
                    readTps: data.metrics?.read?.tps || 0,
                    latencyMs: parseFloat(data.metrics?.overall?.avgLatency) || 0,
                    writeLatencyMs: parseFloat(data.metrics?.write?.avgLatency) || 0,
                    readLatencyMs: parseFloat(data.metrics?.read?.avgLatency) || 0,
                    p50Latency: data.latency?.p50 || 0,
                    p95Latency: data.latency?.p95 || 0,
                    p99Latency: data.latency?.p99 || 0,
                    minLatency: data.latency?.min || 0,
                    maxLatency: data.latency?.max || 0,
                    successRate: parseFloat(data.metrics?.overall?.successRate) || 0,
                    writeSuccessRate: parseFloat(data.metrics?.write?.successRate) || 0,
                    readSuccessRate: parseFloat(data.metrics?.read?.successRate) || 0,
                    totalTransactions: data.metrics?.overall?.count || 0,
                    successfulTransactions: data.metrics?.overall?.successCount || 0,
                    failedTransactions: data.metrics?.overall?.failCount || 0,
                    durationSec: data.durationSec || 0,
                    timestamp: data.startTime,
                    errors: data.errors || [],
                    rawData: data
                };
                
                experiments.push(experiment);
                console.log(`✅ Loaded: ${file}`);
            } catch (err) {
                console.error(`❌ Error loading ${file}:`, err.message);
            }
        } else {
            console.warn(`⚠️  File not found: ${file}`);
        }
    }
    
    return experiments;
}

function parseTimeout(timeout) {
    if (!timeout) return 0;
    const match = timeout.match(/(\d+)s/);
    return match ? parseInt(match[1]) * 1000 : 0;
}

function generateSummary(experiments) {
    if (experiments.length === 0) return null;
    
    // Find best configurations
    const bestTps = experiments.reduce((a, b) => a.tps > b.tps ? a : b);
    const bestLatency = experiments.reduce((a, b) => a.writeLatencyMs < b.writeLatencyMs ? a : b);
    const bestReliability = experiments.reduce((a, b) => a.successRate > b.successRate ? a : b);
    
    return {
        totalExperiments: experiments.length,
        bestThroughput: {
            config: bestTps.id,
            tps: bestTps.tps,
            blockSize: bestTps.blockSize,
            blockInterval: bestTps.blockInterval
        },
        bestLatency: {
            config: bestLatency.id,
            latencyMs: bestLatency.writeLatencyMs,
            blockSize: bestLatency.blockSize,
            blockInterval: bestLatency.blockInterval
        },
        bestReliability: {
            config: bestReliability.id,
            successRate: bestReliability.successRate,
            blockSize: bestReliability.blockSize,
            blockInterval: bestReliability.blockInterval
        },
        recommendation: bestTps.id,
        recommendationReason: `Configuration "${bestTps.id}" offre le meilleur TPS (${bestTps.tps} tx/s) avec ${bestTps.successRate}% de succès`
    };
}

function generateLLMPrompt(experiments, summary) {
    return `
# Analyse des Expériences Blockchain - Smart Parking

## Contexte
Nous avons testé 4 configurations différentes de Hyperledger Fabric pour un système de Smart Parking.
L'objectif est de déterminer l'impact de la taille des blocs (MaxMessageCount) et du timeout (BatchTimeout) sur les performances.

## Résultats des Expériences

| Configuration | BatchTimeout | MaxMessageCount | TPS | Write Latency | Success Rate |
|--------------|--------------|-----------------|-----|---------------|--------------|
${experiments.map(e => `| ${e.id} | ${e.blockInterval} | ${e.blockSize} | ${e.tps.toFixed(2)} | ${e.writeLatencyMs.toFixed(0)}ms | ${e.successRate}% |`).join('\n')}

## Métriques Détaillées

${experiments.map(e => `
### ${e.id} (${e.name})
- **TPS Global:** ${e.tps.toFixed(2)} tx/s
- **TPS Écriture:** ${e.writeTps.toFixed(2)} tx/s  
- **TPS Lecture:** ${e.readTps.toFixed(2)} tx/s
- **Latence Écriture:** ${e.writeLatencyMs.toFixed(0)}ms (P95: ${e.p95Latency}ms)
- **Latence Lecture:** ${e.readLatencyMs.toFixed(0)}ms
- **Taux de Succès:** ${e.successRate}%
- **Erreurs:** ${e.failedTransactions}
`).join('')}

## Questions pour l'Analyse

1. Quelle configuration est optimale pour un système Smart Parking temps réel?
2. Quel est l'impact du BatchTimeout sur la latence?
3. Quel est l'impact du MaxMessageCount sur le TPS?
4. Y a-t-il un trade-off entre throughput et latence?
5. Recommandation finale pour la production?

## Résumé Automatique
- Meilleur TPS: ${summary.bestThroughput.config} (${summary.bestThroughput.tps.toFixed(2)} tx/s)
- Meilleure Latence: ${summary.bestLatency.config} (${summary.bestLatency.latencyMs.toFixed(0)}ms)
- Meilleure Fiabilité: ${summary.bestReliability.config} (${summary.bestReliability.successRate}%)

**Recommandation:** ${summary.recommendationReason}
`;
}

function main() {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║     CONSOLIDATION DES RÉSULTATS D\'EXPÉRIENCES               ║');
    console.log('╚══════════════════════════════════════════════════════════════╝\n');
    
    const experiments = loadResults();
    
    if (experiments.length === 0) {
        console.error('❌ Aucun résultat trouvé!');
        process.exit(1);
    }
    
    const summary = generateSummary(experiments);
    const llmPrompt = generateLLMPrompt(experiments, summary);
    
    const output = {
        metadata: {
            generatedAt: new Date().toISOString(),
            totalExperiments: experiments.length,
            project: 'Smart Parking Blockchain'
        },
        summary,
        experiments,
        llmPrompt
    };
    
    // Save to experiment-scripts directory
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));
    console.log(`\n✅ Consolidated results saved to: ${OUTPUT_FILE}`);
    
    // Copy to frontend public directory
    try {
        fs.writeFileSync(FRONTEND_FILE, JSON.stringify(output, null, 2));
        console.log(`✅ Copied to frontend: ${FRONTEND_FILE}`);
    } catch (err) {
        console.warn(`⚠️  Could not copy to frontend: ${err.message}`);
    }
    
    // Print summary
    console.log('\n' + '═'.repeat(65));
    console.log('📊 RÉSUMÉ DES EXPÉRIENCES');
    console.log('═'.repeat(65));
    console.log(`\nTotal: ${experiments.length} expériences\n`);
    
    console.log('┌─────────────────┬───────────┬─────────────────┬────────┬──────────────┬─────────────┐');
    console.log('│ Configuration   │ Timeout   │ MaxMessageCount │ TPS    │ Write Lat.   │ Success     │');
    console.log('├─────────────────┼───────────┼─────────────────┼────────┼──────────────┼─────────────┤');
    experiments.forEach(e => {
        console.log(`│ ${e.id.padEnd(15)} │ ${e.blockInterval.padEnd(9)} │ ${String(e.blockSize).padStart(15)} │ ${e.tps.toFixed(2).padStart(6)} │ ${(e.writeLatencyMs.toFixed(0) + 'ms').padStart(12)} │ ${(e.successRate + '%').padStart(11)} │`);
    });
    console.log('└─────────────────┴───────────┴─────────────────┴────────┴──────────────┴─────────────┘');
    
    console.log('\n🏆 RECOMMANDATION:', summary.recommendationReason);
    
    console.log('\n' + '═'.repeat(65));
    console.log('📝 LLM PROMPT (pour analyse IA)');
    console.log('═'.repeat(65));
    console.log(llmPrompt);
    
    return output;
}

main();
