import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Title
);

function formatNumber(n) {
  if (n === null || n === undefined) return "-";
  return n.toLocaleString();
}

export default function App() {
  const [coins, setCoins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState("market"); 
  
  
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("favCoins") || "[]");
    } catch {
      return [];
    }
  });

  // Wallet functionality
  const [wallet, setWallet] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("cryptoWallet") || "[]");
    } catch {
      return [];
    }
  });

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [buySellModalOpen, setBuySellModalOpen] = useState(false);
  const [selectedCoin, setSelectedCoin] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartData, setChartData] = useState(null);
  const [transactionAmount, setTransactionAmount] = useState("");
  const [transactionType, setTransactionType] = useState("buy"); 
  const [portfolioValue, setPortfolioValue] = useState(0);

  // Fetch top coins
  useEffect(() => {
    fetchCoins();
    const interval = setInterval(fetchCoins, 60000); 
    return () => clearInterval(interval);
  }, []);

  // Calculate portfolio value when coins or wallet changes
  useEffect(() => {
    calculatePortfolioValue();
  }, [coins, wallet]);

  async function fetchCoins() {
    setLoading(true);
    setError(null);
    try {
      const res = await axios.get(
        "https://api.coingecko.com/api/v3/coins/markets",
        {
          params: {
            vs_currency: "usd",
            order: "market_cap_desc",
            per_page: 100,
            page: 1,
            sparkline: false,
            price_change_percentage: "24h",
          },
        }
      );
      setCoins(res.data);
      setLoading(false);
    } catch (err) {
      setError(err.message || "Error fetching coins");
      setLoading(false);
    }
  }

  function toggleFavorite(id) {
    let next;
    if (favorites.includes(id)) {
      next = favorites.filter((x) => x !== id);
    } else {
      next = [...favorites, id];
    }
    setFavorites(next);
    localStorage.setItem("favCoins", JSON.stringify(next));
  }

  // Wallet functions
  function addToWallet(coin, amount, type) {
    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) return;
    
    const existingEntry = wallet.find(item => item.id === coin.id);
    let updatedWallet;
    
    if (existingEntry) {
      if (type === "buy") {
        updatedWallet = wallet.map(item => 
          item.id === coin.id 
            ? { ...item, amount: item.amount + numericAmount } 
            : item
        );
      } else if (type === "sell") {
        if (existingEntry.amount < numericAmount) {
          alert("You don't have enough to sell that amount");
          return;
        }
        updatedWallet = wallet.map(item => 
          item.id === coin.id 
            ? { ...item, amount: item.amount - numericAmount } 
            : item
        );
      }
    } else {
      if (type === "buy") {
        updatedWallet = [...wallet, { 
          id: coin.id, 
          name: coin.name, 
          symbol: coin.symbol, 
          image: coin.image,
          amount: numericAmount 
        }];
      } else {
        alert("You don't own any of this coin to sell");
        return;
      }
    }
    
    // Remove zero balances
    updatedWallet = updatedWallet.filter(item => item.amount > 0);
    
    setWallet(updatedWallet);
    localStorage.setItem("cryptoWallet", JSON.stringify(updatedWallet));
    setBuySellModalOpen(false);
    setTransactionAmount("");
  }

  function calculatePortfolioValue() {
    if (wallet.length === 0 || coins.length === 0) {
      setPortfolioValue(0);
      return;
    }
    
    let total = 0;
    wallet.forEach(walletItem => {
      const coinData = coins.find(coin => coin.id === walletItem.id);
      if (coinData) {
        total += walletItem.amount * coinData.current_price;
      }
    });
    
    setPortfolioValue(total);
  }

  // open details + load 7-day chart
  async function openDetails(coin) {
    setSelectedCoin(coin);
    setChartLoading(true);
    setChartData(null);
    try {
      const res = await axios.get(
        `https://api.coingecko.com/api/v3/coins/${coin.id}/market_chart`,
        {
          params: {
            vs_currency: "usd",
            days: 7,
          },
        }
      );
      // res.data.prices is array [[timestamp, price], ...]
      const prices = res.data.prices || [];
      const labels = prices.map((p) =>
        new Date(p[0]).toLocaleString(undefined, { month: "short", day: "numeric" })
      );
      const dataPoints = prices.map((p) => p[1]);
      setChartData({
        labels,
        datasets: [
          {
            label: `${coin.name} (7d)`,
            data: dataPoints,
            borderColor: 'rgb(59, 130, 246)',
            backgroundColor: 'rgba(59, 130, 246, 0.1)',
            fill: true,
            tension: 0.25,
          },
        ],
      });
      setChartLoading(false);
    } catch (err) {
      setChartLoading(false);
      setChartData(null);
      console.error("chart fetch error", err);
    }
  }

  function openBuySellModal(coin, type) {
    setSelectedCoin(coin);
    setTransactionType(type);
    setTransactionAmount("");
    setBuySellModalOpen(true);
  }

  const filtered = coins.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.symbol.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="app">
      <header className="header">
        <h1>CryptoTracker</h1>
        <div className="header-controls">
          <input
            placeholder="Search coin (e.g., bitcoin or btc)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="search"
          />
          <button className="refresh" onClick={fetchCoins}>
            Refresh
          </button>
          <button 
            className="wallet-btn"
            onClick={() => setWalletModalOpen(true)}
          >
            My Wallet
          </button>
        </div>
      </header>

      <nav className="tabs">
        <button 
          className={activeTab === "market" ? "tab active" : "tab"}
          onClick={() => setActiveTab("market")}
        >
          Market
        </button>
        <button 
          className={activeTab === "portfolio" ? "tab active" : "tab"}
          onClick={() => setActiveTab("portfolio")}
        >
          Portfolio
        </button>
      </nav>

      <main className="main">
        {loading ? (
          <div className="loading">Loading coins...</div>
        ) : error ? (
          <div className="error">{error}</div>
        ) : activeTab === "market" ? (
          <>
            <section className="fav-row">
              <h3>Your favorites</h3>
              <div className="fav-list">
                {favorites.length === 0 ? (
                  <small>No favorites yet — click the ★ on any coin.</small>
                ) : (
                  favorites
                    .map((id) => coins.find((c) => c.id === id))
                    .filter(Boolean)
                    .map((c) => (
                      <div key={c.id} className="fav-card" onClick={() => openDetails(c)}>
                        <img src={c.image} alt={c.symbol} width={22} />
                        <strong>{c.symbol.toUpperCase()}</strong>
                        <span>${formatNumber(c.current_price)}</span>
                      </div>
                    ))
                )}
              </div>
            </section>

            <section className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Coin</th>
                    <th>Price (USD)</th>
                    <th>24h %</th>
                    <th>Market Cap</th>
                    <th>Fav</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((coin) => (
                    <tr key={coin.id}>
                      <td>{coin.market_cap_rank}</td>
                      <td className="coin-cell">
                        <img src={coin.image} alt={coin.symbol} width={24} />
                        <div>
                          <div className="coin-name">{coin.name}</div>
                          <div className="coin-symbol">{coin.symbol.toUpperCase()}</div>
                        </div>
                      </td>
                      <td>${formatNumber(coin.current_price)}</td>
                      <td
                        className={
                          "change " +
                          (coin.price_change_percentage_24h >= 0 ? "positive" : "negative")
                        }
                      >
                        {coin.price_change_percentage_24h
                          ? coin.price_change_percentage_24h.toFixed(2) + "%"
                          : "-"}
                      </td>
                      <td>${formatNumber(coin.market_cap)}</td>
                      <td>
                        <button
                          className="fav-btn"
                          onClick={() => toggleFavorite(coin.id)}
                          title={favorites.includes(coin.id) ? "Remove favorite" : "Add favorite"}
                        >
                          {favorites.includes(coin.id) ? "★" : "☆"}
                        </button>
                      </td>
                      <td className="actions">
                        <button className="details" onClick={() => openDetails(coin)}>
                          Details
                        </button>
                        <button 
                          className="buy-btn"
                          onClick={() => openBuySellModal(coin, "buy")}
                        >
                          Buy
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        ) : (
          <section className="portfolio">
            <div className="portfolio-header">
              <h2>Your Portfolio</h2>
              <div className="portfolio-value">
                Total Value: <span>${formatNumber(portfolioValue)}</span>
              </div>
            </div>
            
            {wallet.length === 0 ? (
              <div className="empty-portfolio">
                <p>Your portfolio is empty</p>
                <button 
                  className="buy-btn"
                  onClick={() => setActiveTab("market")}
                >
                  Buy Crypto
                </button>
              </div>
            ) : (
              <div className="portfolio-table">
                <table>
                  <thead>
                    <tr>
                      <th>Coin</th>
                      <th>Holdings</th>
                      <th>Price</th>
                      <th>Value</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wallet.map(item => {
                      const coinData = coins.find(c => c.id === item.id);
                      if (!coinData) return null;
                      
                      const value = item.amount * coinData.current_price;
                      
                      return (
                        <tr key={item.id}>
                          <td className="coin-cell">
                            <img src={item.image} alt={item.symbol} width={24} />
                            <div>
                              <div className="coin-name">{item.name}</div>
                              <div className="coin-symbol">{item.symbol.toUpperCase()}</div>
                            </div>
                          </td>
                          <td>{item.amount} {item.symbol.toUpperCase()}</td>
                          <td>${formatNumber(coinData.current_price)}</td>
                          <td>${formatNumber(value)}</td>
                          <td>
                            <button 
                              className="buy-btn"
                              onClick={() => openBuySellModal(coinData, "buy")}
                            >
                              Buy
                            </button>
                            <button 
                              className="sell-btn"
                              onClick={() => openBuySellModal(coinData, "sell")}
                            >
                              Sell
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {selectedCoin && (
        <div className="modal" onClick={() => setSelectedCoin(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>
                {selectedCoin.name} <small>({selectedCoin.symbol.toUpperCase()})</small>
              </h2>
              <button onClick={() => setSelectedCoin(null)} className="close">
                ✕
              </button>
            </div>

            <div className="modal-body">
              <div className="coin-stats">
                <img src={selectedCoin.image} alt="" width={42} />
                <div>
                  <div>
                    <strong>Current:</strong> ${formatNumber(selectedCoin.current_price)}
                  </div>
                  <div>
                    <strong>24h:</strong>{" "}
                    <span
                      className={
                        selectedCoin.price_change_percentage_24h >= 0 ? "positive" : "negative"
                      }
                    >
                      {selectedCoin.price_change_percentage_24h
                        ? selectedCoin.price_change_percentage_24h.toFixed(2) + "%"
                        : "-"}
                    </span>
                  </div>
                  <div>
                    <strong>Market Cap:</strong> ${formatNumber(selectedCoin.market_cap)}
                  </div>
                </div>
              </div>

              <div className="chart-area">
                {chartLoading ? (
                  <p>Loading chart...</p>
                ) : chartData ? (
                  <Line
                    data={chartData}
                    options={{
                      responsive: true,
                      plugins: {
                        legend: { display: false },
                        title: { display: true, text: `${selectedCoin.name} - 7 day` },
                      },
                      scales: {
                        x: { ticks: { maxTicksLimit: 8 } },
                      },
                    }}
                  />
                ) : (
                  <p>No chart data available.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {walletModalOpen && (
        <div className="modal" onClick={() => setWalletModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>My Crypto Wallet</h2>
              <button onClick={() => setWalletModalOpen(false)} className="close">
                ✕
              </button>
            </div>
            <div className="modal-body">
              {wallet.length === 0 ? (
                <p>Your wallet is empty. Buy some crypto to get started!</p>
              ) : (
                <div className="wallet-list">
                  {wallet.map(item => (
                    <div key={item.id} className="wallet-item">
                      <img src={item.image} alt={item.symbol} width={32} />
                      <div className="wallet-info">
                        <h4>{item.name}</h4>
                        <p>{item.amount} {item.symbol.toUpperCase()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {buySellModalOpen && selectedCoin && (
        <div className="modal" onClick={() => setBuySellModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{transactionType === "buy" ? "Buy" : "Sell"} {selectedCoin.name}</h2>
              <button onClick={() => setBuySellModalOpen(false)} className="close">
                ✕
              </button>
            </div>
            <div className="modal-body">
              <div className="transaction-form">
                <div className="form-group">
                  <label>Amount ({selectedCoin.symbol.toUpperCase()})</label>
                  <input
                    type="number"
                    value={transactionAmount}
                    onChange={(e) => setTransactionAmount(e.target.value)}
                    placeholder="Enter amount"
                  />
                </div>
                <div className="form-group">
                  <label>Current Price</label>
                  <p>${formatNumber(selectedCoin.current_price)}</p>
                </div>
                <div className="form-group">
                  <label>Total</label>
                  <p>${formatNumber(transactionAmount * selectedCoin.current_price)}</p>
                </div>
                <button
                  className={transactionType === "buy" ? "buy-btn" : "sell-btn"}
                  onClick={() => addToWallet(selectedCoin, transactionAmount, transactionType)}
                >
                  {transactionType === "buy" ? "Buy" : "Sell"} {selectedCoin.symbol.toUpperCase()}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <footer className="footer">
        <small>
          Data from CoinGecko • Built with React • Portfolio value: ${formatNumber(portfolioValue)}
        </small>
      </footer>
    </div>
  );
}