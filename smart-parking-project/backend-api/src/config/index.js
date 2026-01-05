require('dotenv').config();

module.exports = {
    // Flat structure for easy access
    port: process.env.PORT || 3000,
    wsPort: process.env.WS_PORT || 3001,
    nodeEnv: process.env.NODE_ENV || 'development',

    // Server config
    server: {
        port: process.env.PORT || 3000,
        nodeEnv: process.env.NODE_ENV || 'development'
    },
    fabric: {
        networkPath: process.env.FABRIC_NETWORK_PATH || '/home/ntarik/smart-parking-blockchain/fabric-samples/test-network',
        channelName: process.env.CHANNEL_NAME || 'parkingchannel',
        parkingChaincode: process.env.PARKING_CHAINCODE_NAME || 'smartparking',
        chargingChaincode: process.env.CHARGING_CHAINCODE_NAME || 'chargingContract',
        mspId: process.env.MSP_ID || 'Org1MSP',
        peerEndpoint: process.env.PEER_ENDPOINT || 'localhost:7051',
        peerHostAlias: process.env.PEER_HOST_ALIAS || 'peer0.org1.example.com',
        // Paths relative to networkPath
        cryptoPath: process.env.CRYPTO_PATH || 'organizations/peerOrganizations/org1.example.com',
        keyDirectoryPath: process.env.KEY_DIRECTORY_PATH || 'users/User1@org1.example.com/msp/keystore',
        certDirectoryPath: process.env.CERT_DIRECTORY_PATH || 'users/User1@org1.example.com/msp/signcerts',
        tlsCertPath: process.env.TLS_CERT_PATH || 'peers/peer0.org1.example.com/tls/ca.crt'
    },
    mongodb: {
        uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/smart-parking'
    },
    jwt: {
        secret: process.env.JWT_SECRET || 'default-secret-change-me',
        expiresIn: '24h'
    },
    websocket: {
        port: process.env.WS_PORT || 3001
    },
    metrics: {
        port: process.env.METRICS_PORT || 9090
    },
    aiAgent: {
        url: process.env.AI_AGENT_URL || 'http://localhost:4000'
    }
};
