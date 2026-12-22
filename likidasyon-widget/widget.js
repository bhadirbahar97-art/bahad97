// BTC and ETH liquidations of the last 24 hours on Gate.io perpetuals: longs run left, shorts run right.
const API = "https://api.gateio.ws/api/v4/futures/usdt/contract_stats?interval=1h&limit=24&contract=";
const MORE = "https://www.coinglass.com/LiquidationData";
const COINS = ["BTC", "ETH"], REFRESH = 15;
const M = Modifier, P = ColorProvider, middle = Alignment.CenterVertically;
const K = { ground: P("#1F3B3A", "#142827"), ink: P("#FFFFFF", "#F2F7F6"), soft: P("#C6D6D4", "#B4C4C2"), track: P("#3D5856", "#304644"), long: P("#FF9E80", "#FF9E80"), short: P("#7FE0C3", "#7FE0C3") };

const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const soft = (text, size = 13, m = M) => say(text, size, FontWeight.Normal, K.soft, m);
const gap = h => Spacer(M.height(h));

const usd = (ctx, v) => {
  const [n, unit] = v >= 999.5e6 ? [v / 1e9, "B"] : v >= 999500 ? [v / 1e6, "M"] : v >= 1000 ? [v / 1e3, "K"] : [v, ""];
  return "$" + new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: unit && n < 99.95 ? 1 : 0 }).format(n) + unit;
};
const sum = (hours, i) => hours.reduce((total, h) => total + h[i], 0);
const read = c => { const long = sum(c.hours, 0), short = sum(c.hours, 1), all = long + short; return { id: c.id, long, short, all, part: all ? Math.round(Math.max(long, short) / all * 100) : 0, side: long >= short ? "Long" : "Short" }; };
const verdict = c => (c.all ? c.side + " %" + c.part : "Hiç yok");

// One lane: both sides of every coin are on the same scale, so the lengths compare.
const half = (share, color, left, h) => {
  const s = Math.min(1, Math.max(share > 0 ? 0.04 : 0, share)), fill = s > 0 ? Box(M.weight(s).fillMaxHeight().background(color)) : null, rest = s < 1 ? Spacer(M.weight(1 - s)) : null;
  const shape = left ? RoundedCornerShape({ topStart: h / 2, bottomStart: h / 2 }) : RoundedCornerShape({ topEnd: h / 2, bottomEnd: h / 2 });
  return Row(M.weight(1).fillMaxHeight().clip(shape).background(K.track), left ? [rest, fill] : [fill, rest]);
};
const lane = (c, max, h) => CompositionLocalProvider(LocalLayoutDirection.provides(LayoutDirection.Ltr), Row(M.fillMaxWidth().height(h), { horizontalArrangement: Arrangement.spacedBy(4) }, half(c.long / max, K.long, true, h), half(c.short / max, K.short, false, h)));
const side = (ctx, name, v, color) => say(name + " " + usd(ctx, v), 13, FontWeight.SemiBold, color);
const sides = (ctx, c, room) => (room >= 165 * ctx.fontScale
  ? Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.SpaceBetween }, side(ctx, "Long", c.long, K.long), side(ctx, "Short", c.short, K.short))
  : say(verdict(c), 13, FontWeight.SemiBold, c.side === "Long" ? K.long : K.short));

// 24 hours: shorts up, longs down from one middle line.
const history = (coins, m) => {
  const n = Math.max(...coins.map(c => c.hours.length)), hours = Array.from({ length: n }, (_, i) => [0, 1].map(k => coins.reduce((t, c) => t + (c.hours[c.hours.length - n + i]?.[k] ?? 0), 0)));
  // The middle line sits where both peaks use the full height, on one scale.
  const peakL = Math.max(0, ...hours.map(h => h[0])), peakS = Math.max(0, ...hours.map(h => h[1])), unit = 94 / Math.max(1, peakL + peakS), mid = peakL + peakS ? 3 + peakS * unit : 50;
  return Canvas(m.semantics({ contentDescription: "Saatlik likidasyon, yukarı short, aşağı long" }), { viewport: [n * 10, 100], contentScale: ContentScale.FillBounds }, d => hours.forEach(([l, s], i) => {
    const up = Math.max(1.5, s * unit), down = Math.max(1.5, l * unit);
    d.drawRect({ color: K.short, topLeft: Offset(i * 10 + 1.5, mid - 1 - up), size: Size(7, up) });
    d.drawRect({ color: K.long, topLeft: Offset(i * 10 + 1.5, mid + 1), size: Size(7, down) });
  }));
};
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
      if (!Array.isArray(rows) || !rows.length || !rows.every(x => Number.isFinite(+x.long_liq_usd) && Number.isFinite(+x.short_liq_usd))) throw new Error("Gate.io format");
      return { id, hours: rows.sort((a, b) => a.time - b.time).slice(-24).map(x => [Math.round(+x.long_liq_usd), Math.round(+x.short_liq_usd)]) };
    }));
    ctx.state.at = ctx.now;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  render(ctx) {
    const E = edge(ctx), S = ctx.fontScale, f = ctx.size, W = ctx.width - 2 * E, H = ctx.height - 2 * E, flat = f === "wide" && ctx.height < 160;
    const ready = ctx.state.coins.length === COINS.length, coins = ready ? ctx.state.coins : COINS.map(id => ({ id, hours: [] }));
    const all = coins.map(read), max = Math.max(1, ...all.flatMap(c => [c.long, c.short]));
    const age = Math.floor((ctx.now - ctx.state.at) / 3600000), late = ready && ctx.now - ctx.state.at > 2 * REFRESH * 60000;
    const when = late ? (age ? age + " sa önce" : "Eski veri") : "24 saat";
    const root = (...parts) => Surface({ color: K.ground, contentColor: K.ink }, Column(M.fillMaxSize().padding(E), parts));
    const head = Row(M.fillMaxWidth(), { verticalAlignment: middle }, soft(W >= 200 * S ? "Likidasyon · " + when : late ? when : "Likidasyon", 15, M.weight(1)), f === "small" ? null : again);
    const total = c => (ready ? usd(ctx, c.all) : ctx.loadError ? "Veri yok" : "Yükleniyor");
    const link = (m = M) => m.clickable(openUrl(MORE));

    if (f === "small" || flat) {
      const w = flat ? (W - 16) / 2 : W, roomy = !flat && H >= 150 * S;
      const block = (c, m) => Column(link(m), { verticalArrangement: Arrangement.spacedBy(roomy ? 5 : 4) },
        Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(6) }, soft(c.id), say(total(c), w < 130 ? 15 : 20, FontWeight.Bold, K.ink, M.weight(1))),
        lane(c, max, 10), roomy ? say(ready ? verdict(c) : "Long | Short", 13, FontWeight.SemiBold, c.side === "Long" ? K.long : K.short) : null);
      return root(head, Spacer(M.weight(1)), flat ? Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.spacedBy(16) }, all.map(c => block(c, M.weight(1)))) : [block(all[0], M.fillMaxWidth()), Spacer(M.weight(1)), block(all[1], M.fillMaxWidth())]);
    }
    if (f === "wide") {
      const left = W >= 280 ? 108 : 76, row = c => Row(link(M.fillMaxWidth()), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(12) },
        Column(M.width(left), soft(c.id), say(total(c), left > 100 ? 20 : 15, FontWeight.Bold, K.ink)),
        Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, lane(c, max, 14), sides(ctx, c, W - left - 12)));
      return root(head, Spacer(M.weight(1)), row(all[0]), Spacer(M.weight(1)), row(all[1]));
    }
    const wide = f === "large", room = H - 24 * S, chart = room >= (wide ? 270 : 290) * S, words = wide && room >= 370 * S;
    const block = c => Column(link(M.fillMaxWidth()),
      wide ? Row(M.fillMaxWidth(), { verticalAlignment: middle }, say(c.id, 17, FontWeight.SemiBold, K.ink, M.weight(1)), say(total(c), 28, FontWeight.Bold, K.ink))
        : [soft(c.id, 15), say(total(c), W >= 130 ? 28 : 20, FontWeight.Bold, K.ink)],
      gap(6), lane(c, max, 16), gap(6), sides(ctx, c, W));
    const past = [Row(M.fillMaxWidth(), soft(wide ? "Saat saat, BTC + ETH" : "Saat saat", 13, M.weight(1)), wide ? soft("Gate.io") : null), gap(6), history(ready ? coins : [{ hours: Array(24).fill([0, 0]) }], M.fillMaxWidth().weight(1)), gap(4),
      Row(M.fillMaxWidth(), { horizontalArrangement: Arrangement.SpaceBetween }, soft(wide ? "24 saat önce" : "-24 sa"), soft("Şimdi"))];
    const meaning = [gap(12), soft("Long: fiyat düşünce kapanan"), gap(4), soft("Short: fiyat çıkınca kapanan")];
    return root(head, chart ? gap(12) : Spacer(M.weight(1)), block(all[0]), chart ? gap(16) : Spacer(M.weight(1)), block(all[1]), chart ? [gap(16), past] : null, words ? meaning : null);
  },
};
