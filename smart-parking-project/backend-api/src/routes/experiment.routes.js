'use strict';

const express = require('express');
const router = express.Router();
const experimentController = require('../controllers/experiment.controller');

// Get all experiments
router.get('/', (req, res) => experimentController.getAllExperiments(req, res));

// Get all saved experiment results
router.get('/results/all', (req, res) => experimentController.getAllResults(req, res));

// Get current running experiment
router.get('/current', (req, res) => experimentController.getCurrentExperiment(req, res));

// Get blockchain metrics
router.get('/metrics', (req, res) => experimentController.getMetrics(req, res));

// Reset metrics
router.post('/metrics/reset', (req, res) => experimentController.resetMetrics(req, res));

// Get blockchain configuration
router.get('/config', (req, res) => experimentController.getConfig(req, res));

// Modify blockchain configuration
router.post('/config', (req, res) => experimentController.modifyConfig(req, res));

// Record baseline metrics
router.post('/baseline', (req, res) => experimentController.recordBaseline(req, res));

// Start new experiment
router.post('/start', (req, res) => experimentController.startExperiment(req, res));

// Complete current experiment
router.post('/complete', (req, res) => experimentController.completeExperiment(req, res));

// Cancel current experiment
router.delete('/current', (req, res) => experimentController.cancelExperiment(req, res));

// Get specific experiment
router.get('/:id', (req, res) => experimentController.getExperiment(req, res));

// Export experiment results
router.post('/:id/export', (req, res) => experimentController.exportExperiment(req, res));

module.exports = router;
