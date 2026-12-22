// BTC and ETH trading volume on Gate.io perpetuals: the last 24 full hours, against the 24 before.
const API = "https://api.gateio.ws/api/v4/futures/usdt/candlesticks?interval=1h&limit=49&contract=";
const COINS = ["BTC", "ETH"], REFRESH = 15, HOUR = 3600000;
const M = Modifier, P = ColorProvider, middle = Alignment.CenterVertically;
const K = { ground: P("#3A2A66", "#221840"), ink: P("#FFFFFF", "#F6F3FF"), soft: P("#D6CEEA", "#C2B9DA"), accent: P("#FFC65C", "#FFC65C"), track: P("#57488A", "#40345F") };

const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const soft = (text, size = 13, m = M) => say(text, size, FontWeight.Normal, K.soft, m);
const gap = h => Spacer(M.height(h));

const usd = (ctx, v) => {
  const [n, unit] = v >= 999.5e6 ? [v / 1e9, "B"] : v >= 999500 ? [v / 1e6, "M"] : v >= 1000 ? [v / 1e3, "K"] : [v, ""];
  return "$" + new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: unit && n < 99.95 ? 1 : 0 }).format(n) + unit;
};
const hourOf = (ctx, ms) => new Intl.DateTimeFormat(ctx.locale, { hour: "numeric", minute: "2-digit", hourCycle: ctx.units.hours === 12 ? "h12" : "h23", timeZone: ctx.timeZone }).format(new Date(ms));
const change = (c, lead) => {
  if (!c.before) return "Son 24 saat";
  const p = Math.round((c.all / c.before - 1) * 100);
  return p ? lead + "%" + Math.abs(p) + (p > 0 ? " fazla" : " az") : "Aynı düzeyde";
};
// A filled curve of the hours from 0. Both coins share 1 scale. The dot is the busiest hour.
const wave = (c, top, m) => Chart(m.semantics({ contentDescription: c.id + " saatlik hacim" }), { type: "area", data: c.hours, color: K.accent, fill: { from: 0.35, to: 0.35 }, lineWidth: 2.5, xAxis: false, yAxis: false, domain: [0, top], mark: { at: c.peak, dot: 8 } });
const again = IconButton(M.size(20).requiredSize(32), { onClick: action("refresh") }, Icon("arrowClockwise", M.size(20), { tint: K.ink, bold: true, contentDescription: "Yenile" }));

widget = {
  initialState: { coins: [], at: 0 },
  refreshMinutes: REFRESH,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    ctx.state.coins = await Promise.all(COINS.map(async id => {
      const r = await fetch(API + id + "_USDT");
      if (!r.ok) throw new Error("Gate.io " + r.status);
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows.every(x => Number.isFinite(+x.sum) && x.t > 0)) throw new Error("Gate.io format");
      // The running hour is not full yet: it would look like a fall.
      const full = rows.sort((a, b) => a.t - b.t).filter(x => x.t * 1000 + HOUR <= ctx.now).slice(-48);
      if (full.length < 24) throw new Error("Gate.io hours");
      const sum = list => list.reduce((t, x) => t + +x.sum, 0), day = full.slice(-24), hours = day.map(x => Math.round(+x.sum));
      const peak = hours.indexOf(Math.max(...hours));
      return { id, hours, all: Math.round(sum(day)), before: full.length === 48 ? Math.round(sum(full.slice(0, 24))) : 0, peak, peakAt: day[peak].t * 1000 };
    }));
    ctx.state.at = ctx.now;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  render(ctx) {
    const E = edge(ctx), S = ctx.fontScale, f = ctx.size, W = ctx.width - 2 * E, H = ctx.height - 2 * E;
    const coins = ctx.state.coins, ready = coins.length === COINS.length;
    const age = Math.floor((ctx.now - ctx.state.at) / HOUR), late = ready && ctx.now - ctx.state.at > 2 * REFRESH * 60000;
    const when = late ? (age ? age + " sa önce" : "Eski veri") : "24 saat";
    const head = Row(M.fillMaxWidth(), { verticalAlignment: middle }, soft(W >= 140 * S ? "Hacim · " + when : late ? when : "Hacim", 15, M.weight(1)), f === "small" ? null : again);
    const root = (...parts) => Surface({ color: K.ground, contentColor: K.ink }, Column(M.fillMaxSize().padding(E), parts));
    if (!ready) return root(head, gap(4), say(ctx.loadError ? "Veri yok" : "Yükleniyor", W < 130 ? 17 : 28, FontWeight.Bold, K.ink), Spacer(M.weight(1)), Box(M.fillMaxWidth().height(8).background(K.track, CircleShape)));

    const max = Math.max(1, ...coins.flatMap(c => c.hours));
    const side = f === "wide", w = side ? (W - 20) / 2 : W, h = side ? H - 28 * S : (H - 28 * S - 16) / 2;
    const small = f === "small", size = small ? (h < 50 * S ? 15 : 17) : h < 80 * S || w < 110 ? (w < 110 ? 17 : 20) : 28;
    const block = (c, m) => {
      const total = say(usd(ctx, c.all), size, FontWeight.Bold, K.ink);
      const roomy = h >= 84 * S, lead = w >= 240 * S ? "Önceki güne göre " : w >= 125 * S ? "Dünden " : "", name = say(c.id, size > 20 ? 17 : 15, FontWeight.SemiBold, K.soft);
      const peak = soft("En yoğun " + hourOf(ctx, c.peakAt) + (w >= 250 * S ? " · saatte " + usd(ctx, c.hours[c.peak]) : ""));
      return Column(m, small ? say(c.id + " " + usd(ctx, c.all), size, FontWeight.Bold, K.ink) : Row(M.fillMaxWidth(), { verticalAlignment: middle }, name, Spacer(M.weight(1)), total),
        roomy && !small ? [gap(2), soft(change(c, lead))] : null, gap(small ? 2 : 4), wave(c, max * (small ? 1.35 : 1.12), M.fillMaxWidth().weight(1)),
        !small && h >= 120 * S && w >= 125 * S ? [gap(4), peak] : null);
    };
    const last = f === "large" && H >= 400 * S ? [gap(12), Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.SpaceBetween }, soft("24 saat önce"), soft("Gate.io vadeli"), soft("Şimdi"))] : null;
    return root(head, gap(small ? 6 : 8), side ? Row(M.fillMaxWidth().weight(1), { horizontalArrangement: Arrangement.spacedBy(20) }, coins.map(c => block(c, M.weight(1).fillMaxHeight())))
      : [block(coins[0], M.fillMaxWidth().weight(1)), gap(small ? 8 : 12), block(coins[1], M.fillMaxWidth().weight(1))], last);
  },
};
