import { useCallback, useEffect, useState } from 'react';
import client, { errorMessage } from '../api/client.js';

const money = (n) => `${Number(n ?? 0).toFixed(2)} EGP`;
const TYPE_LABEL = { top_up: 'Top-up', rental_charge: 'Ride payment', reservation_fee: 'Reservation fee' };

export default function Wallet() {
  const [wallet, setWallet] = useState(null);
  const [unpaid, setUnpaid] = useState({ unpaid_rides: [], amount_due: 0 });
  const [history, setHistory] = useState([]);
  const [amount, setAmount] = useState('');
  const [card, setCard] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    Promise.all([client.get('/wallet'), client.get('/wallet/unpaid'), client.get('/wallet/transactions')])
      .then(([w, u, t]) => { setWallet(w.data); setUnpaid(u.data); setHistory(t.data); })
      .catch((e) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const topUp = async (e) => {
    e.preventDefault();
    setError(''); setOk(''); setBusy('topup');
    try {
      await client.post('/wallet/top-up', { amount: Number(amount), card_last_four: card });
      setOk(`Added ${money(amount)} to your wallet.`);
      setAmount(''); setCard('');
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const pay = async (id) => {
    setError(''); setOk(''); setBusy(`pay${id}`);
    try {
      await client.post(`/wallet/pay/${id}`);
      setOk('Ride paid. You can unlock bikes again.');
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <main className="page">
      <h1>Wallet</h1>
      <div className="card wallet-balance">
        <span className="muted">Balance</span>
        <b>{wallet ? money(wallet.balance) : '...'}</b>
      </div>
      {error && <div className="error">{error}</div>}
      {ok && <div className="ok">{ok}</div>}

      {unpaid.unpaid_rides.length > 0 && (
        <>
          <h2>Unpaid rides ({money(unpaid.amount_due)} due)</h2>
          {unpaid.unpaid_rides.map((r) => (
            <div className="card row" key={r.rental_id}>
              <div>
                <b>{money(r.total_cost)}</b>
                <div className="muted">{new Date(r.docked_at).toLocaleString()}</div>
              </div>
              <button className="btn red" onClick={() => pay(r.rental_id)} disabled={busy === `pay${r.rental_id}`}>
                {busy === `pay${r.rental_id}` ? 'Paying...' : 'Pay now'}
              </button>
            </div>
          ))}
          {wallet && wallet.balance < unpaid.amount_due && (
            <p className="muted">Your balance is lower than the amount due. Top up first.</p>
          )}
        </>
      )}

      <h2>Top up</h2>
      <form className="card" onSubmit={topUp}>
        <label htmlFor="amount">Amount (EGP)</label>
        <input id="amount" type="number" min="1" max="10000" step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <label htmlFor="card">Last 4 digits of your Visa card</label>
        <input id="card" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={card} onChange={(e) => setCard(e.target.value.replace(/\D/g, ''))} required />
        <p className="muted">We only keep the last four digits. Never type the full card number.</p>
        <button className="btn full" disabled={busy === 'topup'}>{busy === 'topup' ? 'Adding...' : 'Add money'}</button>
      </form>

      <h2>Recent activity</h2>
      {history.slice(0, 8).map((t) => (
        <div className="card row" key={t.wallet_transaction_id}>
          <div>
            <b>{TYPE_LABEL[t.transaction_type] || t.transaction_type}</b>
            <div className="muted">{new Date(t.created_at).toLocaleString()}</div>
          </div>
          <b>{t.transaction_type === 'top_up' ? '+' : '-'}{money(t.amount)}</b>
        </div>
      ))}
      {!history.length && !error && <p className="muted">No activity yet.</p>}
    </main>
  );
}
