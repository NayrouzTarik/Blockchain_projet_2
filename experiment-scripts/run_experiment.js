/**
 * Smart Parking Blockchain - Experiment Runner
 * Measures TPS, Latency, Throughput for different block configurations
 * 
 * Usage: node run_experiment.js <config_name> [num_transactions]
 * Example: node run_experiment.js small_fast 50
 */

const fs = require('fs');
const axios = require('axios');

// Configuration
const CONFIG_NAME = process.argv[2] || 'unknown_config';
const NUM_TRANSACTIONS = parseInt(process.argv[3]) || 30;
const BASE_URL = 'http://localhost:3000/api';
const RESULTS_FILE = `results_${CONFIG_NAME}.json`;

// Config descriptions
const CONFIG_DESCRIPTIONS = {
    'small_fast': { batchTimeout: '1s', maxMessageCount: 10, description: 'Petits blocs, timeout rapide' },
    'small_slow': { batchTimeout: '5s', maxMessageCount: 10, description: 'Petits blocs, timeout lent' },
    'medium_medium': { batchTimeout: '2s', maxMessageCount: 50, description: 'Blocs moyens, timeout moyen' },
    'large_slow': { batchTimeout: '5s', maxMessageCount: 100, description: 'Grands blocs, timeout lent' }
};

// Metrics collector
const metrics = {
    transactions: [],
    errors: [],
    startTime: null,
    endTime: null
};

// Helper to generate random IDs
function randomId() {
    return Math.random().toString(36).substring(2, 10);
}

// Execute a single transaction and measure time
async function executeTransaction(type, data, txIndex) {
    const start = Date.now();
    let result = { type, txIndex, success: false, latency: 0, error: null };
    
    try {
        let response;
        switch (type) {
            case 'reserve':
                response = await axios.post(`${BASE_URL}/parking/reserve`, data);
                break;
            case 'occupy':
                response = await axios.post(`${BASE_URL}/parking/occupy`, data);
                break;
            case 'release':
                response = await axios.post(`${BASE_URL}/parking/release`, data);
                break;
            case 'getSpots':
                response = await axios.get(`${BASE_URL}/parking/spots`);
                break;
            case 'getStats':
                response = await axios.get(`${BASE_URL}/parking/stats`);
                break;
        }
        
        result.latency = Date.now() - start;
        result.success = true;
        result.status = response.status;
        
    } catch (err) {
        result.latency = Date.now() - start;
        result.error = err.response?.data?.error || err.message;
        metrics.errors.push({ txIndex, type, error: result.error });
    }
    
    return result;
}

// Run a full parking scenario (reserve -> occupy -> release)
async function runParkingScenario(scenarioIndex) {
    const spotId = `SPOT_A_${(scenarioIndex % 10) + 1}`;
    const userId = `user_${randomId()}`;
    const vehicleId = `VH-${randomId().toUpperCase()}`;
    
    const results = [];
    
    // Step 1: Reserve
    const reserveResult = await executeTransaction('reserve', {
        spotId,
        userId,
        duration: 60,
        paymentMethod: 'card'
    }, `${scenarioIndex}-reserve`);
    results.push(reserveResult);
    
    // Small delay to simulate real usage
    await new Promise(r => setTimeout(r, 100));
    
    // Step 2: Occupy
    const occupyResult = await executeTransaction('occupy', {
        spotId,
        userId,
        vehicleId
    }, `${scenarioIndex}-occupy`);
    results.push(occupyResult);
    
    await new Promise(r => setTimeout(r, 100));
    
    // Step 3: Release
    const releaseResult = await executeTransaction('release', {
        spotId,
        userId
    }, `${scenarioIndex}-release`);
    results.push(releaseResult);
    
    return results;
}

// Run concurrent transactions to stress test
async function runConcurrentLoad(numTransactions) {
    console.log(`\n🔄 Running ${numTransactions} concurrent read transactions...`);
    
    const promises = [];
    for (let i = 0; i < numTransactions; i++) {
        promises.push(executeTransaction('getSpots', null, `concurrent-${i}`));
    }
    
    const results = await Promise.all(promises);
    return results;
}

// Calculate statistics
function calculateStats(transactions) {
    const successful = transactions.filter(t => t.success);
    const failed = transactions.filter(t => !t.success);
    const latencies = successful.map(t => t.latency);
    
    if (latencies.length === 0) {
        return {
            count: transactions.length,
            successCount: 0,
            failCount: failed.length,
            successRate: 0,
            avgLatency: 0,
            minLatency: 0,
            maxLatency: 0,
            p50Latency: 0,
            p95Latency: 0,
            p99Latency: 0
        };
    }
    
    latencies.sort((a, b) => a - b);
    
    const sum = latencies.reduce((a, b) => a + b, 0);
    const avg = sum / latencies.length;
    const p50 = latencies[Math.floor(latencies.length * 0.5)];
    const p95 = latencies[Math.floor(latencies.length * 0.95)];
    const p99 = latencies[Math.floor(latencies.length * 0.99)];
    
    return {
        count: transactions.length,
        successCount: successful.length,
        failCount: failed.length,
        successRate: ((successful.length / transactions.length) * 100).toFixed(2),
        avgLatency: avg.toFixed(2),
        minLatency: Math.min(...latencies),
        maxLatency: Math.max(...latencies),
        p50Latency: p50,
        p95Latency: p95,
        p99Latency: p99
    };
}

// Main experiment runner
async function runExperiment() {
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║     SMART PARKING BLOCKCHAIN - EXPERIMENT RUNNER             ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log('');
    console.log(`📋 Configuration: ${CONFIG_NAME}`);
    
    const configInfo = CONFIG_DESCRIPTIONS[CONFIG_NAME] || { description: 'Unknown' };
    console.log(`   BatchTimeout: ${configInfo.batchTimeout || 'N/A'}`);
    console.log(`   MaxMessageCount: ${configInfo.maxMessageCount || 'N/A'}`);
    console.log(`   Description: ${configInfo.description}`);
    console.log(`   Transactions: ${NUM_TRANSACTIONS}`);
    console.log('');
    
    // Check if backend is available
    console.log('🔍 Checking backend availability...');
    try {
        await axios.get(`${BASE_URL}/health`, { timeout: 5000 });
        console.log('✅ Backend is running on port 3000');
    } catch (err) {
        console.error('❌ Backend is not available at http://localhost:3000');
        console.error('   Please start the backend first:');
        console.error('   cd smart-parking-project/backend-api && npm start');
        process.exit(1);
    }
    
    // Reset metrics on backend if available
    try {
        await axios.post(`${BASE_URL}/experiments/metrics/reset`);
        console.log('✅ Metrics reset');
    } catch (err) {
        console.log('⚠️  Could not reset metrics (continuing anyway)');
    }
    
    metrics.startTime = new Date();
    const allTransactions = [];
    
    // Phase 1: Sequential parking scenarios
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📍 PHASE 1: Sequential Parking Scenarios (Reserve → Occupy → Release)');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const numScenarios = Math.floor(NUM_TRANSACTIONS / 3);
    for (let i = 0; i < numScenarios; i++) {
        process.stdout.write(`\r   Running scenario ${i + 1}/${numScenarios}...`);
        const results = await runParkingScenario(i);
        allTransactions.push(...results);
    }
    console.log('\n   ✅ Sequential scenarios completed');
    
    // Phase 2: Concurrent load test
    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📍 PHASE 2: Concurrent Read Load Test');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    const concurrentResults = await runConcurrentLoad(NUM_TRANSACTIONS);
    allTransactions.push(...concurrentResults);
    console.log('   ✅ Concurrent load test completed');
    
    metrics.endTime = new Date();
    metrics.transactions = allTransactions;
    
    // Calculate results
    const totalDurationMs = metrics.endTime - metrics.startTime;
    const totalDurationSec = totalDurationMs / 1000;
    
    const writeTransactions = allTransactions.filter(t => 
        ['reserve', 'occupy', 'release'].includes(t.type)
    );
    const readTransactions = allTransactions.filter(t => 
        ['getSpots', 'getStats'].includes(t.type)
    );
    
    const overallStats = calculateStats(allTransactions);
    const writeStats = calculateStats(writeTransactions);
    const readStats = calculateStats(readTransactions);
    
    // Calculate TPS
    const tps = (overallStats.successCount / totalDurationSec).toFixed(2);
    const writeTps = (writeStats.successCount / totalDurationSec).toFixed(2);
    const readTps = (readStats.successCount / totalDurationSec).toFixed(2);
    
    // Display results
    console.log('\n');
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║                    EXPERIMENT RESULTS                        ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log('');
    console.log('📊 OVERALL METRICS');
    console.log('─────────────────────────────────────────────────────────────────');
    console.log(`   Total Duration:        ${totalDurationSec.toFixed(2)}s`);
    console.log(`   Total Transactions:    ${overallStats.count}`);
    console.log(`   Successful:            ${overallStats.successCount}`);
    console.log(`   Failed:                ${overallStats.failCount}`);
    console.log(`   Success Rate:          ${overallStats.successRate}%`);
    console.log('');
    console.log('⚡ THROUGHPUT (TPS - Transactions Per Second)');
    console.log('─────────────────────────────────────────────────────────────────');
    console.log(`   Overall TPS:           ${tps} tx/s`);
    console.log(`   Write TPS:             ${writeTps} tx/s`);
    console.log(`   Read TPS:              ${readTps} tx/s`);
    console.log('');
    console.log('⏱️  LATENCY (milliseconds)');
    console.log('─────────────────────────────────────────────────────────────────');
    console.log(`   Average Latency:       ${overallStats.avgLatency} ms`);
    console.log(`   Min Latency:           ${overallStats.minLatency} ms`);
    console.log(`   Max Latency:           ${overallStats.maxLatency} ms`);
    console.log(`   P50 (Median):          ${overallStats.p50Latency} ms`);
    console.log(`   P95:                   ${overallStats.p95Latency} ms`);
    console.log(`   P99:                   ${overallStats.p99Latency} ms`);
    console.log('');
    console.log('📝 WRITE OPERATIONS (Reserve, Occupy, Release)');
    console.log('─────────────────────────────────────────────────────────────────');
    console.log(`   Count:                 ${writeStats.count}`);
    console.log(`   Success Rate:          ${writeStats.successRate}%`);
    console.log(`   Avg Latency:           ${writeStats.avgLatency} ms`);
    console.log(`   P95 Latency:           ${writeStats.p95Latency} ms`);
    console.log('');
    console.log('📖 READ OPERATIONS (GetSpots, GetStats)');
    console.log('─────────────────────────────────────────────────────────────────');
    console.log(`   Count:                 ${readStats.count}`);
    console.log(`   Success Rate:          ${readStats.successRate}%`);
    console.log(`   Avg Latency:           ${readStats.avgLatency} ms`);
    console.log(`   P95 Latency:           ${readStats.p95Latency} ms`);
    
    if (metrics.errors.length > 0) {
        console.log('');
        console.log('❌ ERRORS');
        console.log('─────────────────────────────────────────────────────────────────');
        const uniqueErrors = [...new Set(metrics.errors.map(e => e.error))];
        uniqueErrors.forEach(err => {
            const count = metrics.errors.filter(e => e.error === err).length;
            console.log(`   [${count}x] ${err}`);
        });
    }
    
    // Save results to JSON
    const results = {
        config: CONFIG_NAME,
        configDetails: configInfo,
        startTime: metrics.startTime.toISOString(),
        endTime: metrics.endTime.toISOString(),
        durationMs: totalDurationMs,
        durationSec: totalDurationSec,
        metrics: {
            overall: {
                ...overallStats,
                tps: parseFloat(tps)
            },
            write: {
                ...writeStats,
                tps: parseFloat(writeTps)
            },
            read: {
                ...readStats,
                tps: parseFloat(readTps)
            }
        },
        latency: {
            avg: parseFloat(overallStats.avgLatency),
            min: overallStats.minLatency,
            max: overallStats.maxLatency,
            p50: overallStats.p50Latency,
            p95: overallStats.p95Latency,
            p99: overallStats.p99Latency
        },
        errors: metrics.errors,
        transactions: allTransactions
    };
    
    fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
    console.log('');
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log(`✅ Results saved to: ${RESULTS_FILE}`);
    console.log('═══════════════════════════════════════════════════════════════════');
    
    return results;
}

// Run
runExperiment().catch(err => {
    console.error('❌ Experiment failed:', err.message);
    process.exit(1);
});
