import * as deck from './deck.js';
import { initRun } from './run.js';

const level = document.getElementById('level');
level.addEventListener('input', () => deck.setLevel(+level.value / 100));
initRun();
