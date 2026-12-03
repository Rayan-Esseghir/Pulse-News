/**
 * js/worldWidgets.js
 * Live World Clocks, Algiers Weather (Open-Meteo), and Currency/Crypto Pulse
 */

export function startWorldClocks() {
  const zones = [
    { id: 'clockAlgiers', tz: 'Africa/Algiers' },
    { id: 'clockLondon', tz: 'Europe/London' },
    { id: 'clockNY', tz: 'America/New_York' },
    { id: 'clockTokyo', tz: 'Asia/Tokyo' },
  ];

  const update = () => {
    const now = new Date();
    zones.forEach(({ id, tz }) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = now.toLocaleTimeString('en-GB', {
          timeZone: tz,
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    });
  };

  update();
  setInterval(update, 30000);
}

export async function fetchAlgiersWeather() {
  const el = document.getElementById('algiersWeather');
  if (!el) return;
  try {
    const res = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=36.7538&longitude=3.0588&current_weather=true'
    );
    const data = await res.json();
    const temp = Math.round(data?.current_weather?.temperature);
    if (Number.isFinite(temp)) {
      el.textContent = `🌤️ Algiers: ${temp}°C`;
    }
  } catch {
    // Gracefully keep placeholder
  }
}

export async function fetchMarketPulse() {
  const el = document.getElementById('marketPulse');
  if (!el) return;
  try {
    const [fxRes, cryptoRes] = await Promise.allSettled([
      fetch('https://open.er-api.com/v6/latest/EUR').then((r) => r.json()),
      fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd').then((r) =>
        r.json()
      ),
    ]);

    const parts = [];
    if (fxRes.status === 'fulfilled' && fxRes.value?.rates?.DZD) {
      parts.push(`💶 1 EUR = ${fxRes.value.rates.DZD.toFixed(1)} DZD`);
    }
    if (cryptoRes.status === 'fulfilled' && cryptoRes.value?.bitcoin?.usd) {
      parts.push(`₿ $${cryptoRes.value.bitcoin.usd.toLocaleString()}`);
    }
    el.textContent = parts.join(' · ');
  } catch {
    // Gracefully hide if offline
  }
}
