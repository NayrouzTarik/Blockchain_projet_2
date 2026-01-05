#!/bin/bash
# Script to start all Smart Parking services

# Load NVM
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

# Kill existing services
echo "Stopping existing services..."
pkill -f "node.*backend-api" 2>/dev/null
pkill -f "node.*ai-agent" 2>/dev/null
sleep 2

# Start Backend API
echo "Starting Backend API on port 3000..."
cd /home/ntarik/smart-parking-blockchain/smart-parking-project/backend-api
nohup node src/server.js > /tmp/backend-api.log 2>&1 &
BACKEND_PID=$!
echo "   Backend PID: $BACKEND_PID"

sleep 3

# Start AI Agent  
echo "Starting AI Agent on port 3002..."
cd /home/ntarik/smart-parking-blockchain/smart-parking-project/ai-agent
nohup node src/index.js > /tmp/ai-agent.log 2>&1 &
AI_PID=$!
echo "   AI Agent PID: $AI_PID"

sleep 2

# Verify services
echo ""
echo "Service Status:"
if curl -s http://localhost:3000/health > /dev/null 2>&1; then
    echo "    Backend API: http://localhost:3000"
else
    echo "   Backend API: NOT RUNNING"
    echo "   Check logs: cat /tmp/backend-api.log"
fi

if curl -s http://localhost:3002/health > /dev/null 2>&1; then
    echo "    AI Agent: http://localhost:3002"
else
    echo "    AI Agent: NOT RUNNING"
    echo "   Check logs: cat /tmp/ai-agent.log"
fi

# Test experiments endpoint
echo ""
echo "Testing Experiments API..."
RESULTS=$(curl -s http://localhost:3000/api/experiments/results/all 2>/dev/null)
COUNT=$(echo $RESULTS | jq -r '.count // 0')
echo "   Found $COUNT experiment results"

echo ""
echo "Services are ready!"
echo "   Frontend: http://localhost:5173"
echo "   Backend:  http://localhost:3000/api"
echo "   AI Agent: http://localhost:3002"
echo ""
echo "   View logs:"
echo "   tail -f /tmp/backend-api.log"
echo "   tail -f /tmp/ai-agent.log"
