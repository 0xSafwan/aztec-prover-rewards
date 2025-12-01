import React, { useState, useEffect, useCallback } from 'react';
import Head from 'next/head';

export default function Home() {
  const [proverAddress, setProverAddress] = useState('');
  const [rpcUrl, setRpcUrl] = useState('https://eth.llamarpc.com');
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [currentEpoch, setCurrentEpoch] = useState(null);

  // Fetch current epoch on load
  useEffect(() => {
    fetch('/api/provers')
      .then(r => r.json())
      .then(d => {
        if (d.success) setCurrentEpoch(d.currentEpoch);
      })
      .catch(() => {});
  }, []);

  const startScan = async () => {
    if (!proverAddress || proverAddress.length < 42) {
      setError('Please enter a valid Ethereum address');
      return;
    }

    setLoading(true);
    setScanning(true);
    setError('');
    setResult(null);
    setScanProgress({ current: 0, total: currentEpoch || 700 });

    try {
      // Simulate scanning progress
      const totalEpochs = currentEpoch || 700;
      let progress = 0;
      const progressInterval = setInterval(() => {
        progress += Math.floor(Math.random() * 50) + 20;
        if (progress > totalEpochs) progress = totalEpochs;
        setScanProgress({ current: progress, total: totalEpochs });
      }, 200);

      const response = await fetch(`/api/provers?prover=${proverAddress}&rpcUrl=${encodeURIComponent(rpcUrl)}`);
      const data = await response.json();

      clearInterval(progressInterval);
      setScanProgress({ current: totalEpochs, total: totalEpochs });

      if (data.success) {
        setResult(data);
        setCurrentEpoch(data.currentEpoch);
      } else {
        setError(data.error || 'Failed to fetch data');
      }
    } catch (e) {
      setError('Failed to connect to API');
    }

    setLoading(false);
    setScanning(false);
  };

  const stopScan = () => {
    setScanning(false);
    setLoading(false);
  };

  const formatAddress = (addr) => addr ? `${addr.slice(0, 10)}...${addr.slice(-8)}` : '';

  return (
    <>
      <Head>
        <title>Aztec Prover Rewards Checker</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </Head>

      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <h1 style={styles.title}>Prover Rewards Checker</h1>
          <p style={styles.subtitle}>Monitor your rollup prover rewards in real time.</p>
        </div>

        {/* Network Toggle */}
        <div style={styles.section}>
          <label style={styles.label}>Rollup Contract</label>
          <button style={styles.networkBtn}>MAINNET</button>
        </div>

        {/* Input Section */}
        <div style={styles.inputGrid}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Prover Address</label>
            <input
              type="text"
              placeholder="0x..."
              value={proverAddress}
              onChange={(e) => setProverAddress(e.target.value)}
              style={styles.input}
            />
          </div>
          <div style={styles.inputGroup}>
            <label style={styles.label}>RPC URL (Optional)</label>
            <input
              type="text"
              placeholder="https://eth.llamarpc.com"
              value={rpcUrl}
              onChange={(e) => setRpcUrl(e.target.value)}
              style={styles.input}
            />
          </div>
        </div>

        {/* Scan Button */}
        {scanning ? (
          <>
            <button style={styles.scanningBtn} disabled>
              <span style={styles.spinner}>◈</span>
              Scanning {scanProgress.current}/{scanProgress.total} epochs...
            </button>
            <button style={styles.stopBtn} onClick={stopScan}>
              Stop Scanning
            </button>
          </>
        ) : (
          <button style={styles.scanBtn} onClick={startScan} disabled={loading}>
            {loading ? 'Loading...' : 'Start Scanning'}
          </button>
        )}

        {error && <div style={styles.error}>{error}</div>}

        {/* Results */}
        {result && (
          <>
            {/* Info Card */}
            <div style={styles.infoCard}>
              <div style={styles.infoRow}>
                <span style={styles.infoLabel}>Current Epoch:</span>
                <span style={styles.infoValue}>{result.currentEpoch}</span>
              </div>
              <div style={styles.infoRow}>
                <span style={styles.infoLabel}>Rollup Contract:</span>
                <a 
                  href={`https://etherscan.io/address/${result.rollupContract}`}
                  target="_blank"
                  rel="noreferrer"
                  style={styles.link}
                >
                  {result.rollupContract}
                </a>
              </div>
            </div>

            {/* Rewards Card */}
            <div style={styles.rewardsCard}>
              <h3 style={styles.cardTitle}>Total Cumulative Rewards *:</h3>
              <div style={styles.rewardAmount}>
                <span style={styles.rewardValue}>{result.summary.totalRewards.toFixed(6)}</span>
                <span style={styles.rewardToken}> AZTEC</span>
                <span style={styles.rewardPending}> (+0 AZTEC)</span>
              </div>
              <div style={styles.rewardUsd}>≈ ${result.summary.totalRewardsUSD} USD</div>
              <p style={styles.disclaimer}>
                * Only finalized epochs count toward the total. The latest epoch is still pending and may decrease if more provers submit.
              </p>
              <div style={styles.sharesRow}>
                <span style={styles.sharesLabel}>Current Shares:</span>
                <span style={styles.sharesValue}>{result.summary.currentShares.toLocaleString()}</span>
              </div>
            </div>

            {/* Rewards Table */}
            <h2 style={styles.tableTitle}>Rewards by Epoch</h2>
            <div style={styles.tableContainer}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Epoch</th>
                    <th style={styles.th}>Rewards (AZTEC)</th>
                    <th style={styles.th}>Cumulative (AZTEC)</th>
                    <th style={styles.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.allEpochs.map((epoch) => (
                    <tr key={epoch.epoch} style={styles.tr}>
                      <td style={styles.td}>{epoch.epoch}</td>
                      <td style={{
                        ...styles.td,
                        color: epoch.reward > 0 ? '#e9b947' : '#666',
                        fontFamily: "'JetBrains Mono', monospace"
                      }}>
                        {epoch.reward.toFixed(6)}
                      </td>
                      <td style={{
                        ...styles.td,
                        color: '#a78bfa',
                        fontFamily: "'JetBrains Mono', monospace"
                      }}>
                        {epoch.cumulative.toFixed(6)}
                      </td>
                      <td style={styles.td}>
                        <span style={{
                          ...styles.statusBadge,
                          backgroundColor: epoch.status === 'finalized' ? '#065f46' : '#78350f',
                          color: epoch.status === 'finalized' ? '#6ee7b7' : '#fbbf24'
                        }}>
                          {epoch.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p style={styles.footnote}>
              * Only finalized epochs count toward the total. The latest epoch is still pending and may decrease if more provers submit.
            </p>
          </>
        )}

        {/* Footer */}
        <footer style={styles.footer}>
          <p>Aztec Ignition Mainnet | Rollup Contract: <a href="https://etherscan.io/address/0x603bb2c05D474794ea97805e8De69bCcFb3bCA12" target="_blank" rel="noreferrer" style={styles.footerLink}>0x603b...CA12</a></p>
        </footer>
      </div>
    </>
  );
}

const styles = {
  container: {
    minHeight: '100vh',
    backgroundColor: '#0f0f1a',
    color: '#e0e0e0',
    fontFamily: "'Space Grotesk', sans-serif",
    padding: '30px 20px',
    maxWidth: '900px',
    margin: '0 auto'
  },
  header: {
    textAlign: 'center',
    marginBottom: '30px'
  },
  title: {
    fontSize: '2rem',
    fontWeight: '700',
    color: '#fff',
    marginBottom: '8px',
    letterSpacing: '-0.5px'
  },
  subtitle: {
    color: '#888',
    fontSize: '1rem',
    margin: 0
  },
  section: {
    marginBottom: '20px'
  },
  label: {
    display: 'block',
    color: '#888',
    fontSize: '0.85rem',
    marginBottom: '8px',
    fontWeight: '500'
  },
  networkBtn: {
    width: '100%',
    padding: '14px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
    color: '#000',
    fontWeight: '700',
    fontSize: '1rem',
    cursor: 'default',
    letterSpacing: '1px'
  },
  inputGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '15px',
    marginBottom: '20px'
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column'
  },
  input: {
    padding: '14px 16px',
    borderRadius: '12px',
    border: '2px solid #2a2a40',
    backgroundColor: '#1a1a2e',
    color: '#fff',
    fontSize: '0.95rem',
    fontFamily: "'JetBrains Mono', monospace",
    outline: 'none',
    transition: 'border-color 0.2s'
  },
  scanBtn: {
    width: '100%',
    padding: '16px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
    color: '#fff',
    fontWeight: '600',
    fontSize: '1rem',
    cursor: 'pointer',
    marginBottom: '15px',
    transition: 'transform 0.2s, box-shadow 0.2s'
  },
  scanningBtn: {
    width: '100%',
    padding: '16px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
    color: '#fff',
    fontWeight: '600',
    fontSize: '1rem',
    cursor: 'not-allowed',
    marginBottom: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px'
  },
  spinner: {
    animation: 'spin 1s linear infinite',
    display: 'inline-block'
  },
  stopBtn: {
    width: '100%',
    padding: '14px',
    borderRadius: '12px',
    border: 'none',
    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
    color: '#fff',
    fontWeight: '600',
    fontSize: '1rem',
    cursor: 'pointer',
    marginBottom: '20px'
  },
  error: {
    backgroundColor: '#7f1d1d',
    color: '#fca5a5',
    padding: '12px 16px',
    borderRadius: '10px',
    marginBottom: '20px',
    textAlign: 'center'
  },
  infoCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: '14px',
    padding: '20px',
    marginBottom: '20px',
    borderLeft: '4px solid #f59e0b'
  },
  infoRow: {
    display: 'flex',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '10px'
  },
  infoLabel: {
    color: '#ef4444',
    fontWeight: '600'
  },
  infoValue: {
    color: '#22c55e',
    fontFamily: "'JetBrains Mono', monospace"
  },
  link: {
    color: '#60a5fa',
    textDecoration: 'none',
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '0.9rem'
  },
  rewardsCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: '14px',
    padding: '25px',
    marginBottom: '30px',
    borderLeft: '4px solid #8b5cf6'
  },
  cardTitle: {
    color: '#fff',
    fontSize: '1.1rem',
    fontWeight: '600',
    marginBottom: '15px',
    marginTop: 0
  },
  rewardAmount: {
    marginBottom: '8px'
  },
  rewardValue: {
    color: '#22d3ee',
    fontSize: '2rem',
    fontWeight: '700',
    fontFamily: "'JetBrains Mono', monospace"
  },
  rewardToken: {
    color: '#22d3ee',
    fontSize: '1.5rem',
    fontWeight: '600'
  },
  rewardPending: {
    color: '#22c55e',
    fontSize: '1.2rem'
  },
  rewardUsd: {
    color: '#10b981',
    fontSize: '1.1rem',
    marginBottom: '15px',
    fontFamily: "'JetBrains Mono', monospace"
  },
  disclaimer: {
    color: '#888',
    fontSize: '0.85rem',
    margin: '15px 0',
    lineHeight: '1.5'
  },
  sharesRow: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center'
  },
  sharesLabel: {
    color: '#f59e0b',
    fontWeight: '600'
  },
  sharesValue: {
    color: '#22c55e',
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: '1.1rem'
  },
  tableTitle: {
    color: '#fff',
    fontSize: '1.3rem',
    fontWeight: '600',
    marginBottom: '15px'
  },
  tableContainer: {
    backgroundColor: '#1a1a2e',
    borderRadius: '14px',
    overflow: 'hidden',
    marginBottom: '20px'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse'
  },
  th: {
    backgroundColor: '#2563eb',
    color: '#fff',
    padding: '14px 20px',
    textAlign: 'left',
    fontSize: '0.9rem',
    fontWeight: '600'
  },
  tr: {
    borderBottom: '1px solid #2a2a40'
  },
  td: {
    padding: '12px 20px',
    fontSize: '0.95rem'
  },
  statusBadge: {
    padding: '4px 10px',
    borderRadius: '6px',
    fontSize: '0.8rem',
    fontWeight: '500'
  },
  footnote: {
    color: '#ef4444',
    fontSize: '0.85rem',
    marginBottom: '30px',
    lineHeight: '1.5'
  },
  footer: {
    textAlign: 'center',
    color: '#666',
    fontSize: '0.85rem',
    paddingTop: '30px',
    borderTop: '1px solid #2a2a40'
  },
  footerLink: {
    color: '#60a5fa',
    textDecoration: 'none'
  }
};

// Add CSS animation for spinner
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    input:focus {
      border-color: #6366f1 !important;
    }
    button:hover:not(:disabled) {
      transform: translateY(-2px);
      box-shadow: 0 4px 20px rgba(99, 102, 241, 0.3);
    }
    @media (max-width: 600px) {
      .inputGrid {
        grid-template-columns: 1fr !important;
      }
    }
  `;
  document.head.appendChild(style);
}
