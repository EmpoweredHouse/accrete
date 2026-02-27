export function mean(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function variance(values: number[], sample: boolean = true): number {
  if (values.length <= 1) {
    return 0;
  }

  const avg = mean(values);
  const squared = values.reduce((total, value) => total + ((value - avg) ** 2), 0);
  return squared / (sample ? values.length - 1 : values.length);
}

export function standardDeviation(values: number[], sample: boolean = true): number {
  return Math.sqrt(variance(values, sample));
}

export function ewma(values: number[], alpha: number = 0.3): number {
  if (values.length === 0) {
    return 0;
  }

  let current = values[0];
  for (let i = 1; i < values.length; i += 1) {
    current = (alpha * values[i]) + ((1 - alpha) * current);
  }
  return current;
}

export function zScore(value: number, values: number[]): number {
  const avg = mean(values);
  const std = standardDeviation(values);
  if (std === 0) {
    return 0;
  }
  return (value - avg) / std;
}

export function coefficientOfVariation(values: number[]): number {
  const avg = mean(values);
  if (avg === 0) {
    return 0;
  }
  return standardDeviation(values) / avg;
}

export function linearSlope(values: number[]): number {
  if (values.length <= 1) {
    return 0;
  }

  const xs = values.map((_, index) => index + 1);
  const xAvg = mean(xs);
  const yAvg = mean(values);

  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < values.length; i += 1) {
    numerator += (xs[i] - xAvg) * (values[i] - yAvg);
    denominator += (xs[i] - xAvg) ** 2;
  }

  if (denominator === 0) {
    return 0;
  }

  return numerator / denominator;
}

export function welchTTest(sampleA: number[], sampleB: number[]): number {
  if (sampleA.length < 2 || sampleB.length < 2) {
    return 0;
  }

  const meanA = mean(sampleA);
  const meanB = mean(sampleB);
  const varA = variance(sampleA);
  const varB = variance(sampleB);

  const numerator = meanA - meanB;
  const denominator = Math.sqrt((varA / sampleA.length) + (varB / sampleB.length));

  if (denominator === 0) {
    return 0;
  }

  return numerator / denominator;
}
