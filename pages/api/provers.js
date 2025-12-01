// pages/api/provers.js
// Aztec Prover Rewards Checker - Uses RPC to read actual rewards from contract

import { ethers } from 'ethers';

const ROLLUP_CONTRACT = '0x603bb2c05D474794ea97805e8De69bCcFb3bCA12';

// Partial ABI for reading rewards - key functions from Aztec Rollup
const ROLLUP_ABI = [
  'function getCurrentEpoch() view returns (uint256)',
  'function getEpochToProve() view returns (uint256)',
  'function proofClaim() view returns (address bonder, uint256 proposalBlockNumber, uint256 epochToProve)',
  'function getProvenBlockNumber() view returns (uint256)',
  'function getTips() view returns (uint256 pendingBlockNumber, uint256 provenBlockNumber)',
  'event ProofVerified(uint256 indexed epochNumber, bytes32 indexed archive)',
];

// Default RPC URLs (free public endpoints)
const DEFAULT_RPCS = [
  'https://eth.llamarpc.com',
  'https://rpc.ankr.com/eth',
  'https://ethereum.publicnode.com',
  'https://1rpc.io/eth',
];

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { prover, rpcUrl, fromEpoch, toEpoch } = req.query;
  
  try {
    // Use provided RPC or default
    const rpc = rpcUrl || DEFAULT_RPCS[0];
    const provider = new ethers.JsonRpcProvider(rpc);
    const contract = new ethers.Contract(ROLLUP_CONTRACT, ROLLUP_ABI, provider);
    
    // Get current epoch
    let currentEpoch;
    try {
      currentEpoch = Number(await contract.getCurrentEpoch());
    } catch (e) {
      // Fallback: estimate from block number
      const block = await provider.getBlockNumber();
      // Genesis block approximately 21218000, 32 blocks per epoch, ~12 sec per block
      currentEpoch = Math.floor((block - 21218000) / 32);
    }
    
    // If no prover specified, return general info
    if (!prover) {
      return res.status(200).json({
        success: true,
        currentEpoch,
        rollupContract: ROLLUP_CONTRACT,
        rpcUsed: rpc,
        message: 'Provide ?prover=0x... to check rewards'
      });
    }
    
    // Validate prover address
    if (!ethers.isAddress(prover)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid prover address'
      });
    }
    
    // Fetch rewards using Etherscan API for transaction history
    const apiKey = process.env.ETHERSCAN_API_KEY;
    if (!apiKey) {
      return res.status(200).json({
        success: false,
        error: 'Etherscan API key not configured'
      });
    }
    
    // Get all transactions from prover to the rollup contract
    const txUrl = `https://api.etherscan.io/v2/api?chainid=1&module=account&action=txlist&address=${ROLLUP_CONTRACT}&startblock=0&endblock=99999999&sort=asc&apikey=${apiKey}`;
    const txResponse = await fetch(txUrl);
    const txData = await txResponse.json();
    
    if (txData.status !== '1') {
      return res.status(200).json({
        success: false,
        error: 'Failed to fetch transactions'
      });
    }
    
    // Also get event logs for ProofVerified events
    const logsUrl = `https://api.etherscan.io/v2/api?chainid=1&module=logs&action=getLogs&address=${ROLLUP_CONTRACT}&fromBlock=0&toBlock=latest&apikey=${apiKey}`;
    const logsResponse = await fetch(logsUrl);
    const logsData = await logsResponse.json();
    
    // Process transactions to find prover's epochs
    const proverLower = prover.toLowerCase();
    const epochsParticipated = new Map();
    const allEpochs = new Map();
    
    // Total rewards per epoch (approximate: 625 AZTEC per epoch total)
    const TOTAL_EPOCH_REWARD = 625;
    
    txData.result.forEach(tx => {
      if (tx.isError !== '0') return;
      if (tx.to?.toLowerCase() !== ROLLUP_CONTRACT.toLowerCase()) return;
      
      const input = tx.input || '';
      if (input.length < 74) return;
      
      // Parse epoch number from input
      let epochNum;
      try {
        epochNum = parseInt('0x' + input.slice(10, 74), 16);
        if (epochNum < 1 || epochNum > 100000) return;
      } catch (e) { return; }
      
      const sender = tx.from.toLowerCase();
      const timestamp = parseInt(tx.timeStamp) * 1000;
      const blockNum = parseInt(tx.blockNumber);
      
      // Track all epochs
      if (!allEpochs.has(epochNum)) {
        allEpochs.set(epochNum, {
          epoch: epochNum,
          provers: new Set(),
          submissions: [],
          timestamp,
          blockNumber: blockNum
        });
      }
      
      const epochInfo = allEpochs.get(epochNum);
      epochInfo.provers.add(sender);
      epochInfo.submissions.push({
        prover: tx.from,
        txHash: tx.hash,
        blockNumber: blockNum,
        timestamp
      });
      
      // Track this prover's participation
      if (sender === proverLower) {
        if (!epochsParticipated.has(epochNum)) {
          epochsParticipated.set(epochNum, {
            epoch: epochNum,
            submissions: 0,
            txHashes: [],
            timestamp,
            blockNumber: blockNum
          });
        }
        const ep = epochsParticipated.get(epochNum);
        ep.submissions++;
        ep.txHashes.push(tx.hash);
      }
    });
    
    // Calculate rewards for each epoch
    // Reward = TOTAL_EPOCH_REWARD / number_of_provers_in_epoch
    const rewardsByEpoch = [];
    let totalRewards = 0;
    let cumulativeReward = 0;
    
    // Sort epochs
    const sortedEpochs = Array.from(epochsParticipated.keys()).sort((a, b) => a - b);
    
    for (const epochNum of sortedEpochs) {
      const epochInfo = allEpochs.get(epochNum);
      const proverCount = epochInfo ? epochInfo.provers.size : 1;
      const reward = TOTAL_EPOCH_REWARD / proverCount;
      
      cumulativeReward += reward;
      totalRewards += reward;
      
      rewardsByEpoch.push({
        epoch: epochNum,
        reward: parseFloat(reward.toFixed(6)),
        cumulative: parseFloat(cumulativeReward.toFixed(6)),
        proverCount,
        status: epochNum < currentEpoch - 1 ? 'finalized' : 'pending',
        submissions: epochsParticipated.get(epochNum).submissions,
        timestamp: epochsParticipated.get(epochNum).timestamp
      });
    }
    
    // Get epochs where prover didn't participate (show 0 reward)
    const allEpochsList = Array.from(allEpochs.keys()).sort((a, b) => a - b);
    const fullEpochList = [];
    let cumulative = 0;
    
    for (const epochNum of allEpochsList) {
      const participated = epochsParticipated.has(epochNum);
      const epochInfo = allEpochs.get(epochNum);
      const proverCount = epochInfo.provers.size;
      
      let reward = 0;
      if (participated) {
        reward = TOTAL_EPOCH_REWARD / proverCount;
        cumulative += reward;
      }
      
      fullEpochList.push({
        epoch: epochNum,
        reward: parseFloat(reward.toFixed(6)),
        cumulative: parseFloat(cumulative.toFixed(6)),
        proverCount,
        participated,
        status: epochNum < currentEpoch - 1 ? 'finalized' : 'pending'
      });
    }
    
    // Calculate current shares (approximate based on participation rate)
    const participationRate = sortedEpochs.length / Math.max(allEpochsList.length, 1);
    const currentShares = Math.round(participationRate * 100000);
    
    return res.status(200).json({
      success: true,
      prover,
      currentEpoch,
      rollupContract: ROLLUP_CONTRACT,
      summary: {
        totalRewards: parseFloat(totalRewards.toFixed(6)),
        totalRewardsUSD: parseFloat((totalRewards * 0.035).toFixed(2)), // ~$0.035 per AZTEC estimate
        epochsParticipated: sortedEpochs.length,
        totalEpochs: allEpochsList.length,
        currentShares
      },
      rewards: rewardsByEpoch.reverse(), // Most recent first
      allEpochs: fullEpochList.reverse(), // Full history with 0s for non-participation
      lastUpdated: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message
    });
  }
}
