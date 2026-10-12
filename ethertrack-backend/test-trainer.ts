import { Trainer } from './src/services/ml/training/trainer';

const X = [new Float32Array([1, 0]), new Float32Array([0, 1]), new Float32Array([1, 1]), new Float32Array([0, 0])];
const y = [0, 1, 0, 1];
const classes = ['A', 'B'];

async function test() {
  const result = await Trainer.trainLogisticRegression(X, y, classes, {
    C: 1.0, maxIter: 100, learningRate: 0.1, tol: 1e-4, randomSeed: 42, classWeight: 'balanced'
  });
  console.log('Weights:', Array.from(result.weights));
  console.log('Intercept:', Array.from(result.intercept));
}
test().catch(console.error);