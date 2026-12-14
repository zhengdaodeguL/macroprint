// Small statistics helpers: running mean/sd, logistic regression, metrics.
// Zero dependencies; used by the extractor (backtest) and tests.

export class RunningStat {
  constructor() { this.n = 0; this.mean = 0; this.m2 = 0; }
  add(x) {
    if (typeof x !== 'number' || !Number.isFinite(x)) return;
    this.n += 1;
    const d = x - this.mean;
    this.mean += d / this.n;
    this.m2 += d * (x - this.mean);
  }
  get sd() { return this.n > 1 ? Math.sqrt(this.m2 / (this.n - 1)) : 0; }
  summary() {
    return {
      n: this.n,
      mean: this.n ? round(this.mean) : null,
      sd: this.n > 1 ? round(this.sd) : null,
    };
  }
}

export function round(x, digits = 4) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return x;
  const p = 10 ** digits;
  return Math.round(x * p) / p;
}

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/**
 * L2-regularized logistic regression by full-batch gradient descent.
 * X rows are feature vectors (already numeric); y is 0/1.
 * Features are standardized using train statistics only.
 */
export function trainLogistic(X, y, { iterations = 800, lr = 0.1, l2 = 1.0 } = {}) {
  const d = X[0]?.length ?? 0;
  const means = Array(d).fill(0);
  const sds = Array(d).fill(1);
  for (let j = 0; j < d; j++) {
    const s = new RunningStat();
    for (const row of X) s.add(row[j]);
    means[j] = s.mean;
    sds[j] = s.sd > 0 ? s.sd : 1;
  }
  const Z = X.map((row) => row.map((v, j) => (v - means[j]) / sds[j]));
  let w = Array(d).fill(0);
  let b = 0;
  const n = X.length;
  for (let it = 0; it < iterations; it++) {
    const gw = Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * Z[i][j];
      const err = sigmoid(z) - y[i];
      gb += err;
      for (let j = 0; j < d; j++) gw[j] += err * Z[i][j];
    }
    b -= (lr * gb) / n;
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / n + (l2 * w[j]) / n);
  }
  return {
    weights: w, bias: b, means, sds,
    predict(row) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * ((row[j] - means[j]) / sds[j]);
      return sigmoid(z);
    },
  };
}

export function classificationMetrics(probs, y) {
  const n = y.length;
  if (!n) return { n: 0, accuracy: null, logLoss: null, brier: null };
  let correct = 0; let ll = 0; let br = 0;
  for (let i = 0; i < n; i++) {
    const p = Math.min(0.999999, Math.max(1e-6, probs[i]));
    if ((p >= 0.5 ? 1 : 0) === y[i]) correct += 1;
    ll += -(y[i] * Math.log(p) + (1 - y[i]) * Math.log(1 - p));
    br += (p - y[i]) ** 2;
  }
  return {
    n,
    accuracy: round(correct / n),
    logLoss: round(ll / n),
    brier: round(br / n),
  };
}

/**
 * Chronological split: sort by date string, first `trainFraction` train.
 * Returns indices into the original array. No shuffling — the test set is
 * strictly later than the train set (walk-forward discipline).
 */
export function chronologicalSplit(dates, trainFraction = 0.7) {
  const order = dates.map((d, i) => [d, i]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
  const cut = Math.floor(order.length * trainFraction);
  return {
    trainIdx: order.slice(0, cut).map(([, i]) => i),
    testIdx: order.slice(cut).map(([, i]) => i),
    trainEndDate: cut > 0 ? order[cut - 1][0] : null,
    testStartDate: cut < order.length ? order[cut][0] : null,
  };
}
