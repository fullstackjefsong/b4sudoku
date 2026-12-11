import { generate } from './sudoku.js';

self.onmessage = ({ data }) => self.postMessage({ id: data.id, game: generate(data.level, data.seed) });
